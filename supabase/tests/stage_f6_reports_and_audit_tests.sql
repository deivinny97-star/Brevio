-- ============================================================================
-- BREVIO — SUÍTE DE TESTES SQL DA ETAPA F6 (RELATÓRIOS, ALERTAS E AUDITORIA)
-- Executa integralmente dentro de BEGIN ... ROLLBACK sem persistir dados.
-- ATENÇÃO: Esta suíte deve ser executada contra um PostgreSQL/Supabase real
-- após aplicar as 6 migrations anteriores + 20260107000000.
-- ============================================================================

begin;

do $$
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
begin
  select id into v_seg_retail from public.segments where slug = 'clothing-store' limit 1;
  if v_seg_retail is null then
    raise exception 'Segmento clothing-store nao encontrado.';
  end if;

  insert into auth.users (id, email) values
    (v_owner_a, 'f6-owner-a@brevio.test'),
    (v_staff_a, 'f6-staff-a@brevio.test'),
    (v_owner_b, 'f6-owner-b@brevio.test');

  -- Owner A cria Estabelecimento A
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select id into v_biz_a from public.create_business_with_owner('Loja F6 A', 'clothing-store');
  reset role;

  -- Owner B cria Estabelecimento B
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select id into v_biz_b from public.create_business_with_owner('Loja F6 B', 'clothing-store');
  reset role;

  -- Adiciona staff_a no Estabelecimento A
  insert into public.business_members (business_id, user_id, role, is_active)
  values (v_biz_a, v_staff_a, 'staff', true);

  -- Cria produto e variação no Estabelecimento A
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select id into v_prod_a from public.create_product_with_initial_stock(
    v_biz_a, 'Camiseta Teste F6', null, null, 'F6-01', null, 5000, 2000, true, 5, 2, 'f6-init-1'
  );
  insert into public.product_variants (business_id, product_id, label, price_override_cents)
  values (v_biz_a, v_prod_a, 'M Preto', 5000) returning id into v_var_a;

  -- 1) Alteração de preço da variação deve gravar em audit_logs
  update public.product_variants set price_override_cents = 5500 where id = v_var_a;
  select id into v_audit_id from public.audit_logs
  where business_id = v_biz_a and action = 'variant_price_updated' and entity_id = v_var_a limit 1;
  if v_audit_id is null then
    raise exception 'FALHA: alteracao de preco da variacao nao gerou registro em audit_logs.';
  end if;

  -- 2) Registro de exportação auditado
  perform public.log_report_export_audit(v_biz_a, 'inventory', 'csv', current_date - 7, current_date, 1);

  -- 3) Owner A acessa relatório de estoque e alertas reais
  v_report := public.get_business_report_data(v_biz_a, 'inventory', current_date - 7, current_date);
  if (v_report->'summary'->>'lowStockProducts')::int < 1 then
    raise exception 'FALHA: relatorio de estoque nao contabilizou produto com estoque baixo.';
  end if;
  v_alerts := public.get_business_operational_alerts(v_biz_a);
  if jsonb_array_length(v_alerts->'alerts') < 1 then
    raise exception 'FALHA: alerta operacional de estoque baixo nao foi gerado.';
  end if;
  reset role;

  -- 4) Imutabilidade de audit_logs (UPDATE/DELETE deve falhar)
  v_blocked := false;
  begin
    update public.audit_logs set action = 'tampered' where id = v_audit_id;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'FALHA: audit_logs permitiu UPDATE indevido.';
  end if;

  v_blocked := false;
  begin
    delete from public.audit_logs where id = v_audit_id;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'FALHA: audit_logs permitiu DELETE indevido.';
  end if;

  -- 5) Staff A NAO pode acessar relatórios, auditoria ou exportação
  perform set_config('request.jwt.claims', json_build_object('sub', v_staff_a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_blocked := false;
  begin
    perform public.get_business_report_data(v_biz_a, 'sales', current_date - 7, current_date);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'FALHA: staff conseguiu acessar relatorio gerencial.';
  end if;

  v_blocked := false;
  begin
    perform public.get_business_audit_logs(v_biz_a);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'FALHA: staff conseguiu acessar audit_logs.';
  end if;
  reset role;

  -- 6) Owner B NAO pode acessar relatórios ou alertas de Biz A (isolamento cross-tenant)
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_blocked := false;
  begin
    perform public.get_business_report_data(v_biz_a, 'operations_summary', current_date - 7, current_date);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'FALHA: usuario de outro estabelecimento acessou relatorio cruzado.';
  end if;

  v_blocked := false;
  begin
    perform public.get_business_operational_alerts(v_biz_a);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'FALHA: usuario de outro estabelecimento acessou alertas cruzados.';
  end if;
  reset role;

  raise notice 'SUCESSO: Todos os testes SQL da Etapa F6 passaram (reversao via ROLLBACK).';
end;
$$;

rollback;
