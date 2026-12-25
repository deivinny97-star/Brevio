-- ============================================================================
-- BREVIO — ETAPA H1.5 a H1.8: INTEGRIDADE COMPLETA DE AGENDA, VÍNCULOS E FILA
-- Migration aditiva, não destrutiva e idempotente.
-- NÃO modifica migrations históricas (20260101–20260108).
--
-- Corrige:
--   H1.5: Validação completa dos serviços em create_appointment_atomic()
--         (rejeita nulos, duplicados, inexistentes, inativos ou cross-tenant;
--         impede criação parcial; valida duration_override e pet/veículo).
--   H1.6: Integridade relacional composta (id, business_id, customer_id) entre
--         customer_pets, customer_vehicles, appointments e work_orders.
--   H1.7: assert_appointment_availability() fail-closed quando business_hours
--         não está configurado para o dia da semana ou quando agenda parcial
--         do profissional omite o dia solicitado.
--   H1.8: Geração concorrencialmente segura de queue_number por estabelecimento
--         e data local (fuso do negócio) via contador atômico + índice único.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- H1.6 — INTEGRIDADE COMPOSTA (business_id + customer_id) EM PETS E VEÍCULOS
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1
    from public.appointments a
    join public.customer_pets p on p.id = a.pet_id
    where a.pet_id is not null
      and (p.business_id <> a.business_id or p.customer_id <> a.customer_id)
  ) then
    raise exception 'Inconsistência legada detectada: existem agendamentos vinculados a pets de outro cliente ou estabelecimento. Corrija os registros antes de aplicar a migration.'
      using errcode = '23514';
  end if;

  if exists (
    select 1
    from public.appointments a
    join public.customer_vehicles v on v.id = a.vehicle_id
    where a.vehicle_id is not null
      and (v.business_id <> a.business_id or v.customer_id <> a.customer_id)
  ) then
    raise exception 'Inconsistência legada detectada: existem agendamentos vinculados a veículos de outro cliente ou estabelecimento. Corrija os registros antes de aplicar a migration.'
      using errcode = '23514';
  end if;

  if exists (
    select 1
    from public.work_orders w
    join public.customer_vehicles v on v.id = w.vehicle_id
    where v.business_id <> w.business_id or v.customer_id <> w.customer_id
  ) then
    raise exception 'Inconsistência legada detectada: existem ordens de serviço vinculadas a veículos de outro cliente ou estabelecimento. Corrija os registros antes de aplicar a migration.'
      using errcode = '23514';
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'uq_customer_pets_id_business_customer'
      and conrelid = 'public.customer_pets'::regclass
  ) then
    alter table public.customer_pets
      add constraint uq_customer_pets_id_business_customer
      unique (id, business_id, customer_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'uq_customer_vehicles_id_business_customer'
      and conrelid = 'public.customer_vehicles'::regclass
  ) then
    alter table public.customer_vehicles
      add constraint uq_customer_vehicles_id_business_customer
      unique (id, business_id, customer_id);
  end if;
end $$;

-- Substitui FKs de (id, business_id) por (id, business_id, customer_id) em
-- appointments e work_orders, preservando exatamente a semântica ON DELETE.
alter table public.appointments
  drop constraint if exists fk_appointments_pet_same_business;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_appointments_pet_same_customer'
      and conrelid = 'public.appointments'::regclass
  ) then
    alter table public.appointments
      add constraint fk_appointments_pet_same_customer
      foreign key (pet_id, business_id, customer_id)
      references public.customer_pets(id, business_id, customer_id)
      on delete set null (pet_id);
  end if;
end $$;

alter table public.appointments
  drop constraint if exists fk_appointments_vehicle_same_business;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_appointments_vehicle_same_customer'
      and conrelid = 'public.appointments'::regclass
  ) then
    alter table public.appointments
      add constraint fk_appointments_vehicle_same_customer
      foreign key (vehicle_id, business_id, customer_id)
      references public.customer_vehicles(id, business_id, customer_id)
      on delete set null (vehicle_id);
  end if;
end $$;

alter table public.work_orders
  drop constraint if exists fk_work_orders_vehicle_same_business;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_work_orders_vehicle_same_customer'
      and conrelid = 'public.work_orders'::regclass
  ) then
    alter table public.work_orders
      add constraint fk_work_orders_vehicle_same_customer
      foreign key (vehicle_id, business_id, customer_id)
      references public.customer_vehicles(id, business_id, customer_id)
      on delete restrict;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- H1.8 — CONTADOR ATÔMICO DE FILA DIÁRIA POR ESTABELECIMENTO
-- ----------------------------------------------------------------------------
create table if not exists public.appointment_queue_counters (
  business_id uuid not null references public.businesses(id) on delete cascade,
  queue_date date not null,
  last_number integer not null default 0 check (last_number >= 0),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (business_id, queue_date)
);

alter table public.appointment_queue_counters enable row level security;

drop policy if exists "appointment_queue_counters_select_member" on public.appointment_queue_counters;
create policy "appointment_queue_counters_select_member"
  on public.appointment_queue_counters
  for select
  using (public.is_business_member(business_id));

-- Escrita em appointment_queue_counters ocorre exclusivamente via função interna SECURITY DEFINER.
alter table public.appointments
  add column if not exists queue_date date;

-- Preenche queue_date em registros legados usando o fuso horário do estabelecimento.
update public.appointments a
set queue_date = (a.starts_at at time zone coalesce(nullif(trim(b.timezone), ''), 'America/Sao_Paulo'))::date
from public.businesses b
where b.id = a.business_id
  and a.queue_date is null;

-- Verifica duplicidades legadas antes de criar o índice único.
do $$
begin
  if exists (
    select 1
    from public.appointments
    where queue_number is not null
      and queue_date is not null
    group by business_id, queue_date, queue_number
    having count(*) > 1
  ) then
    raise exception 'Inconsistência legada detectada: existem queue_number duplicados para a mesma data e estabelecimento. Regularize os números antes de criar o índice único.'
      using errcode = '23505';
  end if;
end $$;

-- Sincroniza contadores com o maior número já emitido por (business_id, queue_date).
insert into public.appointment_queue_counters (business_id, queue_date, last_number, updated_at)
select
  a.business_id,
  a.queue_date,
  max(a.queue_number),
  timezone('utc', now())
from public.appointments a
where a.queue_number is not null
  and a.queue_date is not null
group by a.business_id, a.queue_date
on conflict (business_id, queue_date) do update
set last_number = greatest(public.appointment_queue_counters.last_number, excluded.last_number),
    updated_at = timezone('utc', now());

create unique index if not exists uq_appointments_business_queue_date_number
  on public.appointments (business_id, queue_date, queue_number)
  where queue_number is not null and queue_date is not null;

-- Função interna de alocação atômica (sem GRANT para clientes).
create or replace function public.allocate_appointment_queue_number(
  p_business_id uuid,
  p_queue_date date
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next_number integer;
begin
  if p_business_id is null or p_queue_date is null then
    raise exception 'Estabelecimento e data são obrigatórios para gerar número de fila.'
      using errcode = '22023';
  end if;

  insert into public.appointment_queue_counters (business_id, queue_date, last_number, updated_at)
  values (p_business_id, p_queue_date, 1, timezone('utc', now()))
  on conflict (business_id, queue_date) do update
    set last_number = public.appointment_queue_counters.last_number + 1,
        updated_at = timezone('utc', now())
  returning last_number into v_next_number;

  return v_next_number;
end;
$$;

revoke all on function public.allocate_appointment_queue_number(uuid, date) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- H1.7 — DISPONIBILIDADE FAIL-CLOSED (EXIGE HORÁRIO DE FUNCIONAMENTO)
-- ----------------------------------------------------------------------------
create or replace function public.assert_appointment_availability(
  p_business_id uuid,
  p_professional_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tz text;
  v_local_start timestamp;
  v_local_end timestamp;
  v_dow smallint;
  v_bh public.business_hours%rowtype;
  v_pa public.professional_availability%rowtype;
  v_has_prof_schedule boolean;
begin
  if p_business_id is null or p_professional_id is null then
    raise exception 'Estabelecimento e profissional são obrigatórios.' using errcode = '22023';
  end if;

  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception 'Intervalo de agendamento inválido.' using errcode = '22023';
  end if;

  select coalesce(nullif(trim(b.timezone), ''), 'America/Sao_Paulo')
  into v_tz
  from public.businesses b
  where b.id = p_business_id;

  if not found then
    raise exception 'Estabelecimento não encontrado.' using errcode = 'P0002';
  end if;

  v_local_start := p_starts_at at time zone v_tz;
  v_local_end := p_ends_at at time zone v_tz;

  if v_local_start::date <> v_local_end::date then
    raise exception 'O agendamento deve começar e terminar no mesmo dia.' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.business_unavailable_dates d
    where d.business_id = p_business_id
      and d.unavailable_date = v_local_start::date
  ) then
    raise exception 'O estabelecimento está marcado como indisponível nesta data.' using errcode = '23514';
  end if;

  v_dow := extract(dow from v_local_start)::smallint;

  select * into v_bh
  from public.business_hours bh
  where bh.business_id = p_business_id and bh.day_of_week = v_dow;

  -- Fail-closed: sem horário configurado para o dia da semana, bloqueia agendamento.
  if not found then
    raise exception 'Horário de funcionamento não configurado para este dia da semana.' using errcode = '23514';
  end if;

  if not v_bh.is_open then
    raise exception 'O estabelecimento não funciona neste dia da semana.' using errcode = '23514';
  end if;

  if v_local_start::time < v_bh.open_time or v_local_end::time > v_bh.close_time then
    raise exception 'Horário fora do expediente configurado (% às %).', v_bh.open_time, v_bh.close_time using errcode = '23514';
  end if;

  if v_bh.break_start is not null and v_bh.break_end is not null then
    if v_local_start::time < v_bh.break_end and v_local_end::time > v_bh.break_start then
      raise exception 'Horário conflita com o intervalo de pausa (% às %).', v_bh.break_start, v_bh.break_end using errcode = '23514';
    end if;
  end if;

  select * into v_pa
  from public.professional_availability pa
  where pa.business_id = p_business_id
    and pa.professional_id = p_professional_id
    and pa.day_of_week = v_dow;

  if found then
    if not v_pa.is_available then
      raise exception 'O profissional selecionado não atende neste dia.' using errcode = '23514';
    end if;
    if v_local_start::time < v_pa.start_time or v_local_end::time > v_pa.end_time then
      raise exception 'Horário fora da disponibilidade do profissional (% às %).', v_pa.start_time, v_pa.end_time using errcode = '23514';
    end if;
    if v_pa.break_start is not null and v_pa.break_end is not null then
      if v_local_start::time < v_pa.break_end and v_local_end::time > v_pa.break_start then
        raise exception 'Horário conflita com a pausa do profissional.' using errcode = '23514';
      end if;
    end if;
  else
    -- Se o profissional possui agenda individual cadastrada em outros dias,
    -- a ausência do dia solicitado é interpretada como folga (fail-closed).
    -- Se o profissional ainda não possui nenhum registro de agenda individual,
    -- herda o expediente validado de business_hours.
    select exists (
      select 1 from public.professional_availability pa2
      where pa2.business_id = p_business_id
        and pa2.professional_id = p_professional_id
    ) into v_has_prof_schedule;

    if v_has_prof_schedule then
      raise exception 'O profissional selecionado não possui disponibilidade configurada para este dia da semana.' using errcode = '23514';
    end if;
  end if;
end;
$$;

revoke all on function public.assert_appointment_availability(uuid, uuid, timestamptz, timestamptz) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- H1.5 + H1.6 + H1.7 + H1.8 — create_appointment_atomic() ENDURECIDA
-- ----------------------------------------------------------------------------
create or replace function public.create_appointment_atomic(
  p_business_id uuid,
  p_customer_id uuid,
  p_professional_id uuid,
  p_service_ids uuid[],
  p_starts_at timestamptz,
  p_duration_override integer default null,
  p_pet_id uuid default null,
  p_vehicle_id uuid default null,
  p_notes text default null,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_duration integer := 0;
  v_total integer := 0;
  v_ends_at timestamptz;
  v_appt_id uuid;
  v_queue_date date;
  v_queue_num integer;
  v_svc record;
  v_requested_count integer := 0;
  v_distinct_count integer := 0;
  v_svc_count integer := 0;
  v_inserted_items integer := 0;
  v_tz text;
begin
  if v_user_id is null then
    raise exception 'Usuário não autenticado.' using errcode = '42501';
  end if;
  if not public.is_business_member(p_business_id) then
    raise exception 'Acesso negado a este estabelecimento.' using errcode = '42501';
  end if;

  if p_idempotency_key is not null and trim(p_idempotency_key) <> '' then
    select a.id into v_appt_id
    from public.appointments a
    where a.business_id = p_business_id and a.idempotency_key = trim(p_idempotency_key)
    limit 1;
    if v_appt_id is not null then
      return v_appt_id;
    end if;
  end if;

  if p_starts_at is null then
    raise exception 'Informe data e horário válidos para o agendamento.' using errcode = '22023';
  end if;

  v_requested_count := coalesce(cardinality(p_service_ids), 0);
  if v_requested_count = 0 then
    raise exception 'Selecione pelo menos um serviço.' using errcode = '22023';
  end if;

  if array_position(p_service_ids, null) is not null then
    raise exception 'A lista de serviços contém identificador nulo inválido.' using errcode = '22023';
  end if;

  select count(distinct sid)::integer into v_distinct_count
  from unnest(p_service_ids) as sid;

  if v_distinct_count <> v_requested_count then
    raise exception 'A lista de serviços contém identificadores duplicados.' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.customers c
    where c.id = p_customer_id and c.business_id = p_business_id and c.is_active = true
  ) then
    raise exception 'Cliente inválido ou arquivado neste estabelecimento.' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.professionals pr
    where pr.id = p_professional_id and pr.business_id = p_business_id and pr.is_active = true
  ) then
    raise exception 'Profissional inválido ou inativo neste estabelecimento.' using errcode = '22023';
  end if;

  -- H1.6: validação explícita de propriedade (pet e veículo pertencem ao cliente e estabelecimento).
  if p_pet_id is not null and not exists (
    select 1 from public.customer_pets cp
    where cp.id = p_pet_id
      and cp.business_id = p_business_id
      and cp.customer_id = p_customer_id
      and cp.is_active = true
  ) then
    raise exception 'Pet inválido, inativo ou não pertence ao cliente selecionado.' using errcode = '22023';
  end if;

  if p_vehicle_id is not null and not exists (
    select 1 from public.customer_vehicles cv
    where cv.id = p_vehicle_id
      and cv.business_id = p_business_id
      and cv.customer_id = p_customer_id
      and cv.is_active = true
  ) then
    raise exception 'Veículo inválido, inativo ou não pertence ao cliente selecionado.' using errcode = '22023';
  end if;

  -- H1.5: valida TODOS os serviços recebidos contra o catálogo ativo do estabelecimento.
  for v_svc in
    select s.id, s.name, coalesce(s.duration_minutes, 30) as dur, s.price_cents
    from public.services s
    where s.business_id = p_business_id
      and s.is_active = true
      and s.id = any(p_service_ids)
  loop
    v_svc_count := v_svc_count + 1;
    v_duration := v_duration + v_svc.dur;
    v_total := v_total + v_svc.price_cents;
  end loop;

  if v_svc_count <> v_requested_count then
    raise exception 'Um ou mais serviços informados são inválidos, inativos ou pertencem a outro estabelecimento.'
      using errcode = '22023';
  end if;

  if p_duration_override is not null then
    if p_duration_override < 5 or p_duration_override > 10080 then
      raise exception 'Duração informada fora do intervalo permitido (5 a 10080 minutos).' using errcode = '22023';
    end if;
    v_duration := p_duration_override;
  end if;

  if v_duration < 5 or v_duration > 10080 then
    raise exception 'Duração total dos serviços fora do intervalo permitido (5 a 10080 minutos).' using errcode = '22023';
  end if;

  v_ends_at := p_starts_at + make_interval(mins => v_duration);

  -- H1.7: disponibilidade fail-closed.
  perform public.assert_appointment_availability(p_business_id, p_professional_id, p_starts_at, v_ends_at);

  -- H1.8: geração atômica e concorrencialmente segura do número de fila diária.
  select coalesce(nullif(trim(b.timezone), ''), 'America/Sao_Paulo')
  into v_tz
  from public.businesses b
  where b.id = p_business_id;

  v_queue_date := (p_starts_at at time zone v_tz)::date;
  v_queue_num := public.allocate_appointment_queue_number(p_business_id, v_queue_date);

  insert into public.appointments (
    business_id, customer_id, professional_id, pet_id, vehicle_id,
    status, starts_at, ends_at, duration_minutes, total_cents,
    queue_date, queue_number, notes, idempotency_key, created_by
  ) values (
    p_business_id, p_customer_id, p_professional_id, p_pet_id, p_vehicle_id,
    'scheduled', p_starts_at, v_ends_at, v_duration, v_total,
    v_queue_date, v_queue_num, nullif(trim(coalesce(p_notes, '')), ''),
    nullif(trim(coalesce(p_idempotency_key, '')), ''), v_user_id
  )
  returning id into v_appt_id;

  insert into public.appointment_items (
    business_id, appointment_id, service_id, service_name, duration_minutes, price_cents
  )
  select p_business_id, v_appt_id, s.id, s.name, coalesce(s.duration_minutes, 30), s.price_cents
  from public.services s
  where s.business_id = p_business_id
    and s.is_active = true
    and s.id = any(p_service_ids);

  get diagnostics v_inserted_items = row_count;
  if v_inserted_items <> v_requested_count then
    raise exception 'Falha de consistência ao gravar os serviços do agendamento.' using errcode = '23514';
  end if;

  insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
  values (
    p_business_id,
    v_user_id,
    'appointment_created',
    'appointments',
    v_appt_id,
    jsonb_build_object(
      'duration_minutes', v_duration,
      'total_cents', v_total,
      'service_count', v_svc_count,
      'queue_date', v_queue_date,
      'queue_number', v_queue_num
    )
  );

  return v_appt_id;
exception
  when exclusion_violation then
    raise exception 'Já existe um agendamento conflitante para este profissional nesse horário.' using errcode = '23P01';
end;
$$;

revoke all on function public.create_appointment_atomic(uuid, uuid, uuid, uuid[], timestamptz, integer, uuid, uuid, text, text) from public, anon;
grant execute on function public.create_appointment_atomic(uuid, uuid, uuid, uuid[], timestamptz, integer, uuid, uuid, text, text) to authenticated;

-- ----------------------------------------------------------------------------
-- H1.7 + H1.8 — reschedule_appointment_atomic() ENDURECIDA
-- Valida profissional ativo/mesmo estabelecimento e atualiza fila diária
-- caso o agendamento seja reagendado para outra data.
-- ----------------------------------------------------------------------------
create or replace function public.reschedule_appointment_atomic(
  p_business_id uuid,
  p_appointment_id uuid,
  p_professional_id uuid,
  p_starts_at timestamptz,
  p_duration_minutes integer default null,
  p_notes text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_appt public.appointments%rowtype;
  v_duration integer;
  v_ends_at timestamptz;
  v_tz text;
  v_new_queue_date date;
  v_new_queue_num integer;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.' using errcode = '42501'; end if;
  if not public.is_business_member(p_business_id) then raise exception 'Acesso negado.' using errcode = '42501'; end if;
  if p_starts_at is null then raise exception 'Informe data e horário válidos.' using errcode = '22023'; end if;

  select * into v_appt from public.appointments a
  where a.id = p_appointment_id and a.business_id = p_business_id for update;
  if v_appt.id is null then raise exception 'Agendamento não encontrado.' using errcode = 'P0002'; end if;
  if v_appt.status in ('completed', 'canceled', 'no_show') then
    raise exception 'Não é possível reagendar um atendimento já encerrado.' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.professionals pr
    where pr.id = p_professional_id and pr.business_id = p_business_id and pr.is_active = true
  ) then
    raise exception 'Profissional inválido ou inativo neste estabelecimento.' using errcode = '22023';
  end if;

  if p_duration_minutes is not null and (p_duration_minutes < 5 or p_duration_minutes > 10080) then
    raise exception 'Duração inválida (5 a 10080 minutos).' using errcode = '22023';
  end if;

  v_duration := coalesce(p_duration_minutes, v_appt.duration_minutes);
  if v_duration < 5 or v_duration > 10080 then
    raise exception 'Duração inválida.' using errcode = '22023';
  end if;
  v_ends_at := p_starts_at + make_interval(mins => v_duration);

  perform public.assert_appointment_availability(p_business_id, p_professional_id, p_starts_at, v_ends_at);

  select coalesce(nullif(trim(b.timezone), ''), 'America/Sao_Paulo')
  into v_tz
  from public.businesses b
  where b.id = p_business_id;

  v_new_queue_date := (p_starts_at at time zone v_tz)::date;
  if v_new_queue_date is distinct from v_appt.queue_date then
    v_new_queue_num := public.allocate_appointment_queue_number(p_business_id, v_new_queue_date);
  else
    v_new_queue_num := v_appt.queue_number;
  end if;

  update public.appointments
  set professional_id = p_professional_id,
      starts_at = p_starts_at,
      ends_at = v_ends_at,
      duration_minutes = v_duration,
      queue_date = v_new_queue_date,
      queue_number = v_new_queue_num,
      notes = coalesce(nullif(trim(coalesce(p_notes, '')), ''), notes)
  where id = p_appointment_id and business_id = p_business_id;

  insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
  values (
    p_business_id,
    v_user_id,
    'appointment_rescheduled',
    'appointments',
    p_appointment_id,
    jsonb_build_object(
      'starts_at', p_starts_at,
      'duration_minutes', v_duration,
      'queue_date', v_new_queue_date,
      'queue_number', v_new_queue_num
    )
  );
exception
  when exclusion_violation then
    raise exception 'Já existe um agendamento conflitante para este profissional nesse horário.' using errcode = '23P01';
end;
$$;

revoke all on function public.reschedule_appointment_atomic(uuid, uuid, uuid, timestamptz, integer, text) from public, anon;
grant execute on function public.reschedule_appointment_atomic(uuid, uuid, uuid, timestamptz, integer, text) to authenticated;
