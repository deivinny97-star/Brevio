-- ============================================================================
-- BREVIO — SUÍTE DE TESTES SQL DA ETAPA F1 (MULTI-TENANCY, RPCs E PERMISSÕES)
-- ============================================================================
-- Execute em um projeto Supabase de TESTES (ou PostgreSQL 15+ local) após
-- aplicar as 3 migrations:
--   1. 20260101000000_phase1_foundation.sql
--   2. 20260102000000_harden_rls_and_integrity.sql
--   3. 20260103000000_stage_f1_businesses_core.sql
--
-- Execução segura dentro de BEGIN ... ROLLBACK (zero dados residuais).
-- ============================================================================

begin;

do $$
declare
  v_user_a uuid := gen_random_uuid();
  v_user_b uuid := gen_random_uuid();
  v_staff_a uuid := gen_random_uuid();
  v_manager_a uuid := gen_random_uuid();

  v_biz_a_id uuid;
  v_biz_a2_id uuid;
  v_biz_b_id uuid;
  v_owner_a_member_id uuid;

  v_count integer;
  v_blocked boolean;
  v_staff_saw_other_email boolean;
  v_owner_saw_member_email boolean;
begin
  -- Cria usuários de teste em auth.users (aciona handle_new_user -> profiles).
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values
    (v_user_a,    'f1-owner-a@example.invalid',   '{"full_name":"Owner A"}',   'authenticated', 'authenticated'),
    (v_manager_a, 'f1-manager-a@example.invalid', '{"full_name":"Manager A"}', 'authenticated', 'authenticated'),
    (v_staff_a,   'f1-staff-a@example.invalid',   '{"full_name":"Staff A"}',   'authenticated', 'authenticated'),
    (v_user_b,    'f1-owner-b@example.invalid',   '{"full_name":"Owner B"}',   'authenticated', 'authenticated');

  -- 1. Usuário A cria dois estabelecimentos em segmentos DIFERENTES via RPC atômica
  perform set_config('request.jwt.claims', json_build_object('sub', v_user_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select r.id, r.membership_id
  into v_biz_a_id, v_owner_a_member_id
  from public.create_business_with_owner(
    p_name := 'Barbearia Piloto A',
    p_segment_slug := 'barbershop',
    p_description := 'Unidade teste 1',
    p_phone := '(11) 99999-0001',
    p_email := 'contato-a@example.invalid',
    p_address := 'Rua Exemplo, 100',
    p_city := 'São Paulo',
    p_state := 'sp',
    p_postal_code := '01001-000'
  ) r;

  assert v_biz_a_id is not null and v_owner_a_member_id is not null,
    'FALHA F1-1: create_business_with_owner não retornou negócio e vínculo owner.';

  select r.id into v_biz_a2_id
  from public.create_business_with_owner(
    p_name := 'Pizzaria Piloto A2',
    p_segment_slug := 'pizzeria',
    p_city := 'Campinas',
    p_state := 'SP'
  ) r;

  assert v_biz_a2_id is not null,
    'FALHA F1-2: usuário não conseguiu criar segundo estabelecimento em segmento diferente.';

  -- Rejeita segmento inválido
  v_blocked := false;
  begin
    perform * from public.create_business_with_owner('Negócio Inválido', 'segmento-inexistente');
  exception when others then
    v_blocked := true;
  end;
  assert v_blocked, 'FALHA F1-3: RPC aceitou segmento inválido.';

  -- Owner A adiciona gerente e funcionário em A
  insert into public.business_members (business_id, user_id, role, is_active)
  values
    (v_biz_a_id, v_manager_a, 'manager', true),
    (v_biz_a_id, v_staff_a,   'staff',   true);

  -- Owner A vê e-mails da equipe pela RPC get_business_members
  select exists (
    select 1 from public.get_business_members(v_biz_a_id) m
    where m.user_id = v_staff_a and m.email = 'f1-staff-a@example.invalid'
  ) into v_owner_saw_member_email;
  assert v_owner_saw_member_email, 'FALHA F1-4: owner não conseguiu visualizar e-mail de membro da própria equipe.';

  -- Usuário B cria estabelecimento B
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_user_b, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select r.id into v_biz_b_id
  from public.create_business_with_owner(
    p_name := 'Oficina Piloto B',
    p_segment_slug := 'workshop'
  ) r;

  -- Usuário B NÃO pode ler membros nem editar estabelecimento A
  v_blocked := false;
  begin
    perform * from public.get_business_members(v_biz_a_id);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'FALHA F1-5: usuário B acessou membros do estabelecimento A!';

  select count(*) into v_count from public.businesses where id = v_biz_a_id;
  assert v_count = 0, 'FALHA F1-6: usuário B visualizou estabelecimento A!';

  -- Staff A não pode editar estabelecimento A nem ver e-mails de terceiros
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_staff_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  update public.businesses set name = 'Alterado por staff' where id = v_biz_a_id;
  get diagnostics v_count = row_count;
  assert v_count = 0, 'FALHA F1-7: staff conseguiu editar estabelecimento A!';

  select exists (
    select 1 from public.get_business_members(v_biz_a_id) m
    where m.user_id = v_user_a and m.email is not null
  ) into v_staff_saw_other_email;
  assert not v_staff_saw_other_email, 'FALHA F1-8: staff visualizou e-mail de outro membro!';

  -- Manager A pode editar dados operacionais, mas NÃO owner_id/segment_id/is_active
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_manager_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  update public.businesses set description = 'Descrição atualizada por gerente' where id = v_biz_a_id;
  get diagnostics v_count = row_count;
  assert v_count = 1, 'FALHA F1-9: gerente não conseguiu atualizar campo operacional permitido.';

  v_blocked := false;
  begin
    update public.businesses set is_active = false where id = v_biz_a_id;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'FALHA F1-10: gerente conseguiu desativar o estabelecimento!';

  v_blocked := false;
  begin
    update public.businesses set owner_id = v_manager_a where id = v_biz_a_id;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  assert v_blocked, 'FALHA F1-11: gerente conseguiu alterar owner_id!';

  -- Proteção do último proprietário
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_user_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  v_blocked := false;
  begin
    update public.business_members set role = 'manager' where id = v_owner_a_member_id;
  exception when check_violation then
    v_blocked := true;
  end;
  assert v_blocked, 'FALHA F1-12: último proprietário foi rebaixado!';

  -- Owner A consegue arquivar e reativar estabelecimento A
  update public.businesses set is_active = false where id = v_biz_a_id;
  get diagnostics v_count = row_count;
  assert v_count = 1, 'FALHA F1-13: owner não conseguiu arquivar o próprio estabelecimento.';

  update public.businesses set is_active = true where id = v_biz_a_id;

  raise notice 'SUCESSO: Todos os 13 cenários SQL da Etapa F1 passaram.';
end $$;

rollback;
