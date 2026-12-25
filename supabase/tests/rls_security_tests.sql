-- ============================================================================
-- BREVIO — SUÍTE DE TESTES DE SEGURANÇA RLS E INTEGRIDADE (POSTGRESQL / SUPABASE)
-- ============================================================================
-- COMO EXECUTAR:
--   Execute no SQL Editor de um projeto Supabase de TESTES (ou PostgreSQL local
--   após aplicar as duas migrations).
--
--   Toda a execução ocorre dentro de BEGIN ... ROLLBACK, não deixando nenhum
--   dado fictício salvo no banco após o teste.
--
-- COBERTURA DOS 10 CENÁRIOS OBRIGATÓRIOS:
--   1. Usuário A não acessa dados do estabelecimento B.
--   2. Transação do estabelecimento A não pode usar cliente do estabelecimento B.
--   3. Gerente não consegue alterar owner_id.
--   4. Gerente não consegue alterar segment_id.
--   5. Gerente não consegue alterar is_active.
--   6. Proprietário consegue realizar operações autorizadas.
--   7. O último proprietário não pode ser removido nem rebaixado.
--   8. O criador do estabelecimento recebe automaticamente o vínculo de owner.
--   9. Usuário não consegue alterar livremente profiles.email.
--  10. Operações não autorizadas são rejeitadas diretamente pelo banco.
-- ============================================================================

begin;

do $$
declare
  v_owner_a   uuid := gen_random_uuid();
  v_manager_a uuid := gen_random_uuid();
  v_staff_a   uuid := gen_random_uuid();
  v_owner_b   uuid := gen_random_uuid();

  v_seg_1 uuid;
  v_seg_2 uuid;

  v_biz_a uuid;
  v_biz_b uuid;

  v_cust_a uuid;
  v_cust_b uuid;

  v_owner_a_member_id uuid;
  v_count integer;
  v_blocked boolean;
  v_profile_email text;
begin
  -- Seleciona dois segmentos reais existentes do catálogo inicial.
  select id into v_seg_1 from public.segments where slug = 'barbershop' limit 1;
  select id into v_seg_2 from public.segments where slug = 'beauty-salon' limit 1;
  assert v_seg_1 is not null and v_seg_2 is not null, 'Catálogo segments precisa estar populado.';

  -- Cria usuários de teste em auth.users (dispara handle_new_user -> profiles).
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values
    (v_owner_a,   'test-owner-a@example.invalid',   '{"full_name":"Owner A"}',   'authenticated', 'authenticated'),
    (v_manager_a, 'test-manager-a@example.invalid', '{"full_name":"Manager A"}', 'authenticated', 'authenticated'),
    (v_staff_a,   'test-staff-a@example.invalid',   '{"full_name":"Staff A"}',   'authenticated', 'authenticated'),
    (v_owner_b,   'test-owner-b@example.invalid',   '{"full_name":"Owner B"}',   'authenticated', 'authenticated');

  -- --------------------------------------------------------------------------
  -- TESTE 8: Criador do estabelecimento recebe automaticamente o vínculo owner
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  insert into public.businesses (owner_id, segment_id, name)
  values (v_owner_a, v_seg_1, 'Estabelecimento Teste A')
  returning id into v_biz_a;

  select id into v_owner_a_member_id
  from public.business_members
  where business_id = v_biz_a and user_id = v_owner_a and role = 'owner' and is_active = true;
  assert v_owner_a_member_id is not null, 'FALHA Teste 8: criador não recebeu vínculo owner automático em A.';

  -- Adiciona gerente e funcionário no estabelecimento A (como owner).
  insert into public.business_members (business_id, user_id, role, is_active)
  values
    (v_biz_a, v_manager_a, 'manager', true),
    (v_biz_a, v_staff_a,   'staff',   true);

  -- TESTE 6 (parte 1): Owner A cria cliente e transação válidos em A.
  insert into public.customers (business_id, full_name)
  values (v_biz_a, 'Cliente A')
  returning id into v_cust_a;

  insert into public.transactions (business_id, customer_id, type, description, amount_cents, created_by)
  values (v_biz_a, v_cust_a, 'income', 'Serviço teste A', 5000, v_owner_a);

  -- Owner A altera is_active / segment_id (permitido para owner).
  update public.businesses
  set segment_id = v_seg_2, is_active = false
  where id = v_biz_a;

  update public.businesses
  set segment_id = v_seg_1, is_active = true
  where id = v_biz_a;

  -- Cria estabelecimento B como Owner B.
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  set local role authenticated;

  insert into public.businesses (owner_id, segment_id, name)
  values (v_owner_b, v_seg_1, 'Estabelecimento Teste B')
  returning id into v_biz_b;

  insert into public.customers (business_id, full_name)
  values (v_biz_b, 'Cliente B')
  returning id into v_cust_b;

  -- --------------------------------------------------------------------------
  -- TESTE 1: Usuário de A não consegue acessar dados de B
  -- --------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select count(*) into v_count from public.businesses where id = v_biz_b;
  assert v_count = 0, 'FALHA Teste 1: Owner A conseguiu enxergar business B.';

  select count(*) into v_count from public.customers where business_id = v_biz_b;
  assert v_count = 0, 'FALHA Teste 1: Owner A conseguiu enxergar customers de B.';

  select count(*) into v_count from public.transactions where business_id = v_biz_b;
  assert v_count = 0, 'FALHA Teste 1: Owner A conseguiu enxergar transactions de B.';

  -- --------------------------------------------------------------------------
  -- TESTE 2: Transação de A NÃO pode referenciar customer_id de B
  -- --------------------------------------------------------------------------
  v_blocked := false;
  begin
    insert into public.transactions (business_id, customer_id, type, description, amount_cents, created_by)
    values (v_biz_a, v_cust_b, 'income', 'Tentativa cross-tenant', 1000, v_owner_a);
  exception when others then
    v_blocked := true;
  end;
  assert v_blocked, 'FALHA Teste 2: transação em A aceitou customer_id do estabelecimento B!';

  -- --------------------------------------------------------------------------
  -- TESTE 7: Último proprietário NÃO pode ser rebaixado nem excluído
  -- --------------------------------------------------------------------------
  v_blocked := false;
  begin
    update public.business_members
    set role = 'manager'
    where id = v_owner_a_member_id;
  exception when others then
    v_blocked := true;
  end;
  assert v_blocked, 'FALHA Teste 7a: último owner foi rebaixado para manager!';

  v_blocked := false;
  begin
    delete from public.business_members
    where id = v_owner_a_member_id;
  exception when others then
    v_blocked := true;
  end;
  assert v_blocked, 'FALHA Teste 7b: último owner foi excluído!';

  -- --------------------------------------------------------------------------
  -- TESTES 3, 4, 5: Gerente NÃO pode alterar owner_id, segment_id ou is_active
  -- --------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_manager_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- Gerente PODE alterar nome cadastral comum.
  update public.businesses set name = 'Estabelecimento Teste A Editado' where id = v_biz_a;

  -- TESTE 3: owner_id bloqueado
  v_blocked := false;
  begin
    update public.businesses set owner_id = v_manager_a where id = v_biz_a;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'FALHA Teste 3: gerente conseguiu alterar owner_id!';

  -- TESTE 4: segment_id bloqueado
  v_blocked := false;
  begin
    update public.businesses set segment_id = v_seg_2 where id = v_biz_a;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'FALHA Teste 4: gerente conseguiu alterar segment_id!';

  -- TESTE 5: is_active bloqueado
  v_blocked := false;
  begin
    update public.businesses set is_active = false where id = v_biz_a;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'FALHA Teste 5: gerente conseguiu alterar is_active!';

  -- --------------------------------------------------------------------------
  -- TESTE 9: Usuário NÃO pode alterar livremente profiles.email
  -- --------------------------------------------------------------------------
  v_blocked := false;
  begin
    update public.profiles set email = 'forjado@example.invalid' where id = v_manager_a;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'FALHA Teste 9: usuário alterou profiles.email diretamente!';

  -- Sincronização legítima via auth.users funciona automaticamente.
  reset role;
  update auth.users set email = 'test-manager-a-updated@example.invalid' where id = v_manager_a;
  select email into v_profile_email from public.profiles where id = v_manager_a;
  assert v_profile_email = 'test-manager-a-updated@example.invalid',
    'FALHA Teste 9b: profiles.email não sincronizou após atualização em auth.users.';

  -- --------------------------------------------------------------------------
  -- TESTE 10: Staff não pode criar serviços nem falsificar created_by
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', v_staff_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  v_blocked := false;
  begin
    insert into public.services (business_id, name, price_cents)
    values (v_biz_a, 'Serviço não autorizado', 1000);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'FALHA Teste 10a: staff conseguiu inserir serviço!';

  v_blocked := false;
  begin
    insert into public.transactions (business_id, customer_id, type, description, amount_cents, created_by)
    values (v_biz_a, v_cust_a, 'income', 'Spoof autoria', 1000, v_owner_a);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'FALHA Teste 10b: staff conseguiu falsificar created_by!';

  raise notice 'SUCESSO: Todos os 10 cenários de segurança RLS e integridade passaram.';
end $$;

rollback;
