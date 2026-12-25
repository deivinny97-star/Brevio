-- ============================================================================
-- BREVIO — SUÍTE DE TESTES SQL: ETAPAS F4 E F5 (DASHBOARDS E OPERAÇÕES)
-- ============================================================================
-- Executa inteiramente dentro de BEGIN ... ROLLBACK (nenhum dado persiste).
-- Execute em um banco PostgreSQL/Supabase com as migrations 1 a 6 aplicadas.
-- ============================================================================

begin;

do $$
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
begin
  -- Perfis fictícios exclusivamente dentro do ROLLBACK
  insert into auth.users (id, email) values
    (v_owner_a, 'owner_a_f45@example.test'),
    (v_staff_a, 'staff_a_f45@example.test'),
    (v_owner_b, 'owner_b_f45@example.test');

  -- Owner A cria estabelecimento A (barbershop)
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

  -- 1. Bloqueio de alteração direta de estoque em product_variants
  v_blocked := false;
  begin
    update public.product_variants set stock_quantity = 999 where id = v_var_a;
  exception when sqlstate '42501' then v_blocked := true; end;
  assert v_blocked, 'Falha: alteração direta de estoque de variação deveria ser bloqueada.';

  -- 2. Agenda: criação e bloqueio de conflito de horário (btree_gist)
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
  assert v_blocked, 'Falha: conflito de horário deveria ser impedido no banco.';

  -- 3. Agenda fora do horário de funcionamento
  v_blocked := false;
  begin
    perform public.create_appointment_atomic(
      v_biz_a, v_cust_a, v_prof_a, array[v_svc_a],
      '2026-12-28 20:00:00-03'::timestamptz, null, null, null, null, 'appt-f45-key-03'
    );
  exception when sqlstate '23514' then v_blocked := true; end;
  assert v_blocked, 'Falha: agendamento fora do horário deveria ser bloqueado.';

  -- 4. Venda atômica com cálculo no servidor + idempotência + baixa em variação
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
  assert v_sale_1 = v_sale_dup, 'Falha: idempotência de venda deveria retornar o mesmo ID.';
  select stock_quantity into v_stock from public.product_variants where id = v_var_a;
  assert v_stock = 3, format('Falha: estoque da variação deveria ser 3, obtido %s.', v_stock);
  assert (select total_cents from public.sales where id = v_sale_1) = 19500, 'Falha: total da venda deve ignorar preço do cliente (2 * 10000 - 500 = 19500).';

  -- Cancelamento de venda estorna estoque
  perform public.cancel_sale_atomic(v_biz_a, v_sale_1, 'Teste estorno');
  select stock_quantity into v_stock from public.product_variants where id = v_var_a;
  assert v_stock = 5, format('Falha: estoque da variação após cancelamento deveria voltar a 5, obtido %s.', v_stock);

  -- 5. Ordem de serviço com consumo e estorno de peça
  insert into public.customer_vehicles (business_id, customer_id, brand, model, year, plate)
    values (v_biz_a, v_cust_a, 'Fiat', 'Uno', 2020, 'ABC1D23') returning id into v_veh_a;
  v_wo_1 := public.create_work_order_atomic(v_biz_a, v_cust_a, v_veh_a, v_prof_a, 'Ruído no motor', null, 0, 'wo-f45-key-01');
  perform public.add_work_order_item_atomic(v_biz_a, v_wo_1, 'part', null, v_prod_a, 2, null);
  perform public.change_work_order_status(v_biz_a, v_wo_1, 'in_progress');
  select stock_quantity into v_stock from public.products where id = v_prod_a;
  assert v_stock = 8, format('Falha: OS em execução deveria consumir 2 peças (saldo 8), obtido %s.', v_stock);
  perform public.change_work_order_status(v_biz_a, v_wo_1, 'canceled', 'Cliente desistiu');
  select stock_quantity into v_stock from public.products where id = v_prod_a;
  assert v_stock = 10, format('Falha: cancelamento de OS deveria estornar peças (saldo 10), obtido %s.', v_stock);

  -- 6. Pedido de alimentação + mesa ocupada/liberada + adicional
  insert into public.dining_tables (business_id, label, capacity) values (v_biz_a, 'Mesa 01', 4) returning id into v_table_a;
  insert into public.product_modifiers (business_id, modifier_type, name, price_cents) values (v_biz_a, 'crust', 'Borda Catupiry', 1200) returning id into v_mod_a;
  v_fo_1 := public.create_food_order_atomic(
    v_biz_a, 'dine_in', v_cust_a, v_table_a, 'cash', 0, 'Sem cebola',
    jsonb_build_array(jsonb_build_object('productId', v_prod_a, 'quantity', 1, 'modifierIds', jsonb_build_array(v_mod_a))),
    'fo-f45-key-01'
  );
  assert (select status from public.dining_tables where id = v_table_a) = 'occupied', 'Falha: mesa deveria ficar ocupada.';
  assert (select total_cents from public.food_orders where id = v_fo_1) = 11200, 'Falha: total do pedido deve somar produto + adicional (10000 + 1200).';
  perform public.change_food_order_status(v_biz_a, v_fo_1, 'completed', null, 'cash');
  assert (select status from public.dining_tables where id = v_table_a) = 'available', 'Falha: mesa deveria liberar ao concluir pedido.';

  -- 7. Dashboard F4 agrega dados reais do próprio estabelecimento
  v_dash := public.get_business_dashboard_summary(v_biz_a, current_date - 1, current_date + 1, 'America/Sao_Paulo');
  assert (v_dash -> 'counts' ->> 'activeCustomers')::int = 1, 'Falha: activeCustomers esperado 1.';
  assert (v_dash -> 'foodOrders' ->> 'completedCount')::int = 1, 'Falha: foodOrders.completedCount esperado 1.';

  -- 8. Staff não pode aplicar desconto nem cancelar venda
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
  assert v_blocked, 'Falha: staff não pode aplicar desconto em venda.';

  -- 9. Isolamento cross-tenant (Owner B não acessa dashboard nem dados de A)
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  select id into v_biz_b from public.create_business_with_owner('Unidade Teste B', 'clothing-store');
  insert into public.customers (business_id, full_name) values (v_biz_b, 'Cliente B') returning id into v_cust_b;

  v_blocked := false;
  begin
    perform public.get_business_dashboard_summary(v_biz_a, current_date, current_date, 'America/Sao_Paulo');
  exception when sqlstate '42501' then v_blocked := true; end;
  assert v_blocked, 'Falha: Owner B não pode ler dashboard de Business A.';

  assert (select count(*) from public.sales where business_id = v_biz_a) = 0, 'Falha: Owner B não pode visualizar vendas de A.';
  assert (select count(*) from public.appointments where business_id = v_biz_a) = 0, 'Falha: Owner B não pode visualizar agendamentos de A.';
end $$;

rollback;
