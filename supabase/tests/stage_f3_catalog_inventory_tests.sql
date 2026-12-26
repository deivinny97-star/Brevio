-- ============================================================================
-- BREVIO — SUÍTE pgTAP: ETAPA F3 (CATÁLOGO, PERMISSÕES E ESTOQUE)
-- ============================================================================
-- Pré-requisito: pgTAP habilitado no banco de TESTES.
-- Execução: supabase test db OU psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/tests/stage_f3_catalog_inventory_tests.sql
-- Execução segura e idempotente dentro de BEGIN ... ROLLBACK.
-- ============================================================================

begin;

set local search_path = extensions, public, pg_temp;

select plan(21);

create or replace function pg_temp.run_stage_f3_tests()
returns setof text
language plpgsql
as $$
declare
  v_seg_id uuid;
  v_owner_a uuid := gen_random_uuid();
  v_manager_a uuid := gen_random_uuid();
  v_staff_a uuid := gen_random_uuid();
  v_owner_b uuid := gen_random_uuid();
  v_biz_a uuid;
  v_biz_b uuid;
  v_cat_a uuid;
  v_cat_b uuid;
  v_svc_a uuid;
  v_prod_a uuid;
  v_prod_no_track uuid;
  v_mov_id uuid;
  v_dup boolean;
  v_bal numeric(12, 3);
  v_count bigint;
  v_failed boolean;
  v_tap jsonb := '[]'::jsonb;
  v_item jsonb;
begin
  select id into v_seg_id from public.segments where slug = 'barbershop' limit 1;
  if v_seg_id is null then
    raise exception 'Segmento barbershop ausente. Aplique a migration inicial antes dos testes.';
  end if;

  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values
    (v_owner_a, 'owner_a_f3@test.invalid', '{"full_name":"Owner A"}'::jsonb, 'authenticated', 'authenticated'),
    (v_manager_a, 'manager_a_f3@test.invalid', '{"full_name":"Manager A"}'::jsonb, 'authenticated', 'authenticated'),
    (v_staff_a, 'staff_a_f3@test.invalid', '{"full_name":"Staff A"}'::jsonb, 'authenticated', 'authenticated'),
    (v_owner_b, 'owner_b_f3@test.invalid', '{"full_name":"Owner B"}'::jsonb, 'authenticated', 'authenticated');

  insert into public.businesses (owner_id, segment_id, name)
  values (v_owner_a, v_seg_id, 'Unidade Teste F3 A')
  returning id into v_biz_a;

  insert into public.businesses (owner_id, segment_id, name)
  values (v_owner_b, v_seg_id, 'Unidade Teste F3 B')
  returning id into v_biz_b;

  insert into public.business_members (business_id, user_id, role, is_active)
  values
    (v_biz_a, v_manager_a, 'manager', true),
    (v_biz_a, v_staff_a, 'staff', true);

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  insert into public.catalog_categories (business_id, name, scope)
  values (v_biz_a, 'Cabelo e Barba', 'both')
  returning id into v_cat_a;

  insert into public.services (business_id, category_id, name, price_cents, duration_minutes)
  values (v_biz_a, v_cat_a, 'Corte Clássico', 5000, 40)
  returning id into v_svc_a;

  select p.id, p.stock_quantity into v_prod_a, v_bal
  from public.create_product_with_initial_stock(
    v_biz_a, 'Pomada Modeladora', 'Fixação média', v_cat_a, 'POM-001', '7890000000011',
    4500, 2200, true, 5, 10, 'f3-test-init-0001'
  ) p;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_bal = 10,
    'msg', format('F3-2: saldo inicial esperado 10 (obtido=%s)', v_bal)
  ));

  select p.id into v_prod_no_track
  from public.create_product_with_initial_stock(
    v_biz_a, 'Café Cortesia', null, v_cat_a, null, null,
    0, null, false, 0, 0, 'f3-test-init-0002'
  ) p;

  v_failed := false;
  begin
    update public.products set stock_quantity = 999 where id = v_prod_a;
  exception when insufficient_privilege then
    v_failed := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_failed,
    'msg', 'F3-4: UPDATE direto em products.stock_quantity bloqueado'
  ));

  v_failed := false;
  begin
    insert into public.products (business_id, name, sku, price_cents)
    values (v_biz_a, 'Pomada Dup', 'pom-001', 3000);
  exception when unique_violation then
    v_failed := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_failed,
    'msg', 'F3-5: SKU duplicado (case-insensitive) no mesmo estabelecimento rejeitado'
  ));

  select m.id, m.new_balance into v_mov_id, v_bal
  from public.record_inventory_movement(v_biz_a, v_prod_a, 'in', 5, 'Reposição fornecedor', 'f3-test-in-0001') m;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_bal = 15,
    'msg', format('F3-6: saldo 15 após entrada (obtido=%s)', v_bal)
  ));

  select m.id, m.new_balance, m.was_duplicate into v_mov_id, v_bal, v_dup
  from public.record_inventory_movement(v_biz_a, v_prod_a, 'in', 5, 'Reposição fornecedor', 'f3-test-in-0001') m;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_dup and v_bal = 15,
    'msg', format('F3-7: idempotência preserva saldo 15 e marca duplicata (dup=%s, saldo=%s)', v_dup, v_bal)
  ));

  v_failed := false;
  begin
    perform * from public.record_inventory_movement(v_biz_a, v_prod_a, 'out', 20, 'Venda teste', 'f3-test-out-fail');
  exception when check_violation then
    v_failed := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_failed,
    'msg', 'F3-8: saída com estoque insuficiente bloqueada'
  ));

  select m.new_balance into v_bal
  from public.record_inventory_movement(v_biz_a, v_prod_a, 'out', 3, 'Uso interno', 'f3-test-out-0001') m;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_bal = 12,
    'msg', format('F3-9a: saldo 12 após saída (obtido=%s)', v_bal)
  ));

  select m.new_balance into v_bal
  from public.record_inventory_movement(v_biz_a, v_prod_a, 'adjustment', 9, 'Contagem física mensal', 'f3-test-adj-0001') m;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_bal = 9,
    'msg', format('F3-9b: saldo 9 após ajuste (obtido=%s)', v_bal)
  ));

  v_failed := false;
  begin
    perform * from public.record_inventory_movement(v_biz_a, v_prod_no_track, 'in', 2, 'Teste inválido', 'f3-test-notrack-1');
  exception when invalid_parameter_value then
    v_failed := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_failed,
    'msg', 'F3-10: movimentação em produto sem controle de estoque bloqueada'
  ));

  v_failed := false;
  begin
    delete from public.products where id = v_prod_a;
  exception when foreign_key_violation then
    v_failed := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_failed,
    'msg', 'F3-11: produto com histórico de movimentação não pode ser excluído fisicamente'
  ));

  reset role;
  v_failed := false;
  begin
    update public.inventory_movements set reason = 'Alterado' where id = v_mov_id;
  exception when insufficient_privilege then
    v_failed := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_failed,
    'msg', 'F3-12: UPDATE em inventory_movements bloqueado (imutabilidade)'
  ));

  perform set_config('request.jwt.claims', json_build_object('sub', v_manager_a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update public.services set price_cents = 5500 where id = v_svc_a;

  delete from public.services where id = v_svc_a;
  get diagnostics v_count = row_count;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 0,
    'msg', format('F3-13: manager não exclui serviço fisicamente (linhas=%s)', v_count)
  ));

  perform set_config('request.jwt.claims', json_build_object('sub', v_staff_a, 'role', 'authenticated')::text, true);
  select count(*) into v_count from public.search_business_products(v_biz_a, null, null, 'active', 'all', 1, 20);
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 2,
    'msg', format('F3-14a: staff lê 2 produtos (obtido=%s)', v_count)
  ));

  v_failed := false;
  begin
    perform * from public.record_inventory_movement(v_biz_a, v_prod_a, 'in', 1, 'Tentativa staff', 'f3-test-staff-01');
  exception when insufficient_privilege then
    v_failed := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_failed,
    'msg', 'F3-14b: staff bloqueado ao movimentar estoque manualmente'
  ));

  v_failed := false;
  begin
    insert into public.catalog_categories (business_id, name, scope)
    values (v_biz_a, 'Categoria Staff', 'both');
  exception when insufficient_privilege then
    v_failed := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_failed,
    'msg', 'F3-14c: staff bloqueado ao criar categoria'
  ));

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  insert into public.catalog_categories (business_id, name, scope)
  values (v_biz_b, 'Categoria B', 'product')
  returning id into v_cat_b;

  v_failed := false;
  begin
    perform * from public.search_business_products(v_biz_a, null, null, 'active', 'all', 1, 20);
  exception when insufficient_privilege then
    v_failed := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_failed,
    'msg', 'F3-15a: Owner B bloqueado ao consultar produtos de A'
  ));

  v_failed := false;
  begin
    insert into public.services (business_id, category_id, name, price_cents)
    values (v_biz_b, v_cat_a, 'Serviço Cruzado', 1000);
  exception when insufficient_privilege or foreign_key_violation then
    v_failed := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_failed,
    'msg', 'F3-15b: serviço de B bloqueado ao referenciar categoria de A'
  ));

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  select count(*) into v_count
  from public.get_business_inventory_movements(v_biz_a, v_prod_a, 'all', 1, 20)
  where responsible_name = 'Owner A';
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 4,
    'msg', format('F3-16: histórico retorna 4 movimentações de Owner A (obtido=%s)', v_count)
  ));

  v_failed := false;
  begin
    insert into public.services (business_id, name, price_cents, duration_minutes)
    values (v_biz_a, 'Serviço Inválido', -100, 30);
  exception when check_violation then
    v_failed := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_failed,
    'msg', 'F3-17a: preço negativo bloqueado em services'
  ));

  v_failed := false;
  begin
    insert into public.services (business_id, name, price_cents, duration_minutes)
    values (v_biz_a, 'Duração Zero', 1000, 0);
  exception when check_violation then
    v_failed := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_failed,
    'msg', 'F3-17b: duração zero bloqueada em services'
  ));

  v_failed := false;
  begin
    update public.services set business_id = v_biz_b where id = v_svc_a;
  exception when insufficient_privilege then
    v_failed := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_failed,
    'msg', 'F3-18: troca de business_id em services bloqueada'
  ));

  reset role;

  for v_item in select value from jsonb_array_elements(v_tap) loop
    return next ok((v_item ->> 'ok')::boolean, v_item ->> 'msg');
  end loop;
end;
$$;

select * from pg_temp.run_stage_f3_tests();

select * from finish();

rollback;
