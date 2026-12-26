-- ============================================================================
-- BREVIO — SUÍTE pgTAP: SEGURANÇA RLS E INTEGRIDADE (POSTGRESQL / SUPABASE)
-- ============================================================================
-- Pré-requisito: extensão pgTAP habilitada no banco de TESTES (ex.: Supabase CLI
-- local já inclui pgTAP; em banco remoto de testes execute
-- `create extension if not exists pgtap with schema extensions;`).
--
-- Execução:
--   supabase test db   (local com CLI)  OU
--   psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/tests/rls_security_tests.sql
--
-- Toda a execução ocorre dentro de BEGIN ... ROLLBACK (zero dados residuais).
-- Todas as chamadas pgTAP (ok / finish) ocorrem após RESET ROLE para evitar
-- "permission denied for table __tresults__" sob papel authenticated.
-- ============================================================================

begin;

set local search_path = extensions, public, pg_temp;

select plan(21);

create or replace function pg_temp.run_rls_security_tests()
returns setof text
language plpgsql
as $$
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
  v_tap jsonb := '[]'::jsonb;
  v_item jsonb;
begin
  select id into v_seg_1 from public.segments where slug = 'barbershop' limit 1;
  select id into v_seg_2 from public.segments where slug = 'beauty-salon' limit 1;
  if v_seg_1 is null or v_seg_2 is null then
    raise exception 'Catálogo segments precisa estar populado.';
  end if;

  -- Cria usuários de teste em auth.users (dispara handle_new_user -> profiles).
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values
    (v_owner_a,   'test-owner-a@example.invalid',   '{"full_name":"Owner A"}',   'authenticated', 'authenticated'),
    (v_manager_a, 'test-manager-a@example.invalid', '{"full_name":"Manager A"}', 'authenticated', 'authenticated'),
    (v_staff_a,   'test-staff-a@example.invalid',   '{"full_name":"Staff A"}',   'authenticated', 'authenticated'),
    (v_owner_b,   'test-owner-b@example.invalid',   '{"full_name":"Owner B"}',   'authenticated', 'authenticated');

  -- TESTE 8: Criador do estabelecimento recebe automaticamente o vínculo owner
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  insert into public.businesses (owner_id, segment_id, name)
  values (v_owner_a, v_seg_1, 'Estabelecimento Teste A')
  returning id into v_biz_a;

  select id into v_owner_a_member_id
  from public.business_members
  where business_id = v_biz_a and user_id = v_owner_a and role = 'owner' and is_active = true;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_owner_a_member_id is not null,
    'msg', 'Teste 8: criador recebeu vínculo owner automático em A'
  ));

  -- Adiciona gerente e funcionário no estabelecimento A (como owner).
  insert into public.business_members (business_id, user_id, role, is_active)
  values
    (v_biz_a, v_manager_a, 'manager', true),
    (v_biz_a, v_staff_a,   'staff',   true);

  -- TESTE 6a: Owner A cria cliente/transação válidos e altera segment_id/is_active.
  insert into public.customers (business_id, full_name)
  values (v_biz_a, 'Cliente A')
  returning id into v_cust_a;

  insert into public.transactions (business_id, customer_id, type, description, amount_cents, created_by)
  values (v_biz_a, v_cust_a, 'income', 'Serviço teste A', 5000, v_owner_a);

  update public.businesses
  set segment_id = v_seg_2, is_active = false
  where id = v_biz_a;
  get diagnostics v_count = row_count;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 1,
    'msg', 'Teste 6a: Owner A consegue alterar segment_id e is_active em A'
  ));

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

  -- TESTE 1: Usuário de A não consegue acessar dados de B
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select count(*) into v_count from public.businesses where id = v_biz_b;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 0,
    'msg', format('Teste 1a: Owner A não enxerga business B (obtido=%s)', v_count)
  ));

  select count(*) into v_count from public.customers where business_id = v_biz_b;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 0,
    'msg', format('Teste 1b: Owner A não enxerga customers de B (obtido=%s)', v_count)
  ));

  select count(*) into v_count from public.transactions where business_id = v_biz_b;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 0,
    'msg', format('Teste 1c: Owner A não enxerga transactions de B (obtido=%s)', v_count)
  ));

  -- TESTE 2: Transação de A NÃO pode referenciar customer_id de B
  v_blocked := false;
  begin
    insert into public.transactions (business_id, customer_id, type, description, amount_cents, created_by)
    values (v_biz_a, v_cust_b, 'income', 'Tentativa cross-tenant', 1000, v_owner_a);
  exception when foreign_key_violation or insufficient_privilege or check_violation then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'Teste 2: transação em A rejeita customer_id de B'
  ));

  -- TESTE 7: Último proprietário NÃO pode ser rebaixado nem excluído
  v_blocked := false;
  begin
    update public.business_members set role = 'manager' where id = v_owner_a_member_id;
  exception when check_violation then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'Teste 7a: último owner não pode ser rebaixado para manager'
  ));

  v_blocked := false;
  begin
    delete from public.business_members where id = v_owner_a_member_id;
  exception when check_violation then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'Teste 7b: último owner não pode ser excluído'
  ));

  -- TESTES 3, 4, 5 e 6b: Gerente edita nome comum, mas NÃO owner_id/segment_id/is_active
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_manager_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  update public.businesses set name = 'Estabelecimento Teste A Editado' where id = v_biz_a;
  get diagnostics v_count = row_count;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 1,
    'msg', 'Teste 6b: gerente consegue editar nome cadastral comum em A'
  ));

  v_blocked := false;
  begin
    update public.businesses set owner_id = v_manager_a where id = v_biz_a;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'Teste 3: gerente bloqueado ao alterar owner_id'
  ));

  v_blocked := false;
  begin
    update public.businesses set segment_id = v_seg_2 where id = v_biz_a;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'Teste 4: gerente bloqueado ao alterar segment_id'
  ));

  v_blocked := false;
  begin
    update public.businesses set is_active = false where id = v_biz_a;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'Teste 5: gerente bloqueado ao alterar is_active'
  ));

  -- TESTE 9: Proteção de identidade e sincronização de profiles.email
  v_blocked := false;
  begin
    update public.profiles set email = 'forjado@example.invalid' where id = v_manager_a;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'Teste 9a: usuário autenticado bloqueado ao alterar profiles.email diretamente'
  ));

  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_manager_a, 'role', 'service_role')::text,
    true
  );
  v_blocked := false;
  begin
    update public.profiles set email = 'forjado-claim@example.invalid' where id = v_manager_a;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'Teste 9b: spoof de request.jwt.claims (role=service_role) continua bloqueado'
  ));

  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_manager_a, 'role', 'authenticated')::text,
    true
  );

  v_blocked := false;
  begin
    update public.profiles set id = gen_random_uuid() where id = v_manager_a;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'Teste 9c: alteração de profiles.id bloqueada'
  ));

  update public.profiles set full_name = 'Manager A Atualizado' where id = v_manager_a;
  get diagnostics v_count = row_count;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 1,
    'msg', 'Teste 9d: alteração de full_name do próprio perfil permitida'
  ));

  reset role;
  v_blocked := false;
  begin
    update public.profiles set email = 'divergente-auth@example.invalid' where id = v_manager_a;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'Teste 9e: UPDATE direto em profiles.email divergente de auth.users bloqueado mesmo após reset role'
  ));

  -- NOTA HONESTA: 9f/9g validam apenas o trigger no PostgreSQL, NÃO o fluxo
  -- HTTP/e-mail completo do GoTrue (supabase.auth.updateUser).
  update auth.users set email = 'test-manager-a-updated@example.invalid' where id = v_manager_a;
  select email into v_profile_email from public.profiles where id = v_manager_a;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_profile_email = 'test-manager-a-updated@example.invalid',
    'msg', format('Teste 9f: trigger sincroniza profiles.email com claims residuais (obtido=%s)', coalesce(v_profile_email, 'NULL'))
  ));

  perform set_config('request.jwt.claims', '', true);
  update auth.users set email = 'test-manager-a-final@example.invalid' where id = v_manager_a;
  select email into v_profile_email from public.profiles where id = v_manager_a;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_profile_email = 'test-manager-a-final@example.invalid',
    'msg', format('Teste 9g: trigger sincroniza profiles.email sem claims (obtido=%s)', coalesce(v_profile_email, 'NULL'))
  ));

  -- TESTE 10: Staff não pode criar serviços nem falsificar created_by
  perform set_config('request.jwt.claims', json_build_object('sub', v_staff_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  v_blocked := false;
  begin
    insert into public.services (business_id, name, price_cents)
    values (v_biz_a, 'Serviço não autorizado', 1000);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'Teste 10a: staff bloqueado ao inserir serviço'
  ));

  v_blocked := false;
  begin
    insert into public.transactions (business_id, customer_id, type, description, amount_cents, created_by)
    values (v_biz_a, v_cust_a, 'income', 'Spoof autoria', 1000, v_owner_a);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'Teste 10b: staff bloqueado ao falsificar created_by'
  ));

  -- Volta para o papel executor antes de emitir resultados pgTAP.
  reset role;

  for v_item in select value from jsonb_array_elements(v_tap) loop
    return next ok((v_item ->> 'ok')::boolean, v_item ->> 'msg');
  end loop;
end;
$$;

select * from pg_temp.run_rls_security_tests();

select * from finish();

rollback;
