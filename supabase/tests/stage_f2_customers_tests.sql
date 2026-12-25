-- ============================================================================
-- BREVIO — SUÍTE DE TESTES SQL DA ETAPA F2 (CLIENTES, RLS, BUSCA E ARQUIVAMENTO)
-- ============================================================================
-- Execute em um projeto Supabase de TESTES (ou PostgreSQL 15+ local) após
-- aplicar as 4 migrations (Etapas A, F1 e F2).
-- Execução segura em BEGIN ... ROLLBACK (não deixa dados no banco).
-- ============================================================================

begin;

do $$
declare
  v_owner_a uuid := gen_random_uuid();
  v_manager_a uuid := gen_random_uuid();
  v_staff_a uuid := gen_random_uuid();
  v_owner_b uuid := gen_random_uuid();

  v_biz_a uuid;
  v_biz_b uuid;

  v_cust_a1 uuid;
  v_cust_a2 uuid;
  v_cust_b1 uuid;

  v_count integer;
  v_blocked boolean;
  v_archived_at timestamptz;
  v_audit_count integer;
begin
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values
    (v_owner_a,   'f2-owner-a@example.invalid',   '{"full_name":"Owner A"}',   'authenticated', 'authenticated'),
    (v_manager_a, 'f2-manager-a@example.invalid', '{"full_name":"Manager A"}', 'authenticated', 'authenticated'),
    (v_staff_a,   'f2-staff-a@example.invalid',   '{"full_name":"Staff A"}',   'authenticated', 'authenticated'),
    (v_owner_b,   'f2-owner-b@example.invalid',   '{"full_name":"Owner B"}',   'authenticated', 'authenticated');

  -- Owner A cria estabelecimento A e vincula gerente + funcionário
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select r.id into v_biz_a
  from public.create_business_with_owner('Barbearia F2 A', 'barbershop') r;

  insert into public.business_members (business_id, user_id, role, is_active)
  values
    (v_biz_a, v_manager_a, 'manager', true),
    (v_biz_a, v_staff_a,   'staff',   true);

  -- Owner A cadastra clientes em A
  insert into public.customers (business_id, full_name, phone, email, notes)
  values
    (v_biz_a, 'Marina Souza', '(11) 98888-1234', 'marina@example.invalid', 'Preferência manhã')
  returning id into v_cust_a1;

  insert into public.customers (business_id, full_name, phone)
  values
    (v_biz_a, 'João Oliveira', '(21) 97777-5678')
  returning id into v_cust_a2;

  -- Busca por telefone sem máscara via RPC parametrizada
  select count(*) into v_count
  from public.search_business_customers(v_biz_a, '11988881234', 'active', 1, 20);
  assert v_count = 1, 'FALHA F2-1: busca por dígitos do telefone não encontrou Marina Souza.';

  -- Busca por e-mail
  select count(*) into v_count
  from public.search_business_customers(v_biz_a, 'marina@example', 'active', 1, 20);
  assert v_count = 1, 'FALHA F2-2: busca por e-mail não encontrou Marina Souza.';

  -- Tentativa de injeção LIKE (% deve ser tratado como literal)
  select count(*) into v_count
  from public.search_business_customers(v_biz_a, '%', 'active', 1, 20);
  assert v_count = 0, 'FALHA F2-3: caractere % não foi escapado na busca.';

  -- Owner B cria estabelecimento B e cliente B
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select r.id into v_biz_b
  from public.create_business_with_owner('Pizzaria F2 B', 'pizzeria') r;

  insert into public.customers (business_id, full_name, phone)
  values (v_biz_b, 'Cliente Externo B', '(31) 96666-0000')
  returning id into v_cust_b1;

  -- Owner B NÃO consegue ler nem pesquisar clientes de A
  select count(*) into v_count from public.customers where id = v_cust_a1;
  assert v_count = 0, 'FALHA F2-4: Owner B acessou cliente de A via SELECT!';

  v_blocked := false;
  begin
    perform * from public.search_business_customers(v_biz_a, null, 'all', 1, 20);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'FALHA F2-5: Owner B pesquisou clientes de A via RPC!';

  -- Staff A pode cadastrar e visualizar, mas NÃO pode editar/arquivar/excluir
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_staff_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  insert into public.customers (business_id, full_name)
  values (v_biz_a, 'Cliente Criado por Staff');

  update public.customers set full_name = 'Alterado por Staff' where id = v_cust_a1;
  get diagnostics v_count = row_count;
  assert v_count = 0, 'FALHA F2-6: staff conseguiu editar cliente!';

  delete from public.customers where id = v_cust_a1;
  get diagnostics v_count = row_count;
  assert v_count = 0, 'FALHA F2-7: staff conseguiu excluir cliente!';

  -- Manager A pode editar e arquivar, mas NÃO transferir business_id nem excluir fisicamente
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_manager_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  update public.customers set notes = 'Atualizado por gerente' where id = v_cust_a1;
  get diagnostics v_count = row_count;
  assert v_count = 1, 'FALHA F2-8: gerente não conseguiu editar cliente permitido.';

  v_blocked := false;
  begin
    update public.customers set business_id = v_biz_b where id = v_cust_a1;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'FALHA F2-9: gerente conseguiu transferir business_id do cliente!';

  delete from public.customers where id = v_cust_a1;
  get diagnostics v_count = row_count;
  assert v_count = 0, 'FALHA F2-10: gerente conseguiu excluir cliente fisicamente (exclusão restrita a owner)!';

  -- Arquivamento lógico preenche archived_at e audita sem PII
  update public.customers set is_active = false where id = v_cust_a1;
  select archived_at into v_archived_at from public.customers where id = v_cust_a1;
  assert v_archived_at is not null, 'FALHA F2-11: archived_at não foi preenchido ao arquivar.';

  -- Cliente arquivado não aparece na listagem de ativos, aparece em arquivados
  select count(*) into v_count
  from public.search_business_customers(v_biz_a, 'Marina', 'active', 1, 20);
  assert v_count = 0, 'FALHA F2-12: cliente arquivado apareceu no filtro active!';

  select count(*) into v_count
  from public.search_business_customers(v_biz_a, 'Marina', 'archived', 1, 20);
  assert v_count = 1, 'FALHA F2-13: cliente arquivado não apareceu no filtro archived!';

  -- Reativação limpa archived_at
  update public.customers set is_active = true where id = v_cust_a1;
  select archived_at into v_archived_at from public.customers where id = v_cust_a1;
  assert v_archived_at is null, 'FALHA F2-14: archived_at não foi limpo ao reativar.';

  select count(*) into v_audit_count
  from public.audit_logs
  where business_id = v_biz_a
    and entity_type = 'customers'
    and entity_id = v_cust_a1
    and action in ('customer_archived', 'customer_reactivated');
  assert v_audit_count = 2, 'FALHA F2-15: auditoria de arquivamento/reativação ausente.';

  raise notice 'SUCESSO: Todos os 15 cenários SQL da Etapa F2 passaram.';
end $$;

rollback;
