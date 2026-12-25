-- ============================================================================
-- BREVIO — SUÍTE DE TESTES SQL: ETAPA H1.5 a H1.8
-- Validação de integridade de agendamentos, vínculos compostos, disponibilidade
-- fail-closed e numeração atômica de fila diária.
--
-- Execução segura e reversível: TUDO executa dentro de BEGIN ... ROLLBACK.
-- NÃO executado automaticamente neste ambiente (sem conexão PostgreSQL/Supabase).
-- ============================================================================

begin;

do $$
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
begin
  select id into v_seg_barber from public.segments where slug = 'barbershop' limit 1;
  select id into v_seg_workshop from public.segments where slug = 'workshop' limit 1;

  -- Usuários e estabelecimentos isolados
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values
    (v_owner_a, 'h15-owner-a@test.local', '{"full_name":"Owner A"}', 'authenticated', 'authenticated'),
    (v_owner_b, 'h15-owner-b@test.local', '{"full_name":"Owner B"}', 'authenticated', 'authenticated');

  insert into public.businesses (id, owner_id, segment_id, name, timezone)
  values
    (v_biz_a, v_owner_a, v_seg_barber, 'H15 Biz A', 'America/Sao_Paulo'),
    (v_biz_b, v_owner_b, v_seg_barber, 'H15 Biz B', 'America/Sao_Paulo'),
    (v_biz_no_hours, v_owner_a, v_seg_workshop, 'H15 Biz No Hours', 'America/Sao_Paulo');

  -- Horário de funcionamento configurado APENAS para segunda (dow=1) e terça (dow=2) em Biz A
  insert into public.business_hours (business_id, day_of_week, is_open, open_time, close_time, break_start, break_end)
  values
    (v_biz_a, 1, true, '08:00', '18:00', '12:00', '13:00'),
    (v_biz_a, 2, true, '08:00', '18:00', '12:00', '13:00'),
    (v_biz_a, 0, false, '08:00', '12:00', null, null);

  -- Data indisponível (feriado)
  insert into public.business_unavailable_dates (business_id, unavailable_date, reason)
  values (v_biz_a, '2027-01-11', 'Feriado de teste');

  insert into public.customers (business_id, full_name) values (v_biz_a, 'Cliente A1') returning id into v_cust_a1;
  insert into public.customers (business_id, full_name) values (v_biz_a, 'Cliente A2') returning id into v_cust_a2;
  insert into public.customers (business_id, full_name) values (v_biz_b, 'Cliente B1') returning id into v_cust_b1;

  insert into public.professionals (business_id, name) values (v_biz_a, 'Prof A') returning id into v_prof_a;
  insert into public.professionals (business_id, name) values (v_biz_a, 'Prof Parcial') returning id into v_prof_a_partial;
  insert into public.professionals (business_id, name) values (v_biz_no_hours, 'Prof Sem Horario') returning id into v_prof_no_hours;

  -- Profissional parcial possui disponibilidade SOMENTE na segunda (dow=1)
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

  -- Simula sessão autenticada como Owner A
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- --------------------------------------------------------------------------
  -- H1.5: 1 serviço válido e múltiplos serviços válidos
  -- --------------------------------------------------------------------------
  v_appt_1 := public.create_appointment_atomic(
    v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1], v_monday_ts, null, v_pet_a1, v_veh_a1, 'Um servico', 'h15-key-0001'
  );
  if v_appt_1 is null then
    raise exception 'FALHA H1.5: agendamento com 1 serviço válido deveria ter sido criado.';
  end if;

  v_appt_2 := public.create_appointment_atomic(
    v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1, v_svc_a2], v_monday_ts + interval '2 hours', null, null, null, 'Dois servicos', 'h15-key-0002'
  );
  if (select count(*) from public.appointment_items where appointment_id = v_appt_2) <> 2 then
    raise exception 'FALHA H1.5: esperado 2 itens em agendamento com 2 serviços válidos.';
  end if;
  if (select total_cents from public.appointments where id = v_appt_2) <> 8500 then
    raise exception 'FALHA H1.5: total_cents deveria ser calculado no servidor (8500).';
  end if;

  -- H1.5: serviço inexistente, inativo, cross-tenant, duplicado e parcialmente inválido
  select count(*) into v_before_cnt from public.appointments where business_id = v_biz_a;

  -- Inexistente
  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[gen_random_uuid()], v_tuesday_ts);
  exception when invalid_parameter_value then v_raised := true;
  end;
  if not v_raised then raise exception 'FALHA H1.5: serviço inexistente deveria ser rejeitado.'; end if;

  -- Inativo
  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a_inactive], v_tuesday_ts);
  exception when invalid_parameter_value then v_raised := true;
  end;
  if not v_raised then raise exception 'FALHA H1.5: serviço inativo deveria ser rejeitado.'; end if;

  -- Outro estabelecimento
  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_b1], v_tuesday_ts);
  exception when invalid_parameter_value then v_raised := true;
  end;
  if not v_raised then raise exception 'FALHA H1.5: serviço de outro estabelecimento deveria ser rejeitado.'; end if;

  -- Duplicado
  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1, v_svc_a1], v_tuesday_ts);
  exception when invalid_parameter_value then v_raised := true;
  end;
  if not v_raised then raise exception 'FALHA H1.5: lista duplicada deveria ser rejeitada.'; end if;

  -- Parcialmente inválido
  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1, v_svc_a_inactive], v_tuesday_ts);
  exception when invalid_parameter_value then v_raised := true;
  end;
  if not v_raised then raise exception 'FALHA H1.5: lista parcialmente inválida deveria ser rejeitada.'; end if;

  -- Confirmação de rollback / zero agendamentos parciais
  select count(*) into v_after_cnt from public.appointments where business_id = v_biz_a;
  if v_before_cnt <> v_after_cnt then
    raise exception 'FALHA H1.5: agendamentos parciais foram gravados.';
  end if;

  -- --------------------------------------------------------------------------
  -- H1.6: Integridade cliente <-> pet / veículo
  -- --------------------------------------------------------------------------
  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1], v_tuesday_ts, null, v_pet_a2, null);
  exception when invalid_parameter_value then v_raised := true;
  end;
  if not v_raised then raise exception 'FALHA H1.6: pet de outro cliente deveria ser rejeitado na RPC.'; end if;

  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1], v_tuesday_ts, null, null, v_veh_a2);
  exception when invalid_parameter_value then v_raised := true;
  end;
  if not v_raised then raise exception 'FALHA H1.6: veículo de outro cliente deveria ser rejeitado na RPC.'; end if;

  v_raised := false;
  begin
    perform public.create_work_order_atomic(v_biz_a, v_cust_a1, v_veh_a2, v_prof_a, 'Troca de óleo');
  exception when invalid_parameter_value then v_raised := true;
  end;
  if not v_raised then raise exception 'FALHA H1.6: OS com veículo de outro cliente deveria ser rejeitada.'; end if;

  -- Teste direto de constraint composta (bypassa RPC como postgres)
  reset role;
  v_raised := false;
  begin
    insert into public.work_orders (business_id, order_number, customer_id, vehicle_id, reported_issue)
    values (v_biz_a, 999, v_cust_a1, v_veh_a2, 'Teste FK composta');
  exception when foreign_key_violation then v_raised := true;
  end;
  if not v_raised then raise exception 'FALHA H1.6: FK composta de work_orders deveria bloquear veículo de outro cliente.'; end if;

  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);

  -- --------------------------------------------------------------------------
  -- H1.7: Disponibilidade fail-closed
  -- --------------------------------------------------------------------------
  -- Estabelecimento SEM nenhum business_hours configurado
  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_no_hours, v_cust_a1, v_prof_no_hours, array[v_svc_a1], v_monday_ts);
  exception when invalid_parameter_value or check_violation then v_raised := true;
  end;
  if not v_raised then raise exception 'FALHA H1.7: empresa sem business_hours não pode aceitar agendamento.'; end if;

  -- Dia fechado (domingo)
  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1], v_sunday_ts);
  exception when check_violation then v_raised := true;
  end;
  if not v_raised then raise exception 'FALHA H1.7: dia fechado deveria ser bloqueado.'; end if;

  -- Dia sem linha em business_hours (quarta-feira, dow=3)
  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1], '2027-01-06 12:00:00+00'::timestamptz);
  exception when check_violation then v_raised := true;
  end;
  if not v_raised then raise exception 'FALHA H1.7: dia sem horário configurado deveria ser bloqueado (fail-closed).'; end if;

  -- Conflito com pausa (12:00–13:00 local = 15:00–16:00 UTC)
  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1], '2027-01-04 14:45:00+00'::timestamptz);
  exception when check_violation then v_raised := true;
  end;
  if not v_raised then raise exception 'FALHA H1.7: horário invadindo pausa deveria ser bloqueado.'; end if;

  -- Data indisponível (feriado)
  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1], '2027-01-11 12:00:00+00'::timestamptz);
  exception when check_violation then v_raised := true;
  end;
  if not v_raised then raise exception 'FALHA H1.7: feriado/data indisponível deveria ser bloqueado.'; end if;

  -- Profissional com agenda parcial (só segunda) tentando agendar terça
  v_raised := false;
  begin
    perform public.create_appointment_atomic(v_biz_a, v_cust_a1, v_prof_a_partial, array[v_svc_a1], v_tuesday_ts);
  exception when check_violation then v_raised := true;
  end;
  if not v_raised then raise exception 'FALHA H1.7: profissional com agenda parcial omitindo o dia deveria ser bloqueado.'; end if;

  -- --------------------------------------------------------------------------
  -- H1.8: Numeração atômica de fila diária + reagendamento para outro dia
  -- --------------------------------------------------------------------------
  v_appt_3 := public.create_appointment_atomic(
    v_biz_a, v_cust_a1, v_prof_a, array[v_svc_a1], v_tuesday_ts, null, null, null, 'Terca', 'h18-key-0003'
  );
  select queue_number into v_q1 from public.appointments where id = v_appt_1;
  select queue_number into v_q2 from public.appointments where id = v_appt_2;
  select queue_number into v_q3 from public.appointments where id = v_appt_3;

  if v_q1 <> 1 or v_q2 <> 2 or v_q3 <> 1 then
    raise exception 'FALHA H1.8: numeração esperada (1, 2 na segunda; 1 na terça), obtida: %, %, %', v_q1, v_q2, v_q3;
  end if;

  -- Reagendar v_appt_3 da terça para segunda deve alocar queue_number = 3 sem colisão
  perform public.reschedule_appointment_atomic(
    v_biz_a, v_appt_3, v_prof_a, v_monday_ts + interval '4 hours', 30, 'Movido para segunda'
  );
  select queue_number into v_q3 from public.appointments where id = v_appt_3;
  if v_q3 <> 3 then
    raise exception 'FALHA H1.8: reagendamento para outro dia deveria alocar próximo número (3), obtido: %', v_q3;
  end if;

  -- Cancelamento libera horário
  perform public.change_appointment_status(v_biz_a, v_appt_1, 'canceled', 'Teste de cancelamento');

  -- Nota: para validar concorrência real com duas sessões simultâneas, execute duas
  -- chamadas paralelas de create_appointment_atomic em conexões distintas fora de ROLLBACK
  -- e confirme que o índice uq_appointments_business_queue_date_number impede duplicatas.

  raise notice 'OK — Suíte H1.5 a H1.8 concluída com sucesso (todas as alterações serão revertidas).';
end $$;

rollback;
