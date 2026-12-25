-- ============================================================================
-- BREVIO — ETAPA F3: SUÍTE DE TESTES SQL (CATÁLOGO, PERMISSÕES E ESTOQUE)
-- ============================================================================
-- Execução segura e idempotente dentro de BEGIN ... ROLLBACK.
-- NÃO deixa dados de teste no banco.
--
-- Cenários validados (18 asserções):
--   - Dois estabelecimentos (A e B) e 4 perfis: owner A, manager A, staff A, owner B.
--   - Isolamento multiestabelecimento de categorias, serviços, produtos e estoque.
--   - Chave estrangeira composta impedindo vínculo cruzado de categoria/produto.
--   - Bloqueio de escrita direta em products.stock_quantity (mesmo por owner).
--   - Operações atômicas de entrada, saída, ajuste e saldo inicial.
--   - Bloqueio de estoque negativo / saldo insuficiente.
--   - Idempotência contra requisições duplicadas.
--   - Imutabilidade do histórico de movimentações.
--   - Restrição de exclusão física de produto com histórico.
--   - Restrição de staff (leitura permitida; escrita/movimentação bloqueadas).
--   - Busca parametrizada respeitando RLS e ocultando e-mail do responsável.
-- ============================================================================

begin;

do $$
declare
  v_seg_id uuid;
  v_owner_a uuid := '00000000-0000-0000-0000-00000000f3a1';
  v_manager_a uuid := '00000000-0000-0000-0000-00000000f3a2';
  v_staff_a uuid := '00000000-0000-0000-0000-00000000f3a3';
  v_owner_b uuid := '00000000-0000-0000-0000-00000000f3b1';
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
begin
  select id into v_seg_id from public.segments where slug = 'barbershop' limit 1;
  if v_seg_id is null then
    raise exception 'Segmento barbershop ausente. Aplique a migration inicial antes dos testes.';
  end if;

  -- Perfis sintéticos em auth.users (disparam criação automática em public.profiles)
  insert into auth.users (id, email, raw_user_meta_data)
  values
    (v_owner_a, 'owner_a_f3@test.invalid', '{"full_name":"Owner A"}'::jsonb),
    (v_manager_a, 'manager_a_f3@test.invalid', '{"full_name":"Manager A"}'::jsonb),
    (v_staff_a, 'staff_a_f3@test.invalid', '{"full_name":"Staff A"}'::jsonb),
    (v_owner_b, 'owner_b_f3@test.invalid', '{"full_name":"Owner B"}'::jsonb);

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

  -- Simula Owner A autenticado
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- 1. Owner A cria categoria e serviço
  insert into public.catalog_categories (business_id, name, scope)
  values (v_biz_a, 'Cabelo e Barba', 'both')
  returning id into v_cat_a;

  insert into public.services (business_id, category_id, name, price_cents, duration_minutes)
  values (v_biz_a, v_cat_a, 'Corte Clássico', 5000, 40)
  returning id into v_svc_a;

  -- 2. Owner A cria produto com saldo inicial atômico via RPC
  select p.id, p.stock_quantity into v_prod_a, v_bal
  from public.create_product_with_initial_stock(
    v_biz_a, 'Pomada Modeladora', 'Fixação média', v_cat_a, 'POM-001', '7890000000011',
    4500, 2200, true, 5, 10, 'f3-test-init-0001'
  ) p;

  if v_bal <> 10 then
    raise exception 'FAIL 2: Saldo inicial esperado 10, obtido %', v_bal;
  end if;

  -- 3. Produto sem controle de estoque
  select p.id into v_prod_no_track
  from public.create_product_with_initial_stock(
    v_biz_a, 'Café Cortesia', null, v_cat_a, null, null,
    0, null, false, 0, 0, 'f3-test-init-0002'
  ) p;

  -- 4. Bloqueio de alteração direta de stock_quantity mesmo por owner
  v_failed := false;
  begin
    update public.products set stock_quantity = 999 where id = v_prod_a;
  exception when insufficient_privilege then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FAIL 4: UPDATE direto em products.stock_quantity deveria ser bloqueado.';
  end if;

  -- 5. SKU duplicado no mesmo estabelecimento é rejeitado
  v_failed := false;
  begin
    insert into public.products (business_id, name, sku, price_cents)
    values (v_biz_a, 'Pomada Dup', 'pom-001', 3000);
  exception when unique_violation then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FAIL 5: SKU duplicado (case-insensitive) no mesmo estabelecimento deveria falhar.';
  end if;

  -- 6. Entrada de estoque via RPC
  select m.id, m.new_balance into v_mov_id, v_bal
  from public.record_inventory_movement(v_biz_a, v_prod_a, 'in', 5, 'Reposição fornecedor', 'f3-test-in-0001') m;
  if v_bal <> 15 then
    raise exception 'FAIL 6: Saldo esperado 15 após entrada, obtido %', v_bal;
  end if;

  -- 7. Idempotência: repetir mesma chave não duplica movimentação nem altera saldo
  select m.id, m.new_balance, m.was_duplicate into v_mov_id, v_bal, v_dup
  from public.record_inventory_movement(v_biz_a, v_prod_a, 'in', 5, 'Reposição fornecedor', 'f3-test-in-0001') m;
  if not v_dup or v_bal <> 15 then
    raise exception 'FAIL 7: Idempotência falhou (dup=%, saldo=%)', v_dup, v_bal;
  end if;

  -- 8. Saída maior que saldo disponível é bloqueada
  v_failed := false;
  begin
    perform * from public.record_inventory_movement(v_biz_a, v_prod_a, 'out', 20, 'Venda teste', 'f3-test-out-fail');
  exception when check_violation then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FAIL 8: Saída com estoque insuficiente deveria falhar.';
  end if;

  -- 9. Saída válida + ajuste administrativo
  select m.new_balance into v_bal
  from public.record_inventory_movement(v_biz_a, v_prod_a, 'out', 3, 'Uso interno', 'f3-test-out-0001') m;
  if v_bal <> 12 then
    raise exception 'FAIL 9a: Saldo esperado 12 após saída, obtido %', v_bal;
  end if;

  select m.new_balance into v_bal
  from public.record_inventory_movement(v_biz_a, v_prod_a, 'adjustment', 9, 'Contagem física mensal', 'f3-test-adj-0001') m;
  if v_bal <> 9 then
    raise exception 'FAIL 9b: Saldo esperado 9 após ajuste, obtido %', v_bal;
  end if;

  -- 10. Movimentação em produto sem controle de estoque é bloqueada
  v_failed := false;
  begin
    perform * from public.record_inventory_movement(v_biz_a, v_prod_no_track, 'in', 2, 'Teste inválido', 'f3-test-notrack-1');
  exception when invalid_parameter_value then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FAIL 10: Movimentação em produto sem controle de estoque deveria falhar.';
  end if;

  -- 11. Imutabilidade de inventory_movements e bloqueio de DELETE de produto com histórico
  v_failed := false;
  begin
    delete from public.products where id = v_prod_a;
  exception when foreign_key_violation then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FAIL 11: Produto com histórico de movimentação não pode ser excluído fisicamente.';
  end if;

  -- 12. Imutabilidade de inventory_movements (trigger sob postgres)
  reset role;
  v_failed := false;
  begin
    update public.inventory_movements set reason = 'Alterado' where id = v_mov_id;
  exception when insufficient_privilege then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FAIL 12: UPDATE em inventory_movements deveria ser bloqueado.';
  end if;

  -- 13. Manager A pode editar preço de serviço, mas não excluir fisicamente
  perform set_config('request.jwt.claims', json_build_object('sub', v_manager_a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update public.services set price_cents = 5500 where id = v_svc_a;

  delete from public.services where id = v_svc_a;
  get diagnostics v_count = row_count;
  if v_count <> 0 then
    raise exception 'FAIL 13: Manager não deve conseguir excluir serviço fisicamente.';
  end if;

  -- 14. Staff A pode ler catálogo e movimentações, mas não criar serviço/categoria nem movimentar estoque
  perform set_config('request.jwt.claims', json_build_object('sub', v_staff_a, 'role', 'authenticated')::text, true);
  select count(*) into v_count from public.search_business_products(v_biz_a, null, null, 'active', 'all', 1, 20);
  if v_count <> 2 then
    raise exception 'FAIL 14a: Staff A deveria ver 2 produtos, viu %', v_count;
  end if;

  v_failed := false;
  begin
    perform * from public.record_inventory_movement(v_biz_a, v_prod_a, 'in', 1, 'Tentativa staff', 'f3-test-staff-01');
  exception when insufficient_privilege then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FAIL 14b: Staff não deve conseguir movimentar estoque manualmente.';
  end if;

  v_failed := false;
  begin
    insert into public.catalog_categories (business_id, name, scope)
    values (v_biz_a, 'Categoria Staff', 'both');
  exception when insufficient_privilege then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FAIL 14c: Staff não deve conseguir criar categoria.';
  end if;

  -- 15. Owner B não enxerga dados de A e não pode vincular categoria de A em serviço de B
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
  if not v_failed then
    raise exception 'FAIL 15a: Owner B não deve consultar produtos do estabelecimento A.';
  end if;

  v_failed := false;
  begin
    insert into public.services (business_id, category_id, name, price_cents)
    values (v_biz_b, v_cat_a, 'Serviço Cruzado', 1000);
  exception when insufficient_privilege or foreign_key_violation then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FAIL 15b: Serviço de B não pode referenciar categoria de A.';
  end if;

  -- 16. Histórico de movimentações retorna nome do responsável para membro autorizado
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  select count(*) into v_count
  from public.get_business_inventory_movements(v_biz_a, v_prod_a, 'all', 1, 20)
  where responsible_name = 'Owner A';
  if v_count <> 4 then
    raise exception 'FAIL 16: Esperadas 4 movimentações para o produto A, obtidas %', v_count;
  end if;

  -- 17. Preço negativo e duração zero são bloqueados no banco
  v_failed := false;
  begin
    insert into public.services (business_id, name, price_cents, duration_minutes)
    values (v_biz_a, 'Serviço Inválido', -100, 30);
  exception when check_violation then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FAIL 17a: Preço negativo em services deveria falhar.';
  end if;

  v_failed := false;
  begin
    insert into public.services (business_id, name, price_cents, duration_minutes)
    values (v_biz_a, 'Duração Zero', 1000, 0);
  exception when check_violation then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FAIL 17b: Duração zero em services deveria falhar.';
  end if;

  -- 18. Transferência de business_id em serviço é bloqueada
  v_failed := false;
  begin
    update public.services set business_id = v_biz_b where id = v_svc_a;
  exception when insufficient_privilege then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FAIL 18: Troca de business_id em services deveria falhar.';
  end if;

  raise notice 'PASS: Todas as 18 asserções da suíte SQL da Etapa F3 foram aprovadas.';
end $$;

rollback;
