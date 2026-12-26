-- ============================================================================
-- BREVIO — SUÍTE pgTAP: ETAPA H1.5 a H1.8
-- Validação de integridade de agendamentos, vínculos compostos, disponibilidade
-- fail-closed e numeração atômica de fila diária.
-- ============================================================================
-- Pré-requisito: pgTAP habilitado no banco de TESTES.
-- Execução: supabase test db OU psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/tests/stage_h1_5_to_h1_8_tests.sql
-- Execução segura e reversível dentro de BEGIN ... ROLLBACK.
-- NOTA: para concorrência real da fila diária e conflitos de agenda, execute
-- duas sessões paralelas independentes fora de ROLLBACK em banco de testes.
-- ============================================================================

begin;

set local search_path = extensions, public, pg_temp;

select plan(21);

create or replace function pg_temp.run_stage_h1_5_to_h1_8_tests()
returns setof text
language plpgsql
as $$
declare
  v_owner_a uuid := gen_random_uuid();
  v_owner_b uuid := gen_random_uuid();
  v_seg_barber uuid;
  v_seg_workshop uuid;
  v_biz_a uuid := gen_random_uuid();
  v_biz_b uuid := gen_random_uuid();
  v_biz_no_hours uuid := gen_random_uuid();
  v_cust_a1 uuid;
  v_cust_a2 uuid;
  v_cust_b1 uuid;
  v_prof_a uuid;
  v_prof_a_partial uuid;
  v_prof_no_hours uuid;
  v_svc_a1 uuid;
  v_svc_a2 uuid;
  v_svc_a_inactive uuid;
  v_svc_b1 uuid;
  v_pet_a1 uuid;
  v_pet_a2 uuid;
  v_veh_a1 uuid;
  v_veh_a2 uuid;
  v_appt_1 uuid;
  v_appt_2 uuid;
  v_appt_3 uuid;
  v_q1 integer;
  v_q2 integer;
  v_q3 integer;
  v_before_cnt integer;
  v_after_cnt integer;
  v_raised boolean;
  v_monday_ts timestamptz := '2027-01-04 12:00:00+00'::timestamptz; -- 09:00 America/Sao_Paulo (segunda, dow=1)
  v_tuesday_ts timestamptz := '2027-01-05 12:00:00+00'::timestamptz; -- 09:00 America/Sao_Paulo (terça, dow=2)
  v_sunday_ts timestamptz := '2027-01-03 12:00:00+00'::timestamptz; -- 09:00 America/Sao_Paulo (domingo, dow=0)
  v_tap jsonb := '[]'::jsonb;
  v_item jsonb;
begin
  select id into v_seg_barber from public.segments where slug = 'barbershop' limit 1;
  select id into v_seg_workshop from public.segments where slug = 'workshop' limit 1;

  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values
    (v_owner_a, 'h15-owner-a@test.local', '{"full_name":"Owner A"}', 'authenticated', 'authenticated'),
    (v_owner_b, 'h15-owner-b@test.local', '{"full_name":"Owner B"}', 'authenticated', 'authenticated');

  insert into public.businesses (id, owner_id, segment_id, name, timezone)
  values
    (v_biz_a, v_owner_a, v_seg_barber, 'H15 Biz A', 'America/Sao_Paulo'),
    (v_biz_b, v_owner_b, v_seg_barber, 'H15 Biz B', 'America/Sao_Paulo'),
    (v_biz_no_hours, v_owner_a, v_seg_workshop, 'H15 Biz No Hours', 'America/Sao_Paulo');

  insert into public.business_hours (business_id, day_of_week, is_open, open_time, close_time, break_start, break_end)
  values
    (v_biz_a, 1, true, '08:00', '18:00', '12:00', '13:00'),
    (v_biz_a, 2, true, '08:00', '18:00', '12:00', '13:00'),
    (v_biz_a, 0, false, '08:00', '12:00', null, null);

  insert into public.business_unavailable_dates (business_id, unavailable_date, reason)
  values (v_biz_a, '2027-01-11', 'Feriado de teste');

  insert into public.customers (business_id, full_name) values (v_biz_a, 'Cliente A1') returning id into v_cust_a1;
  insert into public.customers (business_id, full_name) values (v_biz_a, 'Cliente A2') returning id into v_cust_a2;
  insert into public.customers (business_id, full_name) values (v_biz_b, 'Cliente B1') returning id into v_cust_b1;

  insert into public.professionals (business_id, name) values (v_biz_a, 'Prof A') returning id into v_prof_a;
  insert into public.professionals (business_id, name) values (v_biz_a, 'Prof Parcial') returning id into v_prof_a_partial;
  insert into public.professionals (business_id, name) values (v_biz_no_hours, 'Prof Sem Horario') returning id into v_prof_no_hours;

  insert into public.professional_availability (business_id, professional_id, day_of_week, is_available, start_time, end_time)
  values (v_biz_a, v_prof_a_partial, 1, true, '09:00', '17:00');

  insert into public.services (business_id, name, duration_minutes, price_cents, is_active)
  values (v_biz_a, 'Corte A1', 30, 5000, true) returning id into v_svc_a1;
  insert into public.services (business_id, name, duration_minutes, price_cents, is_active)
  values (v_biz_a, 'Barba A2', 20, 3500, true) returning id into v_svc_a2;
  insert into public.services (business_id, name, duration_minutes, price_cents, is_active)
  values (v_biz_a, 'Inativo A', 30, 2000, false) returning id into v_svc_a_inactive;
  insert into public.services (business_id, name, duration_minutes, price_cents, is_active)
  values (v_biz_b, 'Corte B1', 30, 4000, true) returning id into v_svc_b1;

  insert into public.customer_pets (business_id, customer_id, name, species)
  values (v_biz_a, v_cust_a1, 'Rex', 'Cão') returning id into v_pet_a1;
  insert into public.customer_pets (business_id, customer_id, name, species)
  values (v_biz_a, v_cust_a2, 'Mimi', 'Gato') returning id into v_pet_a2;

  insert into public.customer_vehicles (business_id, customer_id, brand, model, plate)
  values (v_biz_a, v_cust_a1, 'VW', 'Gol', 'AAA1A11') returning id into v_veh_a1;
  insert into public.customer_vehicles (business_id, customer_id, brand, model, plate)
  values (v_biz_a, v_cust_a2, 'Fiat', 'Uno', 'BBB2B22') returning id into v_veh_a2;

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- H1.5
  v_appt_1 := public.create_appointment_atomic(
    v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1], v_monday_ts, null, v_pet_a1, v_veh_a1, 'Um servico', 'h15-key-0001'
  );
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_appt_1 is not null,
    'msg', 'H1.5-1: agendamento com 1 serviço válido criado'
  ));

  v_appt_2 := public.create_appointment_atomic(
    v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1, v_svc_a2], v_monday_ts + interval '2 hours', null, null, null, 'Dois servicos', 'h15-key-0002'
  );
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', (select count(*) from public.appointment_items where appointment_id = v_appt_2) = 2,
    'msg', 'H1.5-2a: agendamento com 2 serviços grava 2 itens'
  ));
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', (select total_cents from public.appointments where id = v_appt_2) = 8500,
    'msg', 'H1.5-2b: total_cents calculado no servidor (8500)'
  ));

  select count(*) into v_before_cnt from public.appointments where business_id = v_biz_a;

  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[gen_random_uuid()], v_tuesday_ts);
  exception when invalid_parameter_value then v_raised := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_raised,
    'msg', 'H1.5-3: serviço inexistente rejeitado'
  ));

  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a_inactive], v_tuesday_ts);
  exception when invalid_parameter_value then v_raised := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_raised,
    'msg', 'H1.5-4: serviço inativo rejeitado'
  ));

  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_b1], v_tuesday_ts);
  exception when invalid_parameter_value then v_raised := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_raised,
    'msg', 'H1.5-5: serviço de outro estabelecimento rejeitado'
  ));

  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1, v_svc_a1], v_tuesday_ts);
  exception when invalid_parameter_value then v_raised := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_raised,
    'msg', 'H1.5-6: lista duplicada de serviços rejeitada'
  ));

  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1, v_svc_a_inactive], v_tuesday_ts);
  exception when invalid_parameter_value then v_raised := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_raised,
    'msg', 'H1.5-7: lista parcialmente inválida rejeitada'
  ));

  select count(*) into v_after_cnt from public.appointments where business_id = v_biz_a;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_before_cnt = v_after_cnt,
    'msg', 'H1.5-8: zero agendamentos parciais gravados após erros'
  ));

  -- H1.6
  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1], v_tuesday_ts, null, v_pet_a2, null);
  exception when invalid_parameter_value then v_raised := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_raised,
    'msg', 'H1.6-1: pet de outro cliente rejeitado na RPC'
  ));

  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1], v_tuesday_ts, null, null, v_veh_a2);
  exception when invalid_parameter_value then v_raised := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_raised,
    'msg', 'H1.6-2: veículo de outro cliente rejeitado na RPC'
  ));

  v_raised := false;
  begin
    perform public.create_work_order_atomic(v_biz_a, v_cust_a1, v_veh_a2, v_prof_a, 'Troca de óleo');
  exception when invalid_parameter_value then v_raised := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_raised,
    'msg', 'H1.6-3: OS com veículo de outro cliente rejeitada na RPC'
  ));

  reset role;
  v_raised := false;
  begin
    insert into public.work_orders (business_id, order_number, customer_id, vehicle_id, reported_issue)
    values (v_biz_a, 999, v_cust_a1, v_veh_a2, 'Teste FK composta');
  exception when foreign_key_violation then v_raised := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_raised,
    'msg', 'H1.6-4: FK composta de work_orders bloqueia veículo de outro cliente'
  ));

  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);

  -- H1.7
  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_no_hours, v_cust_a1, v_prof_no_hours, array[v_svc_a1], v_monday_ts);
  exception when invalid_parameter_value or check_violation then v_raised := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_raised,
    'msg', 'H1.7-1: empresa sem business_hours não aceita agendamento'
  ));

  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1], v_sunday_ts);
  exception when check_violation then v_raised := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_raised,
    'msg', 'H1.7-2: dia fechado (domingo) bloqueado'
  ));

  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1], '2027-01-06 12:00:00+00'::timestamptz);
  exception when check_violation then v_raised := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_raised,
    'msg', 'H1.7-3: dia sem horário configurado bloqueado (fail-closed)'
  ));

  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1], '2027-01-04 14:45:00+00'::timestamptz);
  exception when check_violation then v_raised := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_raised,
    'msg', 'H1.7-4: horário invadindo pausa bloqueado'
  ));

  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1], '2027-01-11 12:00:00+00'::timestamptz);
  exception when check_violation then v_raised := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_raised,
    'msg', 'H1.7-5: feriado/data indisponível bloqueado'
  ));

  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a_partial, array[v_svc_a1], v_tuesday_ts);
  exception when check_violation then v_raised := true;
  end;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_raised,
    'msg', 'H1.7-6: profissional com agenda parcial omitindo dia bloqueado'
  ));

  -- H1.8
  v_appt_3 := public.create_appointment_atomic(
    v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1], v_tuesday_ts, null, null, null, 'Terca', 'h18-key-0003'
  );
  select queue_number into v_q1 from public.appointments where id = v_appt_1;
  select queue_number into v_q2 from public.appointments where id = v_appt_2;
  select queue_number into v_q3 from public.appointments where id = v_appt_3;

  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_q1 = 1 and v_q2 = 2 and v_q3 = 1,
    'msg', format('H1.8-1: numeração inicial (1,2 na seg; 1 na ter) (obtido=%s,%s,%s)', v_q1, v_q2, v_q3)
  ));

  perform public.reschedule_appointment_atomic(
    v_biz_a, v_appt_3, v_prof_a, v_monday_ts + interval '4 hours', 30, 'Movido para segunda'
  );
  select queue_number into v_q3 from public.appointments where id = v_appt_3;
  v_tap := v_tap || jsonb_build_array(jsonb_build_object(
    'ok', v_q3 = 3,
    'msg', format('H1.8-2: reagendamento para segunda aloca próximo número 3 (obtido=%s)', v_q3)
  ));

  perform public.change_appointment_status(v_biz_a, v_appt_1, 'canceled', 'Teste de cancelamento');

  reset role;

  for v_item in select value from jsonb_array_elements(v_tap) loop
    return next ok((v_item ->> 'ok')::boolean, v_item ->> 'msg');
  end loop;
end;
$$;

select * from pg_temp.run_stage_h1_5_to_h1_8_tests();

select * from finish();

rollback;
