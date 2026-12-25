-- ============================================================================
-- BREVIO — SUÍTE DE TESTES SQL — ETAPA H1 (H1.1 e H1.4)
-- Execução segura e reversível dentro de transação BEGIN ... ROLLBACK.
-- Requer PostgreSQL/Supabase com as migrations 20260101..20260108 aplicadas.
-- ============================================================================

begin;

do $$
declare
  v_owner_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaa101';
  v_manager_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaa102';
  v_staff_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaa103';
  v_owner_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbb101';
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
begin
  -- Perfis fictícios isolados (removidos no ROLLBACK)
  insert into auth.users (id, email, aud, role, raw_user_meta_data)
  values
    (v_owner_a, 'owner.a.h1@brevio.invalid', 'authenticated', 'authenticated', '{"full_name":"Owner A H1"}'::jsonb),
    (v_manager_a, 'manager.a.h1@brevio.invalid', 'authenticated', 'authenticated', '{"full_name":"Manager A H1"}'::jsonb),
    (v_staff_a, 'staff.a.h1@brevio.invalid', 'authenticated', 'authenticated', '{"full_name":"Staff A H1"}'::jsonb),
    (v_owner_b, 'owner.b.h1@brevio.invalid', 'authenticated', 'authenticated', '{"full_name":"Owner B H1"}'::jsonb)
  on conflict (id) do nothing;

  -- Estabelecimento A (Owner A)
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);

  select b.id into v_biz_a
  from public.create_business_with_owner('Loja H1 A', 'clothing-store') b;

  -- Estabelecimento B (Owner B)
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  select b.id into v_biz_b
  from public.create_business_with_owner('Loja H1 B', 'clothing-store') b;

  -- Produtos isolados em A e B
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  select p.id into v_prod_a
  from public.create_product_with_initial_stock(v_biz_a, 'Camiseta H1 A', null, null, null, null, 5000, 2000, true, 0, 1, null) p;

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  select p.id into v_prod_b
  from public.create_product_with_initial_stock(v_biz_b, 'Camiseta H1 B', null, null, null, null, 5000, 2000, true, 0, 1, null) p;

  -- Adiciona manager e staff no estabelecimento A (como superusuário/owner)
  perform set_config('role', 'postgres', true);
  insert into public.business_members (business_id, user_id, role, is_active)
  values
    (v_biz_a, v_manager_a, 'manager', true),
    (v_biz_a, v_staff_a, 'staff', true);

  select id into v_manager_mem_id from public.business_members where business_id = v_biz_a and user_id = v_manager_a;
  select id into v_owner_a_mem_id from public.business_members where business_id = v_biz_a and user_id = v_owner_a;

  -- --------------------------------------------------------------------------
  -- H1.1 — Criação atômica de variação e estoque inicial
  -- --------------------------------------------------------------------------
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);

  -- 1. Variação sem estoque inicial
  select * into v_var_no_stock
  from public.create_product_variant_with_initial_stock(
    v_biz_a, v_prod_a, 'P · Branco', 'P', 'Branco', null, 'H1-P-BR', null, null, 2, 0, 'h1-var-no-stock-01'
  );
  if v_var_no_stock.stock_quantity <> 0 then
    raise exception 'FALHA H1.1.1: esperado saldo 0, obtido %', v_var_no_stock.stock_quantity;
  end if;

  select count(*) into v_mov_count
  from public.inventory_movements
  where business_id = v_biz_a and variant_id = v_var_no_stock.id;
  if v_mov_count <> 0 then
    raise exception 'FALHA H1.1.1: não deveria haver movimentação para saldo inicial zero.';
  end if;

  -- 2. Variação com estoque inicial + histórico
  select * into v_var_with_stock
  from public.create_product_variant_with_initial_stock(
    v_biz_a, v_prod_a, 'M · Preto', 'M', 'Preto', null, 'H1-M-PR', null, 5500, 3, 12, 'h1-var-stock-01'
  );
  if v_var_with_stock.stock_quantity <> 12 then
    raise exception 'FALHA H1.1.2: esperado saldo inicial 12, obtido %', v_var_with_stock.stock_quantity;
  end if;

  select count(*) into v_mov_count
  from public.inventory_movements
  where business_id = v_biz_a
    and variant_id = v_var_with_stock.id
    and movement_type = 'in'
    and new_balance = 12
    and idempotency_key = 'h1-var-stock-01';
  if v_mov_count <> 1 then
    raise exception 'FALHA H1.1.2: movimentação inicial ausente ou duplicada (%).', v_mov_count;
  end if;

  -- 3. Reenvio com mesma chave de idempotência retorna a mesma variação sem duplicar saldo
  select * into v_var_retry
  from public.create_product_variant_with_initial_stock(
    v_biz_a, v_prod_a, 'M · Preto', 'M', 'Preto', null, 'H1-M-PR', null, 5500, 3, 12, 'h1-var-stock-01'
  );
  if v_var_retry.id <> v_var_with_stock.id or v_var_retry.stock_quantity <> 12 then
    raise exception 'FALHA H1.1.3: idempotência não preservou variação/saldo.';
  end if;

  -- 4. Falha provocada (chave de idempotência inválida) deve reverter variação inteira
  v_failed := false;
  begin
    perform * from public.create_product_variant_with_initial_stock(
      v_biz_a, v_prod_a, 'G · Rollback', 'G', 'Azul', null, 'H1-G-RB', null, null, 0, 5, 'curta'
    );
  exception when invalid_parameter_value then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FALHA H1.1.4: chave curta deveria ter falhado com 22023.';
  end if;

  select count(*) into v_partial_count
  from public.product_variants
  where business_id = v_biz_a and sku = 'H1-G-RB';
  if v_partial_count <> 0 then
    raise exception 'FALHA H1.1.4: variação parcial permaneceu após erro.';
  end if;

  -- 5. Isolamento multi-tenant: Owner A não pode criar variação em produto do Estabelecimento B
  v_failed := false;
  begin
    perform * from public.create_product_variant_with_initial_stock(
      v_biz_a, v_prod_b, 'Invasao Cross Tenant', null, null, null, null, null, null, 0, 1, 'h1-cross-tenant-01'
    );
  exception when no_data_found then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FALHA H1.1.5: deveria rejeitar produto de outro estabelecimento.';
  end if;

  -- --------------------------------------------------------------------------
  -- H1.4 — Autorização de business_members no banco e proteção de último owner
  -- --------------------------------------------------------------------------
  -- Manager tenta se autopromover para owner -> deve afetar 0 linhas (RLS)
  perform set_config('request.jwt.claims', json_build_object('sub', v_manager_a, 'role', 'authenticated')::text, true);
  update public.business_members set role = 'owner' where id = v_manager_mem_id and business_id = v_biz_a;
  get diagnostics v_affected = row_count;
  if v_affected <> 0 then
    raise exception 'FALHA H1.4.1: manager conseguiu alterar seu próprio papel (% linhas).', v_affected;
  end if;

  -- Staff tenta remover membro -> 0 linhas (RLS)
  perform set_config('request.jwt.claims', json_build_object('sub', v_staff_a, 'role', 'authenticated')::text, true);
  delete from public.business_members where id = v_manager_mem_id and business_id = v_biz_a;
  get diagnostics v_affected = row_count;
  if v_affected <> 0 then
    raise exception 'FALHA H1.4.2: staff conseguiu remover membro.';
  end if;

  -- Owner B tenta alterar membro do estabelecimento A -> 0 linhas (RLS)
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  update public.business_members set is_active = false where id = v_manager_mem_id and business_id = v_biz_a;
  get diagnostics v_affected = row_count;
  if v_affected <> 0 then
    raise exception 'FALHA H1.4.3: Owner B conseguiu alterar membro de A.';
  end if;

  -- Owner A tenta remover a si mesmo (último owner ativo) -> erro 23514
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  v_failed := false;
  begin
    delete from public.business_members where id = v_owner_a_mem_id and business_id = v_biz_a;
  exception when check_violation then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FALHA H1.4.4: último proprietário ativo não foi protegido.';
  end if;

  -- Owner A remove manager existente -> 1 linha afetada
  delete from public.business_members where id = v_manager_mem_id and business_id = v_biz_a;
  get diagnostics v_affected = row_count;
  if v_affected <> 1 then
    raise exception 'FALHA H1.4.5: esperado 1 linha removida, obtido %.', v_affected;
  end if;

  raise notice 'SUCESSO: Todos os testes SQL da Etapa H1 (H1.1 e H1.4) passaram.';
end $$;

rollback;
