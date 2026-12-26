-- ============================================================================
-- BREVIO — SUÍTE pgTAP: ETAPA F2 (CLIENTES, RLS, BUSCA E ARQUIVAMENTO)
-- ============================================================================
-- Pré-requisito: pgTAP habilitado no banco de TESTES.
-- Execução: supabase test db OU psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/tests/stage_f2_customers_tests.sql
-- Execução segura em BEGIN ... ROLLBACK (zero dados residuais).
-- ============================================================================

begin;

set local search_path = extensions, public, pg_temp;

select plan(15);

create or replace function pg_temp.run_stage_f2_tests()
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

  v_cust_a1 uuid;
  v_cust_a2 uuid;
  v_cust_b1 uuid;

  v_count integer;
  v_blocked boolean;
  v_archived_at timestamptz;
  v_audit_count integer;
  v_tap jsonb := '[]'::jsonb;
  v_item jsonb;
begin
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values
    (v_owner_a,   'f2-owner-a@example.invalid',   '{"full_name":"Owner A"}',   'authenticated', 'authenticated'),
    (v_manager_a, 'f2-manager-a@example.invalid', '{"full_name":"Manager A"}', 'authenticated', 'authenticated'),
    (v_staff_a,   'f2-staff-a@example.invalid',   '{"full_name":"Staff A"}',   'authenticated', 'authenticated'),
    (v_owner_b,   'f2-owner-b@example.invalid',   '{"full_name":"Owner B"}',   'authenticated', 'authenticated');

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select r.id into v_biz_a
  from public.create_business_with_owner('Barbearia F2 A', 'barbershop') r;

  insert into public.business_members (business_id, user_id, role, is_active)
  values
    (v_biz_a, v_manager_a, 'manager', true),
    (v_biz_a, v_staff_a,   'staff',   true);

  insert into public.customers (business_id, full_name, phone, email, notes)
  values
    (v_biz_a, 'Marina Souza', '(11) 98888-1234', 'marina@example.invalid', 'Preferência manhã')
  returning id into v_cust_a1;

  insert into public.customers (business_id, full_name, phone)
  values
    (v_biz_a, 'João Oliveira', '(21) 97777-5678')
  returning id into v_cust_a2;

  select count(*) into v_count
  from public.search_business_customers(v_biz_a, '11988881234', 'active', 1, 20);
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 1,
    'msg', format('F2-1: busca por dígitos do telefone encontra Marina Souza (obtido=%s)', v_count)
  ));

  select count(*) into v_count
  from public.search_business_customers(v_biz_a, 'marina@example', 'active', 1, 20);
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 1,
    'msg', format('F2-2: busca por e-mail encontra Marina Souza (obtido=%s)', v_count)
  ));

  select count(*) into v_count
  from public.search_business_customers(v_biz_a, '%', 'active', 1, 20);
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 0,
    'msg', format('F2-3: caractere %% é escapado na busca (obtido=%s)', v_count)
  ));

  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select r.id into v_biz_b
  from public.create_business_with_owner('Pizzaria F2 B', 'pizzeria') r;

  insert into public.customers (business_id, full_name, phone)
  values (v_biz_b, 'Cliente Externo B', '(31) 96666-0000')
  returning id into v_cust_b1;

  select count(*) into v_count from public.customers where id = v_cust_a1;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 0,
    'msg', format('F2-4: Owner B não acessa cliente de A via SELECT (obtido=%s)', v_count)
  ));

  v_blocked := false;
  begin
    perform * from public.search_business_customers(v_biz_a, null, 'all', 1, 20);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'F2-5: Owner B bloqueado ao pesquisar clientes de A via RPC'
  ));

  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_staff_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  insert into public.customers (business_id, full_name)
  values (v_biz_a, 'Cliente Criado por Staff');

  update public.customers set full_name = 'Alterado por Staff' where id = v_cust_a1;
  get diagnostics v_count = row_count;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 0,
    'msg', format('F2-6: staff não edita cliente (linhas=%s)', v_count)
  ));

  delete from public.customers where id = v_cust_a1;
  get diagnostics v_count = row_count;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 0,
    'msg', format('F2-7: staff não exclui cliente (linhas=%s)', v_count)
  ));

  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_manager_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  update public.customers set notes = 'Atualizado por gerente' where id = v_cust_a1;
  get diagnostics v_count = row_count;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 1,
    'msg', 'F2-8: gerente edita cliente permitido'
  ));

  v_blocked := false;
  begin
    update public.customers set business_id = v_biz_b where id = v_cust_a1;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'F2-9: gerente bloqueado ao transferir business_id do cliente'
  ));

  delete from public.customers where id = v_cust_a1;
  get diagnostics v_count = row_count;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 0,
    'msg', format('F2-10: gerente não exclui cliente fisicamente (linhas=%s)', v_count)
  ));

  update public.customers set is_active = false where id = v_cust_a1;
  select archived_at into v_archived_at from public.customers where id = v_cust_a1;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_archived_at is not null,
    'msg', 'F2-11: archived_at preenchido ao arquivar'
  ));

  select count(*) into v_count
  from public.search_business_customers(v_biz_a, 'Marina', 'active', 1, 20);
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 0,
    'msg', format('F2-12: cliente arquivado ausente no filtro active (obtido=%s)', v_count)
  ));

  select count(*) into v_count
  from public.search_business_customers(v_biz_a, 'Marina', 'archived', 1, 20);
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_count = 1,
    'msg', format('F2-13: cliente arquivado presente no filtro archived (obtido=%s)', v_count)
  ));

  update public.customers set is_active = true where id = v_cust_a1;
  select archived_at into v_archived_at from public.customers where id = v_cust_a1;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_archived_at is null,
    'msg', 'F2-14: archived_at limpo ao reativar'
  ));

  select count(*) into v_audit_count
  from public.audit_logs
  where business_id = v_biz_a
    and entity_type = 'customers'
    and entity_id = v_cust_a1
    and action in ('customer_archived', 'customer_reactivated');
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_audit_count = 2,
    'msg', format('F2-15: auditoria de arquivamento/reativação registrada (obtido=%s)', v_audit_count)
  ));

  reset role;

  for v_item in select value from jsonb_array_elements(v_tap) loop
    return next ok((v_item ->> 'ok')::boolean, v_item ->> 'msg');
  end loop;
end;
$$;

select * from pg_temp.run_stage_f2_tests();

select * from finish();

rollback;
