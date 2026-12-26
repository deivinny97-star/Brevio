-- ============================================================================
-- BREVIO — SUÍTE pgTAP: ETAPA F1 (MULTI-TENANCY, RPCs E PERMISSÕES)
-- ============================================================================
-- Pré-requisito: pgTAP habilitado no banco de TESTES.
-- Execução: supabase test db OU psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/tests/stage_f1_multi_tenant_tests.sql
-- Execução segura dentro de BEGIN ... ROLLBACK (zero dados residuais).
-- ============================================================================

begin;

set local search_path = extensions, public, pg_temp;

select plan(13);

create or replace function pg_temp.run_stage_f1_tests()
returns setof text
language plpgsql
as $$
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
  v_tap jsonb := '[]'::jsonb;
  v_item jsonb;
begin
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values
    (v_user_a,    'f1-owner-a@example.invalid',   '{"full_name":"Owner A"}',   'authenticated', 'authenticated'),
    (v_manager_a, 'f1-manager-a@example.invalid', '{"full_name":"Manager A"}', 'authenticated', 'authenticated'),
    (v_staff_a,   'f1-staff-a@example.invalid',   '{"full_name":"Staff A"}',   'authenticated', 'authenticated'),
    (v_user_b,    'f1-owner-b@example.invalid',   '{"full_name":"Owner B"}',   'authenticated', 'authenticated');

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

  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_biz_a_id is not null and v_owner_a_member_id is not null,
    'msg', 'F1-1: create_business_with_owner retornou negócio e vínculo owner'
  ));

  select r.id into v_biz_a2_id
  from public.create_business_with_owner(
    p_name := 'Pizzaria Piloto A2',
    p_segment_slug := 'pizzeria',
    p_city := 'Campinas',
    p_state := 'SP'
  ) r;

  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_biz_a2_id is not null,
    'msg', 'F1-2: usuário criou segundo estabelecimento em segmento diferente'
  ));

  v_blocked := false;
  begin
    perform * from public.create_business_with_owner('Negócio Inválido', 'segmento-inexistente');
  exception when invalid_parameter_value then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'F1-3: RPC rejeita segmento inválido'
  ));

  insert into public.business_members (business_id, user_id, role, is_active)
  values
    (v_biz_a_id, v_manager_a, 'manager', true),
    (v_biz_a_id, v_staff_a,   'staff',   true);

  select exists (
    select 1 from public.get_business_members(v_biz_a_id) m
    where m.user_id = v_staff_a and m.email = 'f1-staff-a@example.invalid'
  ) into v_owner_saw_member_email;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_owner_saw_member_email,
    'msg', 'F1-4: owner visualiza e-mail de membro da própria equipe'
  ));

  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_user_b, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select r.id into v_biz_b_id
  from public.create_business_with_owner(
    p_name := 'Oficina Piloto B',
    p_segment_slug := 'workshop'
  ) r;

  v_blocked := false;
  begin
    perform * from public.get_business_members(v_biz_a_id);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'F1-5: usuário B bloqueado ao acessar membros do estabelecimento A'
  ));

  select count(*) into v_count from public.businesses where id = v_biz_a_id;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 0,
    'msg', format('F1-6: usuário B não visualiza estabelecimento A (obtido=%s)', v_count)
  ));

  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_staff_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  update public.businesses set name = 'Alterado por staff' where id = v_biz_a_id;
  get diagnostics v_count = row_count;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 0,
    'msg', format('F1-7: staff não edita estabelecimento A (linhas=%s)', v_count)
  ));

  select exists (
    select 1 from public.get_business_members(v_biz_a_id) m
    where m.user_id = v_user_a and m.email is not null
  ) into v_staff_saw_other_email;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', not v_staff_saw_other_email,
    'msg', 'F1-8: staff não visualiza e-mail de outro membro'
  ));

  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_manager_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  update public.businesses set description = 'Descrição atualizada por gerente' where id = v_biz_a_id;
  get diagnostics v_count = row_count;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 1,
    'msg', 'F1-9: gerente atualiza campo operacional permitido'
  ));

  v_blocked := false;
  begin
    update public.businesses set is_active = false where id = v_biz_a_id;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'F1-10: gerente bloqueado ao desativar estabelecimento'
  ));

  v_blocked := false;
  begin
    update public.businesses set owner_id = v_manager_a where id = v_biz_a_id;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'F1-11: gerente bloqueado ao alterar owner_id'
  ));

  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_user_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  v_blocked := false;
  begin
    update public.business_members set role = 'manager' where id = v_owner_a_member_id;
  exception when check_violation then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'F1-12: último proprietário não pode ser rebaixado'
  ));

  update public.businesses set is_active = false where id = v_biz_a_id;
  get diagnostics v_count = row_count;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 1,
    'msg', 'F1-13: owner consegue arquivar o próprio estabelecimento'
  ));

  update public.businesses set is_active = true where id = v_biz_a_id;

  reset role;

  for v_item in select value from jsonb_array_elements(v_tap) loop
    return next ok((v_item ->> 'ok')::boolean, v_item ->> 'msg');
  end loop;
end;
$$;

select * from pg_temp.run_stage_f1_tests();

select * from finish();

rollback;
