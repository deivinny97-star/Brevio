-- ============================================================================
-- BREVIO — SUÍTE pgTAP: ETAPA F6 (RELATÓRIOS, ALERTAS E AUDITORIA)
-- ============================================================================
-- Pré-requisito: pgTAP habilitado no banco de TESTES.
-- Execução: supabase test db OU psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/tests/stage_f6_reports_and_audit_tests.sql
-- Executa integralmente dentro de BEGIN ... ROLLBACK sem persistir dados.
-- ============================================================================

begin;

set local search_path = extensions, public, pg_temp;

select plan(9);

create or replace function pg_temp.run_stage_f6_tests()
returns setof text
language plpgsql
as $$
declare
  v_owner_a uuid := gen_random_uuid();
  v_staff_a uuid := gen_random_uuid();
  v_owner_b uuid := gen_random_uuid();
  v_seg_retail uuid;
  v_biz_a uuid;
  v_biz_b uuid;
  v_prod_a uuid;
  v_var_a uuid;
  v_audit_id uuid;
  v_report jsonb;
  v_alerts jsonb;
  v_blocked boolean := false;
  v_tap jsonb := '[]'::jsonb;
  v_item jsonb;
begin
  select id into v_seg_retail from public.segments where slug = 'clothing-store' limit 1;
  if v_seg_retail is null then
    raise exception 'Segmento clothing-store nao encontrado.';
  end if;

  insert into auth.users (id, email, raw_user_meta_data, aud, role) values
    (v_owner_a, 'f6-owner-a@brevio.invalid', '{"full_name":"Owner A F6"}'::jsonb, 'authenticated', 'authenticated'),
    (v_staff_a, 'f6-staff-a@brevio.invalid', '{"full_name":"Staff A F6"}'::jsonb, 'authenticated', 'authenticated'),
    (v_owner_b, 'f6-owner-b@brevio.invalid', '{"full_name":"Owner B F6"}'::jsonb, 'authenticated', 'authenticated');

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select id into v_biz_a from public.create_business_with_owner('Loja F6 A', 'clothing-store');
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select id into v_biz_b from public.create_business_with_owner('Loja F6 B', 'clothing-store');
  reset role;

  insert into public.business_members (business_id, user_id, role, is_active)
  values (v_biz_a, v_staff_a, 'staff', true);

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select id into v_prod_a from public.create_product_with_initial_stock(
    v_biz_a, 'Camiseta Teste F6', null, null, 'F6-01', null, 5000, 2000, true, 5, 2, 'f6-init-1'
  );
  insert into public.product_variants (business_id, product_id, label, price_override_cents)
  values (v_biz_a, v_prod_a, 'M Preto', 5000) returning id into v_var_a;

  update public.product_variants set price_override_cents = 5500 where id = v_var_a;
  select id into v_audit_id from public.audit_logs
  where business_id = v_biz_a and action = 'variant_price_updated' and entity_id = v_var_a limit 1;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_audit_id is not null,
    'msg', 'F6-1: alteração de preço da variação gerou registro em audit_logs'
  ));

  perform public.log_report_export_audit(v_biz_a, 'inventory', 'csv', current_date - 7, current_date, 1);

  v_report := public.get_business_report_data(v_biz_a, 'inventory', current_date - 7, current_date);
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', (v_report->'summary'->>'lowStockProducts')::int >= 1,
    'msg', 'F6-3a: relatório de estoque contabiliza produto com estoque baixo'
  ));

  v_alerts := public.get_business_operational_alerts(v_biz_a);
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', jsonb_array_length(v_alerts->'alerts') >= 1,
    'msg', 'F6-3b: alerta operacional de estoque baixo gerado'
  ));
  reset role;

  v_blocked := false;
  begin
    update public.audit_logs set action = 'tampered' where id = v_audit_id;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'F6-4a: audit_logs bloqueia UPDATE (imutabilidade)'
  ));

  v_blocked := false;
  begin
    delete from public.audit_logs where id = v_audit_id;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'F6-4b: audit_logs bloqueia DELETE (imutabilidade)'
  ));

  perform set_config('request.jwt.claims', json_build_object('sub', v_staff_a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_blocked := false;
  begin
    perform public.get_business_report_data(v_biz_a, 'sales', current_date - 7, current_date);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'F6-5a: staff bloqueado ao acessar relatório gerencial'
  ));

  v_blocked := false;
  begin
    perform public.get_business_audit_logs(v_biz_a);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'F6-5b: staff bloqueado ao acessar audit_logs'
  ));
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_blocked := false;
  begin
    perform public.get_business_report_data(v_biz_a, 'operations_summary', current_date - 7, current_date);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'F6-6a: Owner B bloqueado ao acessar relatório cruzado'
  ));

  v_blocked := false;
  begin
    perform public.get_business_operational_alerts(v_biz_a);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'F6-6b: Owner B bloqueado ao acessar alertas cruzados'
  ));
  reset role;

  for v_item in select value from jsonb_array_elements(v_tap) loop
    return next ok((v_item ->> 'ok')::boolean, v_item ->> 'msg');
  end loop;
end;
$$;

select * from pg_temp.run_stage_f6_tests();

select * from finish();

rollback;
