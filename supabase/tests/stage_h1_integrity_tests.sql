-- ============================================================================
-- BREVIO — SUÍTE pgTAP: ETAPA H1 (H1.1 e H1.4)
-- ============================================================================
-- Pré-requisito: pgTAP habilitado no banco de TESTES.
-- Execução: supabase test db OU psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/tests/stage_h1_integrity_tests.sql
-- Execução segura e reversível dentro de transação BEGIN ... ROLLBACK.
-- ============================================================================

begin;

set local search_path = extensions, public, pg_temp;

select plan(13);

create or replace function pg_temp.run_stage_h1_tests()
returns setof text
language plpgsql
as $$
declare
  v_owner_a uuid := gen_random_uuid();
  v_manager_a uuid := gen_random_uuid();
  v_staff_a uuid := gen_random_uuid();
  v_owner_b uuid := gen_random_uuid();
  v_biz_a uuid;
  v_biz_b uuid;
  v_prod_a uuid;
  v_prod_b uuid;
  v_var_no_stock record;
  v_var_with_stock record;
  v_var_retry record;
  v_mov_count integer;
  v_partial_count integer;
  v_affected integer;
  v_manager_mem_id uuid;
  v_owner_a_mem_id uuid;
  v_failed boolean;
  v_tap jsonb := '[]'::jsonb;
  v_item jsonb;
begin
  insert into auth.users (id, email, aud, role, raw_user_meta_data)
  values
    (v_owner_a, 'owner.a.h1@brevio.invalid', 'authenticated', 'authenticated', '{"full_name":"Owner A H1"}'::jsonb),
    (v_manager_a, 'manager.a.h1@brevio.invalid', 'authenticated', 'authenticated', '{"full_name":"Manager A H1"}'::jsonb),
    (v_staff_a, 'staff.a.h1@brevio.invalid', 'authenticated', 'authenticated', '{"full_name":"Staff A H1"}'::jsonb),
    (v_owner_b, 'owner.b.h1@brevio.invalid', 'authenticated', 'authenticated', '{"full_name":"Owner B H1"}'::jsonb);

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);

  select b.id into v_biz_a
  from public.create_business_with_owner('Loja H1 A', 'clothing-store') b;

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  select b.id into v_biz_b
  from public.create_business_with_owner('Loja H1 B', 'clothing-store') b;

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  select p.id into v_prod_a
  from public.create_product_with_initial_stock(v_biz_a, 'Camiseta H1 A', null, null, null, null, 5000, 2000, true, 0, 1, null) p;

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  select p.id into v_prod_b
  from public.create_product_with_initial_stock(v_biz_b, 'Camiseta H1 B', null, null, null, null, 5000, 2000, true, 0, 1, null) p;

  reset role;
  insert into public.business_members (business_id, user_id, role, is_active)
  values
    (v_biz_a, v_manager_a, 'manager', true),
    (v_biz_a, v_staff_a, 'staff', true);

  select id into v_manager_mem_id from public.business_members where business_id = v_biz_a and user_id = v_manager_a;
  select id into v_owner_a_mem_id from public.business_members where business_id = v_biz_a and user_id = v_owner_a;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);

  select * into v_var_no_stock
  from public.create_product_variant_with_initial_stock(
    v_biz_a, v_prod_a, 'P · Branco', 'P', 'Branco', null, 'H1-P-BR', null, null, 2, 0, 'h1-var-no-stock-01'
  );
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_var_no_stock.stock_quantity = 0,
    'msg', format('H1.1.1a: variação sem estoque inicial com saldo 0 (obtido=%s)', v_var_no_stock.stock_quantity)
  ));

  select count(*) into v_mov_count
  from public.inventory_movements
  where business_id = v_biz_a and variant_id = v_var_no_stock.id;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_mov_count = 0,
    'msg', format('H1.1.1b: zero movimentações para saldo inicial zero (obtido=%s)', v_mov_count)
  ));

  select * into v_var_with_stock
  from public.create_product_variant_with_initial_stock(
    v_biz_a, v_prod_a, 'M · Preto', 'M', 'Preto', null, 'H1-M-PR', null, 5500, 3, 12, 'h1-var-stock-01'
  );
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_var_with_stock.stock_quantity = 12,
    'msg', format('H1.1.2a: variação com estoque inicial saldo 12 (obtido=%s)', v_var_with_stock.stock_quantity)
  ));

  select count(*) into v_mov_count
  from public.inventory_movements
  where business_id = v_biz_a
    and variant_id = v_var_with_stock.id
    and movement_type = 'in'
    and new_balance = 12
    and idempotency_key = 'h1-var-stock-01';
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_mov_count = 1,
    'msg', format('H1.1.2b: 1 movimentação inicial com idempotência (obtido=%s)', v_mov_count)
  ));

  select * into v_var_retry
  from public.create_product_variant_with_initial_stock(
    v_biz_a, v_prod_a, 'M · Preto', 'M', 'Preto', null, 'H1-M-PR', null, 5500, 3, 12, 'h1-var-stock-01'
  );
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_var_retry.id = v_var_with_stock.id and v_var_retry.stock_quantity = 12,
    'msg', 'H1.1.3: reenvio idempotente preserva variação e saldo 12'
  ));

  v_failed := false;
  begin
    perform * from public.create_product_variant_with_initial_stock(
      v_biz_a, v_prod_a, 'G · Rollback', 'G', 'Azul', null, 'H1-G-RB', null, null, 0, 5, 'curta'
    );
  exception when invalid_parameter_value then
    v_failed := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_failed,
    'msg', 'H1.1.4a: chave curta rejeitada com 22023'
  ));

  select count(*) into v_partial_count
  from public.product_variants
  where business_id = v_biz_a and sku = 'H1-G-RB';
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_partial_count = 0,
    'msg', format('H1.1.4b: rollback completo sem variação parcial (obtido=%s)', v_partial_count)
  ));

  v_failed := false;
  begin
    perform * from public.create_product_variant_with_initial_stock(
      v_biz_a, v_prod_b, 'Invasao Cross Tenant', null, null, null, null, null, null, 0, 1, 'h1-cross-tenant-01'
    );
  exception when no_data_found then
    v_failed := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_failed,
    'msg', 'H1.1.5: rejeita produto de outro estabelecimento'
  ));

  perform set_config('request.jwt.claims', json_build_object('sub', v_manager_a, 'role', 'authenticated')::text, true);
  update public.business_members set role = 'owner' where id = v_manager_mem_id and business_id = v_biz_a;
  get diagnostics v_affected = row_count;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_affected = 0,
    'msg', format('H1.4.1: manager não se autopromove para owner (linhas=%s)', v_affected)
  ));

  perform set_config('request.jwt.claims', json_build_object('sub', v_staff_a, 'role', 'authenticated')::text, true);
  delete from public.business_members where id = v_manager_mem_id and business_id = v_biz_a;
  get diagnostics v_affected = row_count;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_affected = 0,
    'msg', format('H1.4.2: staff não remove membro (linhas=%s)', v_affected)
  ));

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  update public.business_members set is_active = false where id = v_manager_mem_id and business_id = v_biz_a;
  get diagnostics v_affected = row_count;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_affected = 0,
    'msg', format('H1.4.3: Owner B não altera membro de A (linhas=%s)', v_affected)
  ));

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  v_failed := false;
  begin
    delete from public.business_members where id = v_owner_a_mem_id and business_id = v_biz_a;
  exception when check_violation then
    v_failed := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_failed,
    'msg', 'H1.4.4: último proprietário ativo protegido (23514)'
  ));

  delete from public.business_members where id = v_manager_mem_id and business_id = v_biz_a;
  get diagnostics v_affected = row_count;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_affected = 1,
    'msg', format('H1.4.5: Owner A remove manager (linhas=%s)', v_affected)
  ));

  reset role;

  for v_item in select value from jsonb_array_elements(v_tap) loop
    return next ok((v_item ->> 'ok')::boolean, v_item ->> 'msg');
  end loop;
end;
$$;

select * from pg_temp.run_stage_h1_tests();

select * from finish();

rollback;
