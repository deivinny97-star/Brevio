-- ============================================================================
-- BREVIO — SUÍTE pgTAP: ETAPAS F4 E F5 (DASHBOARDS E OPERAÇÕES)
-- ============================================================================
-- Pré-requisito: pgTAP habilitado no banco de TESTES.
-- Execução: supabase test db OU psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/tests/stage_f4_f5_operations_tests.sql
-- Executa inteiramente dentro de BEGIN ... ROLLBACK (zero dados residuais).
-- ============================================================================

begin;

set local search_path = extensions, public, pg_temp;

select plan(18);

create or replace function pg_temp.run_stage_f4_f5_tests()
returns setof text
language plpgsql
as $$
declare
  v_owner_a uuid := gen_random_uuid();
  v_staff_a uuid := gen_random_uuid();
  v_owner_b uuid := gen_random_uuid();
  v_biz_a uuid;
  v_biz_b uuid;
  v_cust_a uuid;
  v_cust_b uuid;
  v_prof_a uuid;
  v_svc_a uuid;
  v_prod_a uuid;
  v_var_a uuid;
  v_veh_a uuid;
  v_table_a uuid;
  v_mod_a uuid;
  v_appt_1 uuid;
  v_sale_1 uuid;
  v_sale_dup uuid;
  v_wo_1 uuid;
  v_fo_1 uuid;
  v_dash jsonb;
  v_stock numeric;
  v_blocked boolean;
  v_tap jsonb := '[]'::jsonb;
  v_item jsonb;
begin
  insert into auth.users (id, email, raw_user_meta_data, aud, role) values
    (v_owner_a, 'owner_a_f45@example.invalid', '{"full_name":"Owner A F45"}'::jsonb, 'authenticated', 'authenticated'),
    (v_staff_a, 'staff_a_f45@example.invalid', '{"full_name":"Staff A F45"}'::jsonb, 'authenticated', 'authenticated'),
    (v_owner_b, 'owner_b_f45@example.invalid', '{"full_name":"Owner B F45"}'::jsonb, 'authenticated', 'authenticated');

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select id into v_biz_a from public.create_business_with_owner('Unidade Teste A', 'barbershop');
  insert into public.customers (business_id, full_name) values (v_biz_a, 'Cliente Teste A') returning id into v_cust_a;
  insert into public.professionals (business_id, name, role_label) values (v_biz_a, 'Profissional A', 'Especialista') returning id into v_prof_a;
  insert into public.business_hours (business_id, day_of_week, is_open, open_time, close_time)
    values (v_biz_a, extract(dow from date '2026-12-28')::smallint, true, '08:00', '18:00');
  insert into public.services (business_id, name, price_cents, duration_minutes) values (v_biz_a, 'Corte Teste', 5000, 30) returning id into v_svc_a;

  select id into v_prod_a from public.create_product_with_initial_stock(
    v_biz_a, 'Produto Estoque A', null, null, 'SKU-F5-01', null, 10000, 5000, true, 2, 10, 'init-f45-key-01'
  );
  insert into public.product_variants (business_id, product_id, label, size, color, sku)
    values (v_biz_a, v_prod_a, 'M / Preto', 'M', 'Preto', 'SKU-F5-01-M') returning id into v_var_a;
  perform public.record_variant_inventory_movement(v_biz_a, v_var_a, 'in', 5, 'Carga inicial teste', 'var-init-f45-01');

  v_blocked := false;
  begin
    update public.product_variants set stock_quantity = 999 where id = v_var_a;
  exception when sqlstate '42501' then v_blocked := true; end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'F45-1: alteração direta de estoque em product_variants bloqueada'
  ));

  v_appt_1 := public.create_appointment_atomic(
    v_biz_a, v_cust_a, v_prof_a, array[v_svc_a],
    '2026-12-28 10:00:00-03'::timestamptz, null, null, null, 'Obs teste', 'appt-f45-key-01'
  );
  v_blocked := false;
  begin
    perform public.create_appointment_atomic(
      v_biz_a, v_cust_a, v_prof_a, array[v_svc_a],
      '2026-12-28 10:15:00-03'::timestamptz, null, null, null, null, 'appt-f45-key-02'
    );
  exception when sqlstate '23P01' then v_blocked := true; end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'F45-2: conflito de horário bloqueado por btree_gist (23P01)'
  ));

  v_blocked := false;
  begin
    perform public.create_appointment_atomic(
      v_biz_a, v_cust_a, v_prof_a, array[v_svc_a],
      '2026-12-28 20:00:00-03'::timestamptz, null, null, null, null, 'appt-f45-key-03'
    );
  exception when sqlstate '23514' then v_blocked := true; end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'F45-3: agendamento fora do horário bloqueado (23514)'
  ));

  v_sale_1 := public.create_sale_atomic(
    v_biz_a, v_cust_a, 'pix', 500, 'Venda teste',
    jsonb_build_array(jsonb_build_object('productId', v_prod_a, 'variantId', v_var_a, 'quantity', 2, 'unitPriceCents', 1)),
    'sale-f45-key-01'
  );
  v_sale_dup := public.create_sale_atomic(
    v_biz_a, v_cust_a, 'pix', 500, 'Venda dup',
    jsonb_build_array(jsonb_build_object('productId', v_prod_a, 'variantId', v_var_a, 'quantity', 2)),
    'sale-f45-key-01'
  );
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_sale_1 = v_sale_dup,
    'msg', 'F45-4a: idempotência de venda retorna mesmo ID'
  ));

  select stock_quantity into v_stock from public.product_variants where id = v_var_a;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_stock = 3,
    'msg', format('F45-4b: estoque da variação cai para 3 (obtido=%s)', v_stock)
  ));

  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', (select total_cents from public.sales where id = v_sale_1) = 19500,
    'msg', 'F45-4c: total da venda calculado no servidor (19500)'
  ));

  perform public.cancel_sale_atomic(v_biz_a, v_sale_1, 'Teste estorno');
  select stock_quantity into v_stock from public.product_variants where id = v_var_a;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_stock = 5,
    'msg', format('F45-4d: cancelamento de venda estorna variação para 5 (obtido=%s)', v_stock)
  ));

  insert into public.customer_vehicles (business_id, customer_id, brand, model, year, plate)
    values (v_biz_a, v_cust_a, 'Fiat', 'Uno', 2020, 'ABC1D23') returning id into v_veh_a;
  v_wo_1 := public.create_work_order_atomic(v_biz_a, v_cust_a, v_veh_a, v_prof_a, 'Ruído no motor', null, 0, 'wo-f45-key-01');
  perform public.add_work_order_item_atomic(v_biz_a, v_wo_1, 'part', null, v_prod_a, 2, null);
  perform public.change_work_order_status(v_biz_a, v_wo_1, 'in_progress');
  select stock_quantity into v_stock from public.products where id = v_prod_a;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_stock = 8,
    'msg', format('F45-5a: OS em execução consome 2 peças (obtido=%s)', v_stock)
  ));

  perform public.change_work_order_status(v_biz_a, v_wo_1, 'canceled', 'Cliente desistiu');
  select stock_quantity into v_stock from public.products where id = v_prod_a;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_stock = 10,
    'msg', format('F45-5b: cancelamento de OS estorna peças (obtido=%s)', v_stock)
  ));

  insert into public.dining_tables (business_id, label, capacity) values (v_biz_a, 'Mesa 01', 4) returning id into v_table_a;
  insert into public.product_modifiers (business_id, modifier_type, name, price_cents) values (v_biz_a, 'crust', 'Borda Catupiry', 1200) returning id into v_mod_a;
  v_fo_1 := public.create_food_order_atomic(
    v_biz_a, 'dine_in', v_cust_a, v_table_a, 'cash', 0, 'Sem cebola',
    jsonb_build_array(jsonb_build_object('productId', v_prod_a, 'quantity', 1, 'modifierIds', jsonb_build_array(v_mod_a))),
    'fo-f45-key-01'
  );
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', (select status from public.dining_tables where id = v_table_a) = 'occupied',
    'msg', 'F45-6a: mesa fica ocupada ao abrir pedido'
  ));
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', (select total_cents from public.food_orders where id = v_fo_1) = 11200,
    'msg', 'F45-6b: total do pedido soma produto + adicional (11200)'
  ));

  perform public.change_food_order_status(v_biz_a, v_fo_1, 'completed', null, 'cash');
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', (select status from public.dining_tables where id = v_table_a) = 'available',
    'msg', 'F45-6c: mesa liberada ao concluir pedido'
  ));

  v_dash := public.get_business_dashboard_summary(v_biz_a, current_date - 1, current_date + 1, 'America/Sao_Paulo');
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', (v_dash -> 'counts' ->> 'activeCustomers')::int = 1,
    'msg', 'F45-7a: dashboard activeCustomers = 1'
  ));
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', (v_dash -> 'foodOrders' ->> 'completedCount')::int = 1,
    'msg', 'F45-7b: dashboard foodOrders.completedCount = 1'
  ));

  insert into public.business_members (business_id, user_id, role, is_active) values (v_biz_a, v_staff_a, 'staff', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_staff_a, 'role', 'authenticated')::text, true);
  v_blocked := false;
  begin
    perform public.create_sale_atomic(
      v_biz_a, null, 'cash', 500, null,
      jsonb_build_array(jsonb_build_object('productId', v_prod_a, 'quantity', 1)),
      'sale-f45-staff-disc'
    );
  exception when sqlstate '42501' then v_blocked := true; end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'F45-8: staff bloqueado ao aplicar desconto em venda'
  ));

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  select id into v_biz_b from public.create_business_with_owner('Unidade Teste B', 'clothing-store');
  insert into public.customers (business_id, full_name) values (v_biz_b, 'Cliente B') returning id into v_cust_b;

  v_blocked := false;
  begin
    perform public.get_business_dashboard_summary(v_biz_a, current_date, current_date, 'America/Sao_Paulo');
  exception when sqlstate '42501' then v_blocked := true; end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_blocked,
    'msg', 'F45-9a: Owner B bloqueado ao ler dashboard de A'
  ));

  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', (select count(*) from public.sales where business_id = v_biz_a) = 0,
    'msg', 'F45-9b: Owner B visualiza 0 vendas de A'
  ));

  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', (select count(*) from public.appointments where business_id = v_biz_a) = 0,
    'msg', 'F45-9c: Owner B visualiza 0 agendamentos de A'
  ));

  reset role;

  for v_item in select value from jsonb_array_elements(v_tap) loop
    return next ok((v_item ->> 'ok')::boolean, v_item ->> 'msg');
  end loop;
end;
$$;

select * from pg_temp.run_stage_f4_f5_tests();

select * from finish();

rollback;
