-- ============================================================================
-- BREVIO — ETAPAS F4 E F5: DASHBOARDS REAIS E MÓDULOS OPERACIONAIS (12 SEGMENTOS)
-- ============================================================================
-- Migration incremental e aditiva (compatível com PostgreSQL 15+ / Supabase).
-- NÃO altera destrutivamente migrations anteriores nem dados existentes.
--
-- Ordem obrigatória de aplicação:
--   1. 20260101000000_phase1_foundation.sql
--   2. 20260102000000_harden_rls_and_integrity.sql
--   3. 20260103000000_stage_f1_businesses_core.sql
--   4. 20260104000000_stage_f2_customers_module.sql
--   5. 20260105000000_stage_f3_catalog_and_inventory.sql
--   6. 20260106000000_stage_f4_f5_operations_and_dashboards.sql (esta migration)
--
-- Riscos conhecidos / pré-requisitos:
--   - Requer a extensão btree_gist (padrão no Supabase) para impedir conflitos
--     concorrentes de horário na tabela public.appointments via EXCLUDE USING gist.
--   - Operações financeiras registram apenas a forma de pagamento informada
--     pelo operador. Nenhum dado de cartão ou gateway externo é armazenado.
--   - Nenhum prontuário médico, diagnóstico clínico ou prescrição é criado.
--
-- Estratégia de rollback (ambiente controlado):
--   -- drop function if exists public.get_business_dashboard_summary(uuid, date, date, text);
--   -- drop function if exists public.get_kitchen_queue(uuid);
--   -- drop function if exists public.change_food_order_status(uuid, uuid, public.food_order_status, text, public.payment_method);
--   -- drop function if exists public.create_food_order_atomic(uuid, public.food_order_mode, uuid, uuid, public.payment_method, integer, text, jsonb, text);
--   -- drop function if exists public.change_work_order_status(uuid, uuid, public.work_order_status, text, public.payment_method);
--   -- drop function if exists public.remove_work_order_item_atomic(uuid, uuid, uuid);
--   -- drop function if exists public.add_work_order_item_atomic(uuid, uuid, text, uuid, uuid, numeric, text);
--   -- drop function if exists public.create_work_order_atomic(uuid, uuid, uuid, uuid, text, timestamptz, integer, text);
--   -- drop function if exists public.cancel_sale_atomic(uuid, uuid, text);
--   -- drop function if exists public.create_sale_atomic(uuid, uuid, public.payment_method, integer, text, jsonb, text);
--   -- drop function if exists public.record_variant_inventory_movement(uuid, uuid, public.stock_movement_type, numeric, text, text);
--   -- drop function if exists public.change_appointment_status(uuid, uuid, public.appointment_status, text);
--   -- drop function if exists public.create_appointment_atomic(uuid, uuid, uuid, uuid[], timestamptz, integer, uuid, uuid, text, text);
--   -- drop table if exists public.food_order_items, public.food_orders, public.product_modifiers, public.dining_tables;
--   -- drop table if exists public.work_order_items, public.work_orders;
--   -- drop table if exists public.sale_items, public.sales, public.product_variants;
--   -- drop table if exists public.appointment_items, public.appointments;
--   -- drop table if exists public.customer_vehicles, public.customer_pets;
--   -- drop table if exists public.professional_availability, public.professionals;
--   -- drop table if exists public.business_unavailable_dates, public.business_hours;
-- ============================================================================

create extension if not exists "btree_gist";

-- ----------------------------------------------------------------------------
-- 1. ENUMS OPERACIONAIS
-- ----------------------------------------------------------------------------
do $$ begin
  create type public.payment_method as enum ('cash', 'pix', 'debit_card', 'credit_card', 'other');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.appointment_status as enum ('scheduled', 'confirmed', 'in_progress', 'completed', 'canceled', 'no_show');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.sale_status as enum ('completed', 'canceled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.work_order_status as enum (
    'open', 'evaluating', 'awaiting_approval', 'awaiting_parts',
    'in_progress', 'completed', 'delivered', 'canceled'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.food_order_status as enum (
    'received', 'confirmed', 'preparing', 'ready',
    'out_for_delivery', 'completed', 'canceled'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.food_order_mode as enum ('dine_in', 'pickup', 'delivery');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.dining_table_status as enum ('available', 'occupied', 'reserved');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.product_modifier_type as enum ('size', 'flavor', 'crust', 'addon', 'combo');
exception when duplicate_object then null; end $$;

-- ----------------------------------------------------------------------------
-- 2. EXTENSÃO ADITIVA EM INVENTORY_MOVEMENTS (RASTREABILIDADE DE ORIGEM)
-- ----------------------------------------------------------------------------
alter table public.inventory_movements
  add column if not exists reference_type text,
  add column if not exists reference_id uuid,
  add column if not exists variant_id uuid;

create index if not exists idx_inventory_movements_reference
  on public.inventory_movements (business_id, reference_type, reference_id)
  where reference_id is not null;

-- ----------------------------------------------------------------------------
-- 3. HORÁRIOS, FERIADOS E PROFISSIONAIS
-- ----------------------------------------------------------------------------
create table if not exists public.business_hours (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  is_open boolean not null default true,
  open_time time not null default '08:00',
  close_time time not null default '18:00',
  break_start time,
  break_end time,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_business_hours_business_day unique (business_id, day_of_week),
  constraint chk_business_hours_range check (not is_open or close_time > open_time),
  constraint chk_business_hours_break check (
    (break_start is null and break_end is null)
    or (break_start is not null and break_end is not null and break_end > break_start and break_start >= open_time and break_end <= close_time)
  )
);

create index if not exists idx_business_hours_business_id on public.business_hours(business_id);
drop trigger if exists trg_business_hours_updated_at on public.business_hours;
create trigger trg_business_hours_updated_at before update on public.business_hours for each row execute function public.set_updated_at();
drop trigger if exists trg_business_hours_immutable_tenant on public.business_hours;
create trigger trg_business_hours_immutable_tenant before update on public.business_hours for each row execute function public.prevent_business_id_change();
alter table public.business_hours enable row level security;

drop policy if exists "business_hours_select_member" on public.business_hours;
create policy "business_hours_select_member" on public.business_hours for select using (public.is_business_member(business_id));
drop policy if exists "business_hours_insert_admin" on public.business_hours;
create policy "business_hours_insert_admin" on public.business_hours for insert with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));
drop policy if exists "business_hours_update_admin" on public.business_hours;
create policy "business_hours_update_admin" on public.business_hours for update using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[])) with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));
drop policy if exists "business_hours_delete_admin" on public.business_hours;
create policy "business_hours_delete_admin" on public.business_hours for delete using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));

create table if not exists public.business_unavailable_dates (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  unavailable_date date not null,
  reason text not null default 'Feriado ou folga' check (char_length(trim(reason)) >= 2 and char_length(reason) <= 120),
  created_at timestamptz not null default timezone('utc', now()),
  constraint uq_business_unavailable_date unique (business_id, unavailable_date)
);

create index if not exists idx_business_unavailable_dates_business on public.business_unavailable_dates(business_id, unavailable_date);
drop trigger if exists trg_business_unavailable_dates_immutable_tenant on public.business_unavailable_dates;
create trigger trg_business_unavailable_dates_immutable_tenant before update on public.business_unavailable_dates for each row execute function public.prevent_business_id_change();
alter table public.business_unavailable_dates enable row level security;

drop policy if exists "business_unavailable_dates_select_member" on public.business_unavailable_dates;
create policy "business_unavailable_dates_select_member" on public.business_unavailable_dates for select using (public.is_business_member(business_id));
drop policy if exists "business_unavailable_dates_insert_admin" on public.business_unavailable_dates;
create policy "business_unavailable_dates_insert_admin" on public.business_unavailable_dates for insert with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));
drop policy if exists "business_unavailable_dates_delete_admin" on public.business_unavailable_dates;
create policy "business_unavailable_dates_delete_admin" on public.business_unavailable_dates for delete using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));

create table if not exists public.professionals (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  member_id uuid references public.profiles(id) on delete set null,
  name text not null check (char_length(trim(name)) >= 2 and char_length(name) <= 120),
  role_label text check (role_label is null or char_length(role_label) <= 80),
  is_active boolean not null default true,
  archived_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_professionals_id_business_id unique (id, business_id)
);

create index if not exists idx_professionals_business_active on public.professionals(business_id, is_active, lower(name));
drop trigger if exists trg_professionals_updated_at on public.professionals;
create trigger trg_professionals_updated_at before update on public.professionals for each row execute function public.set_updated_at();
drop trigger if exists trg_professionals_immutable_tenant on public.professionals;
create trigger trg_professionals_immutable_tenant before update on public.professionals for each row execute function public.prevent_business_id_change();
drop trigger if exists trg_professionals_archive_timestamp on public.professionals;
create trigger trg_professionals_archive_timestamp before insert or update of is_active on public.professionals for each row execute function public.sync_catalog_archive_timestamp();
alter table public.professionals enable row level security;

drop policy if exists "professionals_select_member" on public.professionals;
create policy "professionals_select_member" on public.professionals for select using (public.is_business_member(business_id));
drop policy if exists "professionals_insert_admin" on public.professionals;
create policy "professionals_insert_admin" on public.professionals for insert with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));
drop policy if exists "professionals_update_admin" on public.professionals;
create policy "professionals_update_admin" on public.professionals for update using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[])) with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));
drop policy if exists "professionals_delete_owner" on public.professionals;
create policy "professionals_delete_owner" on public.professionals for delete using (public.has_business_role(business_id, array['owner']::public.business_role[]));

create table if not exists public.professional_availability (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  professional_id uuid not null,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  is_available boolean not null default true,
  start_time time not null default '08:00',
  end_time time not null default '18:00',
  break_start time,
  break_end time,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint fk_prof_availability_prof_same_business foreign key (professional_id, business_id) references public.professionals(id, business_id) on delete cascade,
  constraint uq_prof_availability_day unique (professional_id, day_of_week),
  constraint chk_prof_availability_range check (not is_available or end_time > start_time)
);

create index if not exists idx_prof_availability_business on public.professional_availability(business_id, professional_id);
drop trigger if exists trg_prof_availability_updated_at on public.professional_availability;
create trigger trg_prof_availability_updated_at before update on public.professional_availability for each row execute function public.set_updated_at();
drop trigger if exists trg_prof_availability_immutable_tenant on public.professional_availability;
create trigger trg_prof_availability_immutable_tenant before update on public.professional_availability for each row execute function public.prevent_business_id_change();
alter table public.professional_availability enable row level security;

drop policy if exists "prof_availability_select_member" on public.professional_availability;
create policy "prof_availability_select_member" on public.professional_availability for select using (public.is_business_member(business_id));
drop policy if exists "prof_availability_insert_admin" on public.professional_availability;
create policy "prof_availability_insert_admin" on public.professional_availability for insert with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));
drop policy if exists "prof_availability_update_admin" on public.professional_availability;
create policy "prof_availability_update_admin" on public.professional_availability for update using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[])) with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));
drop policy if exists "prof_availability_delete_admin" on public.professional_availability;
create policy "prof_availability_delete_admin" on public.professional_availability for delete using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));

-- ----------------------------------------------------------------------------
-- 4. PETS (PET SHOPS — SOMENTE DADOS OPERACIONAIS NÃO CLÍNICOS) E VEÍCULOS
-- ----------------------------------------------------------------------------
create table if not exists public.customer_pets (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null,
  name text not null check (char_length(trim(name)) >= 1 and char_length(name) <= 80),
  species text not null default 'Cão' check (char_length(trim(species)) >= 2 and char_length(species) <= 40),
  breed text check (breed is null or char_length(breed) <= 60),
  size_label text check (size_label is null or char_length(size_label) <= 30),
  notes text check (notes is null or char_length(notes) <= 500),
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_customer_pets_id_business_id unique (id, business_id),
  constraint fk_customer_pets_customer_same_business foreign key (customer_id, business_id) references public.customers(id, business_id) on delete restrict
);

create index if not exists idx_customer_pets_business_customer on public.customer_pets(business_id, customer_id);
drop trigger if exists trg_customer_pets_updated_at on public.customer_pets;
create trigger trg_customer_pets_updated_at before update on public.customer_pets for each row execute function public.set_updated_at();
drop trigger if exists trg_customer_pets_immutable_tenant on public.customer_pets;
create trigger trg_customer_pets_immutable_tenant before update on public.customer_pets for each row execute function public.prevent_business_id_change();
alter table public.customer_pets enable row level security;

drop policy if exists "customer_pets_select_member" on public.customer_pets;
create policy "customer_pets_select_member" on public.customer_pets for select using (public.is_business_member(business_id));
drop policy if exists "customer_pets_insert_member" on public.customer_pets;
create policy "customer_pets_insert_member" on public.customer_pets for insert with check (
  public.is_business_member(business_id)
  and exists (select 1 from public.customers c where c.id = customer_pets.customer_id and c.business_id = customer_pets.business_id)
);
drop policy if exists "customer_pets_update_member" on public.customer_pets;
create policy "customer_pets_update_member" on public.customer_pets for update using (public.is_business_member(business_id)) with check (
  public.is_business_member(business_id)
  and exists (select 1 from public.customers c where c.id = customer_pets.customer_id and c.business_id = customer_pets.business_id)
);
drop policy if exists "customer_pets_delete_admin" on public.customer_pets;
create policy "customer_pets_delete_admin" on public.customer_pets for delete using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));

create table if not exists public.customer_vehicles (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null,
  brand text not null check (char_length(trim(brand)) >= 1 and char_length(brand) <= 60),
  model text not null check (char_length(trim(model)) >= 1 and char_length(model) <= 80),
  year smallint check (year is null or (year between 1950 and 2100)),
  plate text check (plate is null or char_length(trim(plate)) <= 16),
  color text check (color is null or char_length(color) <= 40),
  notes text check (notes is null or char_length(notes) <= 500),
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_customer_vehicles_id_business_id unique (id, business_id),
  constraint fk_customer_vehicles_customer_same_business foreign key (customer_id, business_id) references public.customers(id, business_id) on delete restrict
);

create index if not exists idx_customer_vehicles_business_customer on public.customer_vehicles(business_id, customer_id);
create unique index if not exists uq_customer_vehicles_business_plate on public.customer_vehicles(business_id, upper(trim(plate))) where plate is not null and trim(plate) <> '';
drop trigger if exists trg_customer_vehicles_updated_at on public.customer_vehicles;
create trigger trg_customer_vehicles_updated_at before update on public.customer_vehicles for each row execute function public.set_updated_at();
drop trigger if exists trg_customer_vehicles_immutable_tenant on public.customer_vehicles;
create trigger trg_customer_vehicles_immutable_tenant before update on public.customer_vehicles for each row execute function public.prevent_business_id_change();
alter table public.customer_vehicles enable row level security;

drop policy if exists "customer_vehicles_select_member" on public.customer_vehicles;
create policy "customer_vehicles_select_member" on public.customer_vehicles for select using (public.is_business_member(business_id));
drop policy if exists "customer_vehicles_insert_member" on public.customer_vehicles;
create policy "customer_vehicles_insert_member" on public.customer_vehicles for insert with check (
  public.is_business_member(business_id)
  and exists (select 1 from public.customers c where c.id = customer_vehicles.customer_id and c.business_id = customer_vehicles.business_id)
);
drop policy if exists "customer_vehicles_update_member" on public.customer_vehicles;
create policy "customer_vehicles_update_member" on public.customer_vehicles for update using (public.is_business_member(business_id)) with check (
  public.is_business_member(business_id)
  and exists (select 1 from public.customers c where c.id = customer_vehicles.customer_id and c.business_id = customer_vehicles.business_id)
);
drop policy if exists "customer_vehicles_delete_admin" on public.customer_vehicles;
create policy "customer_vehicles_delete_admin" on public.customer_vehicles for delete using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));

-- ----------------------------------------------------------------------------
-- 5. AGENDA E AGENDAMENTOS (CATEGORIA SERVIÇOS E AGENDAMENTOS)
-- ----------------------------------------------------------------------------
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null,
  professional_id uuid not null,
  pet_id uuid,
  vehicle_id uuid,
  status public.appointment_status not null default 'scheduled',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  duration_minutes integer not null check (duration_minutes >= 5 and duration_minutes <= 10080),
  total_cents integer not null default 0 check (total_cents >= 0),
  queue_number integer,
  notes text check (notes is null or char_length(notes) <= 600),
  payment_method public.payment_method,
  canceled_reason text check (canceled_reason is null or char_length(canceled_reason) <= 300),
  canceled_by uuid references public.profiles(id) on delete set null,
  canceled_at timestamptz,
  completed_at timestamptz,
  idempotency_key text check (idempotency_key is null or (char_length(trim(idempotency_key)) >= 8 and char_length(idempotency_key) <= 120)),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_appointments_id_business_id unique (id, business_id),
  constraint chk_appointments_range check (ends_at > starts_at),
  constraint fk_appointments_customer_same_business foreign key (customer_id, business_id) references public.customers(id, business_id) on delete restrict,
  constraint fk_appointments_prof_same_business foreign key (professional_id, business_id) references public.professionals(id, business_id) on delete restrict,
  constraint fk_appointments_pet_same_business foreign key (pet_id, business_id) references public.customer_pets(id, business_id) on delete set null (pet_id),
  constraint fk_appointments_vehicle_same_business foreign key (vehicle_id, business_id) references public.customer_vehicles(id, business_id) on delete set null (vehicle_id),
  constraint uq_appointments_business_idempotency unique (business_id, idempotency_key),
  constraint excl_appointments_professional_no_overlap exclude using gist (
    business_id with =,
    professional_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status not in ('canceled', 'no_show'))
);

create index if not exists idx_appointments_business_starts on public.appointments(business_id, starts_at desc);
create index if not exists idx_appointments_business_status on public.appointments(business_id, status, starts_at);
drop trigger if exists trg_appointments_updated_at on public.appointments;
create trigger trg_appointments_updated_at before update on public.appointments for each row execute function public.set_updated_at();
drop trigger if exists trg_appointments_immutable_tenant on public.appointments;
create trigger trg_appointments_immutable_tenant before update on public.appointments for each row execute function public.prevent_business_id_change();
alter table public.appointments enable row level security;

-- Escrita em appointments ocorre exclusivamente via RPCs transacionais
drop policy if exists "appointments_select_member" on public.appointments;
create policy "appointments_select_member" on public.appointments for select using (public.is_business_member(business_id));

create table if not exists public.appointment_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  appointment_id uuid not null,
  service_id uuid not null,
  service_name text not null,
  duration_minutes integer not null check (duration_minutes >= 1),
  price_cents integer not null check (price_cents >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  constraint fk_appointment_items_appt_same_business foreign key (appointment_id, business_id) references public.appointments(id, business_id) on delete cascade,
  constraint fk_appointment_items_service_same_business foreign key (service_id, business_id) references public.services(id, business_id) on delete restrict
);

create index if not exists idx_appointment_items_appt on public.appointment_items(business_id, appointment_id);
alter table public.appointment_items enable row level security;
drop policy if exists "appointment_items_select_member" on public.appointment_items;
create policy "appointment_items_select_member" on public.appointment_items for select using (public.is_business_member(business_id));

-- ----------------------------------------------------------------------------
-- 6. VARIANTES DE PRODUTO E VENDAS (CATEGORIA COMÉRCIO)
-- ----------------------------------------------------------------------------
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid not null,
  label text not null check (char_length(trim(label)) >= 1 and char_length(label) <= 100),
  size text check (size is null or char_length(size) <= 30),
  color text check (color is null or char_length(color) <= 40),
  model text check (model is null or char_length(model) <= 60),
  sku text check (sku is null or char_length(sku) <= 64),
  barcode text check (barcode is null or char_length(barcode) <= 64),
  price_override_cents integer check (price_override_cents is null or price_override_cents >= 0),
  stock_quantity numeric(12, 3) not null default 0 check (stock_quantity >= 0),
  min_stock_quantity numeric(12, 3) not null default 0 check (min_stock_quantity >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_product_variants_id_business_id unique (id, business_id),
  constraint fk_product_variants_product_same_business foreign key (product_id, business_id) references public.products(id, business_id) on delete cascade
);

create index if not exists idx_product_variants_business_product on public.product_variants(business_id, product_id);
create unique index if not exists uq_product_variants_business_lower_sku on public.product_variants(business_id, lower(trim(sku))) where sku is not null and trim(sku) <> '';

-- Adiciona FK composta de variant_id em inventory_movements após criar product_variants
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_inventory_movements_variant_same_business'
      and conrelid = 'public.inventory_movements'::regclass
  ) then
    alter table public.inventory_movements
      add constraint fk_inventory_movements_variant_same_business
      foreign key (variant_id, business_id)
      references public.product_variants(id, business_id)
      on delete restrict;
  end if;
end $$;

create or replace function public.protect_variant_stock_quantity()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_allowed boolean := coalesce(current_setting('brevio.allow_stock_mutation', true), '') = 'on';
  v_privileged boolean := coalesce(auth.role(), '') = 'service_role' or (auth.uid() is null and session_user in ('postgres', 'supabase_admin'));
begin
  if v_allowed or v_privileged then
    return new;
  end if;
  if tg_op = 'INSERT' and new.stock_quantity is distinct from 0 then
    raise exception 'O saldo inicial da variação deve ser registrado por movimentação controlada.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.stock_quantity is distinct from old.stock_quantity then
    raise exception 'Alteração direta de estoque de variação não permitida.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_product_variants_protect_stock on public.product_variants;
create trigger trg_product_variants_protect_stock before insert or update on public.product_variants for each row execute function public.protect_variant_stock_quantity();
drop trigger if exists trg_product_variants_updated_at on public.product_variants;
create trigger trg_product_variants_updated_at before update on public.product_variants for each row execute function public.set_updated_at();
drop trigger if exists trg_product_variants_immutable_tenant on public.product_variants;
create trigger trg_product_variants_immutable_tenant before update on public.product_variants for each row execute function public.prevent_business_id_change();
alter table public.product_variants enable row level security;

drop policy if exists "product_variants_select_member" on public.product_variants;
create policy "product_variants_select_member" on public.product_variants for select using (public.is_business_member(business_id));
drop policy if exists "product_variants_insert_admin" on public.product_variants;
create policy "product_variants_insert_admin" on public.product_variants for insert with check (
  public.has_business_role(business_id, array['owner', 'manager']::public.business_role[])
  and exists (select 1 from public.products p where p.id = product_variants.product_id and p.business_id = product_variants.business_id)
);
drop policy if exists "product_variants_update_admin" on public.product_variants;
create policy "product_variants_update_admin" on public.product_variants for update using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[])) with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));
drop policy if exists "product_variants_delete_owner" on public.product_variants;
create policy "product_variants_delete_owner" on public.product_variants for delete using (public.has_business_role(business_id, array['owner']::public.business_role[]));

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  sale_number integer not null,
  customer_id uuid,
  status public.sale_status not null default 'completed',
  subtotal_cents integer not null check (subtotal_cents >= 0),
  discount_cents integer not null default 0 check (discount_cents >= 0),
  total_cents integer not null check (total_cents >= 0),
  payment_method public.payment_method not null,
  notes text check (notes is null or char_length(notes) <= 500),
  idempotency_key text not null check (char_length(trim(idempotency_key)) >= 8 and char_length(idempotency_key) <= 120),
  created_by uuid references public.profiles(id) on delete set null,
  canceled_by uuid references public.profiles(id) on delete set null,
  canceled_reason text check (canceled_reason is null or char_length(canceled_reason) <= 300),
  canceled_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_sales_id_business_id unique (id, business_id),
  constraint uq_sales_business_number unique (business_id, sale_number),
  constraint uq_sales_business_idempotency unique (business_id, idempotency_key),
  constraint chk_sales_totals check (total_cents = greatest(0, subtotal_cents - discount_cents)),
  constraint fk_sales_customer_same_business foreign key (customer_id, business_id) references public.customers(id, business_id) on delete set null (customer_id)
);

create index if not exists idx_sales_business_created on public.sales(business_id, created_at desc);
drop trigger if exists trg_sales_updated_at on public.sales;
create trigger trg_sales_updated_at before update on public.sales for each row execute function public.set_updated_at();
drop trigger if exists trg_sales_immutable_tenant on public.sales;
create trigger trg_sales_immutable_tenant before update on public.sales for each row execute function public.prevent_business_id_change();
alter table public.sales enable row level security;
drop policy if exists "sales_select_member" on public.sales;
create policy "sales_select_member" on public.sales for select using (public.is_business_member(business_id));

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  sale_id uuid not null,
  product_id uuid not null,
  variant_id uuid,
  product_name text not null,
  variant_label text,
  quantity numeric(12, 3) not null check (quantity > 0),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  line_total_cents integer not null check (line_total_cents >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  constraint fk_sale_items_sale_same_business foreign key (sale_id, business_id) references public.sales(id, business_id) on delete cascade,
  constraint fk_sale_items_product_same_business foreign key (product_id, business_id) references public.products(id, business_id) on delete restrict,
  constraint fk_sale_items_variant_same_business foreign key (variant_id, business_id) references public.product_variants(id, business_id) on delete restrict
);

create index if not exists idx_sale_items_business_sale on public.sale_items(business_id, sale_id);
alter table public.sale_items enable row level security;
drop policy if exists "sale_items_select_member" on public.sale_items;
create policy "sale_items_select_member" on public.sale_items for select using (public.is_business_member(business_id));

-- ----------------------------------------------------------------------------
-- 7. ORDENS DE SERVIÇO (OFICINAS MECÂNICAS)
-- ----------------------------------------------------------------------------
create table if not exists public.work_orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  order_number integer not null,
  customer_id uuid not null,
  vehicle_id uuid not null,
  professional_id uuid,
  status public.work_order_status not null default 'open',
  reported_issue text not null check (char_length(trim(reported_issue)) >= 3 and char_length(reported_issue) <= 1000),
  diagnosis_notes text check (diagnosis_notes is null or char_length(diagnosis_notes) <= 1000),
  estimated_delivery_at timestamptz,
  services_total_cents integer not null default 0 check (services_total_cents >= 0),
  parts_total_cents integer not null default 0 check (parts_total_cents >= 0),
  discount_cents integer not null default 0 check (discount_cents >= 0),
  total_cents integer not null default 0 check (total_cents >= 0),
  payment_method public.payment_method,
  idempotency_key text check (idempotency_key is null or (char_length(trim(idempotency_key)) >= 8 and char_length(idempotency_key) <= 120)),
  completed_at timestamptz,
  delivered_at timestamptz,
  canceled_at timestamptz,
  canceled_reason text check (canceled_reason is null or char_length(canceled_reason) <= 300),
  canceled_by uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_work_orders_id_business_id unique (id, business_id),
  constraint uq_work_orders_business_number unique (business_id, order_number),
  constraint uq_work_orders_business_idempotency unique (business_id, idempotency_key),
  constraint fk_work_orders_customer_same_business foreign key (customer_id, business_id) references public.customers(id, business_id) on delete restrict,
  constraint fk_work_orders_vehicle_same_business foreign key (vehicle_id, business_id) references public.customer_vehicles(id, business_id) on delete restrict,
  constraint fk_work_orders_prof_same_business foreign key (professional_id, business_id) references public.professionals(id, business_id) on delete set null (professional_id)
);

create index if not exists idx_work_orders_business_status on public.work_orders(business_id, status, created_at desc);
drop trigger if exists trg_work_orders_updated_at on public.work_orders;
create trigger trg_work_orders_updated_at before update on public.work_orders for each row execute function public.set_updated_at();
drop trigger if exists trg_work_orders_immutable_tenant on public.work_orders;
create trigger trg_work_orders_immutable_tenant before update on public.work_orders for each row execute function public.prevent_business_id_change();
alter table public.work_orders enable row level security;
drop policy if exists "work_orders_select_member" on public.work_orders;
create policy "work_orders_select_member" on public.work_orders for select using (public.is_business_member(business_id));

create table if not exists public.work_order_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  work_order_id uuid not null,
  item_type text not null check (item_type in ('service', 'part')),
  service_id uuid,
  product_id uuid,
  description text not null check (char_length(trim(description)) >= 1 and char_length(description) <= 200),
  quantity numeric(12, 3) not null check (quantity > 0),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  line_total_cents integer not null check (line_total_cents >= 0),
  stock_deducted boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  constraint fk_work_order_items_order_same_business foreign key (work_order_id, business_id) references public.work_orders(id, business_id) on delete cascade,
  constraint fk_work_order_items_service_same_business foreign key (service_id, business_id) references public.services(id, business_id) on delete restrict,
  constraint fk_work_order_items_product_same_business foreign key (product_id, business_id) references public.products(id, business_id) on delete restrict,
  constraint chk_work_order_item_ref check (
    (item_type = 'service' and service_id is not null and product_id is null)
    or (item_type = 'part' and product_id is not null and service_id is null)
  )
);

create index if not exists idx_work_order_items_business_order on public.work_order_items(business_id, work_order_id);
alter table public.work_order_items enable row level security;
drop policy if exists "work_order_items_select_member" on public.work_order_items;
create policy "work_order_items_select_member" on public.work_order_items for select using (public.is_business_member(business_id));

-- ----------------------------------------------------------------------------
-- 8. MESAS, COMPLEMENTOS E PEDIDOS (ALIMENTAÇÃO)
-- ----------------------------------------------------------------------------
create table if not exists public.dining_tables (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  label text not null check (char_length(trim(label)) >= 1 and char_length(label) <= 40),
  capacity smallint not null default 4 check (capacity between 1 and 50),
  status public.dining_table_status not null default 'available',
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_dining_tables_id_business_id unique (id, business_id)
);

create unique index if not exists uq_dining_tables_business_lower_label on public.dining_tables(business_id, lower(trim(label)));
drop trigger if exists trg_dining_tables_updated_at on public.dining_tables;
create trigger trg_dining_tables_updated_at before update on public.dining_tables for each row execute function public.set_updated_at();
drop trigger if exists trg_dining_tables_immutable_tenant on public.dining_tables;
create trigger trg_dining_tables_immutable_tenant before update on public.dining_tables for each row execute function public.prevent_business_id_change();
alter table public.dining_tables enable row level security;

drop policy if exists "dining_tables_select_member" on public.dining_tables;
create policy "dining_tables_select_member" on public.dining_tables for select using (public.is_business_member(business_id));
drop policy if exists "dining_tables_insert_admin" on public.dining_tables;
create policy "dining_tables_insert_admin" on public.dining_tables for insert with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));
drop policy if exists "dining_tables_update_member" on public.dining_tables;
create policy "dining_tables_update_member" on public.dining_tables for update using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));
drop policy if exists "dining_tables_delete_owner" on public.dining_tables;
create policy "dining_tables_delete_owner" on public.dining_tables for delete using (public.has_business_role(business_id, array['owner']::public.business_role[]));

create table if not exists public.product_modifiers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid,
  modifier_type public.product_modifier_type not null,
  name text not null check (char_length(trim(name)) >= 1 and char_length(name) <= 80),
  price_cents integer not null default 0 check (price_cents >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_product_modifiers_id_business_id unique (id, business_id),
  constraint fk_product_modifiers_product_same_business foreign key (product_id, business_id) references public.products(id, business_id) on delete cascade
);

create index if not exists idx_product_modifiers_business_type on public.product_modifiers(business_id, modifier_type, is_active);
drop trigger if exists trg_product_modifiers_updated_at on public.product_modifiers;
create trigger trg_product_modifiers_updated_at before update on public.product_modifiers for each row execute function public.set_updated_at();
drop trigger if exists trg_product_modifiers_immutable_tenant on public.product_modifiers;
create trigger trg_product_modifiers_immutable_tenant before update on public.product_modifiers for each row execute function public.prevent_business_id_change();
alter table public.product_modifiers enable row level security;

drop policy if exists "product_modifiers_select_member" on public.product_modifiers;
create policy "product_modifiers_select_member" on public.product_modifiers for select using (public.is_business_member(business_id));
drop policy if exists "product_modifiers_insert_admin" on public.product_modifiers;
create policy "product_modifiers_insert_admin" on public.product_modifiers for insert with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));
drop policy if exists "product_modifiers_update_admin" on public.product_modifiers;
create policy "product_modifiers_update_admin" on public.product_modifiers for update using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[])) with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));
drop policy if exists "product_modifiers_delete_owner" on public.product_modifiers;
create policy "product_modifiers_delete_owner" on public.product_modifiers for delete using (public.has_business_role(business_id, array['owner']::public.business_role[]));

create table if not exists public.food_orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  order_number integer not null,
  mode public.food_order_mode not null,
  status public.food_order_status not null default 'received',
  customer_id uuid,
  table_id uuid,
  subtotal_cents integer not null check (subtotal_cents >= 0),
  discount_cents integer not null default 0 check (discount_cents >= 0),
  total_cents integer not null check (total_cents >= 0),
  payment_method public.payment_method,
  notes text check (notes is null or char_length(notes) <= 600),
  idempotency_key text not null check (char_length(trim(idempotency_key)) >= 8 and char_length(idempotency_key) <= 120),
  started_preparing_at timestamptz,
  ready_at timestamptz,
  completed_at timestamptz,
  canceled_at timestamptz,
  canceled_reason text check (canceled_reason is null or char_length(canceled_reason) <= 300),
  canceled_by uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_food_orders_id_business_id unique (id, business_id),
  constraint uq_food_orders_business_number unique (business_id, order_number),
  constraint uq_food_orders_business_idempotency unique (business_id, idempotency_key),
  constraint chk_food_orders_totals check (total_cents = greatest(0, subtotal_cents - discount_cents)),
  constraint fk_food_orders_customer_same_business foreign key (customer_id, business_id) references public.customers(id, business_id) on delete set null (customer_id),
  constraint fk_food_orders_table_same_business foreign key (table_id, business_id) references public.dining_tables(id, business_id) on delete set null (table_id)
);

create index if not exists idx_food_orders_business_status on public.food_orders(business_id, status, created_at desc);
drop trigger if exists trg_food_orders_updated_at on public.food_orders;
create trigger trg_food_orders_updated_at before update on public.food_orders for each row execute function public.set_updated_at();
drop trigger if exists trg_food_orders_immutable_tenant on public.food_orders;
create trigger trg_food_orders_immutable_tenant before update on public.food_orders for each row execute function public.prevent_business_id_change();
alter table public.food_orders enable row level security;
drop policy if exists "food_orders_select_member" on public.food_orders;
create policy "food_orders_select_member" on public.food_orders for select using (public.is_business_member(business_id));

create table if not exists public.food_order_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  food_order_id uuid not null,
  product_id uuid not null,
  product_name text not null,
  quantity numeric(12, 3) not null check (quantity > 0),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  modifiers_json jsonb not null default '[]'::jsonb,
  modifiers_total_cents integer not null default 0 check (modifiers_total_cents >= 0),
  line_total_cents integer not null check (line_total_cents >= 0),
  notes text check (notes is null or char_length(notes) <= 300),
  stock_deducted boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  constraint fk_food_order_items_order_same_business foreign key (food_order_id, business_id) references public.food_orders(id, business_id) on delete cascade,
  constraint fk_food_order_items_product_same_business foreign key (product_id, business_id) references public.products(id, business_id) on delete restrict
);

create index if not exists idx_food_order_items_business_order on public.food_order_items(business_id, food_order_id);
alter table public.food_order_items enable row level security;
drop policy if exists "food_order_items_select_member" on public.food_order_items;
create policy "food_order_items_select_member" on public.food_order_items for select using (public.is_business_member(business_id));

-- ----------------------------------------------------------------------------
-- 9. FUNÇÃO INTERNA DE VERIFICAÇÃO DE HORÁRIO E DISPONIBILIDADE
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
begin
  select coalesce(nullif(trim(b.timezone), ''), 'America/Sao_Paulo')
  into v_tz
  from public.businesses b
  where b.id = p_business_id;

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

  if found then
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
  end if;
end;
$$;

revoke all on function public.assert_appointment_availability(uuid, uuid, timestamptz, timestamptz) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 10. RPCs ATÔMICAS — AGENDA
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
  v_queue_num integer;
  v_svc record;
  v_svc_count integer := 0;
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

  if p_service_ids is null or array_length(p_service_ids, 1) is null or array_length(p_service_ids, 1) = 0 then
    raise exception 'Selecione pelo menos um serviço.' using errcode = '22023';
  end if;

  if not exists (select 1 from public.customers c where c.id = p_customer_id and c.business_id = p_business_id and c.is_active = true) then
    raise exception 'Cliente inválido ou arquivado neste estabelecimento.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.professionals pr where pr.id = p_professional_id and pr.business_id = p_business_id and pr.is_active = true) then
    raise exception 'Profissional inválido ou inativo neste estabelecimento.' using errcode = '22023';
  end if;

  -- Calcula duração e total exclusivamente a partir do catálogo no servidor.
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

  if v_svc_count = 0 then
    raise exception 'Nenhum serviço ativo válido foi encontrado.' using errcode = '22023';
  end if;

  if p_duration_override is not null and p_duration_override >= 5 and p_duration_override <= 10080 then
    v_duration := p_duration_override;
  end if;

  v_ends_at := p_starts_at + make_interval(mins => v_duration);

  perform public.assert_appointment_availability(p_business_id, p_professional_id, p_starts_at, v_ends_at);

  select coalesce(nullif(trim(b.timezone), ''), 'America/Sao_Paulo') into v_tz from public.businesses b where b.id = p_business_id;
  select coalesce(max(a.queue_number), 0) + 1 into v_queue_num
  from public.appointments a
  where a.business_id = p_business_id
    and (a.starts_at at time zone v_tz)::date = (p_starts_at at time zone v_tz)::date;

  insert into public.appointments (
    business_id, customer_id, professional_id, pet_id, vehicle_id,
    status, starts_at, ends_at, duration_minutes, total_cents,
    queue_number, notes, idempotency_key, created_by
  ) values (
    p_business_id, p_customer_id, p_professional_id, p_pet_id, p_vehicle_id,
    'scheduled', p_starts_at, v_ends_at, v_duration, v_total,
    v_queue_num, nullif(trim(coalesce(p_notes, '')), ''), nullif(trim(coalesce(p_idempotency_key, '')), ''), v_user_id
  )
  returning id into v_appt_id;

  insert into public.appointment_items (business_id, appointment_id, service_id, service_name, duration_minutes, price_cents)
  select p_business_id, v_appt_id, s.id, s.name, coalesce(s.duration_minutes, 30), s.price_cents
  from public.services s
  where s.business_id = p_business_id
    and s.is_active = true
    and s.id = any(p_service_ids);

  insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
  values (p_business_id, v_user_id, 'appointment_created', 'appointments', v_appt_id, jsonb_build_object('duration_minutes', v_duration, 'total_cents', v_total));

  return v_appt_id;
exception
  when exclusion_violation then
    raise exception 'Já existe um agendamento conflitante para este profissional nesse horário.' using errcode = '23P01';
end;
$$;

revoke all on function public.create_appointment_atomic(uuid, uuid, uuid, uuid[], timestamptz, integer, uuid, uuid, text, text) from public, anon;
grant execute on function public.create_appointment_atomic(uuid, uuid, uuid, uuid[], timestamptz, integer, uuid, uuid, text, text) to authenticated;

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
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.' using errcode = '42501'; end if;
  if not public.is_business_member(p_business_id) then raise exception 'Acesso negado.' using errcode = '42501'; end if;

  select * into v_appt from public.appointments a
  where a.id = p_appointment_id and a.business_id = p_business_id for update;
  if v_appt.id is null then raise exception 'Agendamento não encontrado.' using errcode = 'P0002'; end if;
  if v_appt.status in ('completed', 'canceled', 'no_show') then
    raise exception 'Não é possível reagendar um atendimento já encerrado.' using errcode = '22023';
  end if;

  v_duration := coalesce(nullif(p_duration_minutes, 0), v_appt.duration_minutes);
  if v_duration < 5 or v_duration > 10080 then
    raise exception 'Duração inválida.' using errcode = '22023';
  end if;
  v_ends_at := p_starts_at + make_interval(mins => v_duration);

  perform public.assert_appointment_availability(p_business_id, p_professional_id, p_starts_at, v_ends_at);

  update public.appointments
  set professional_id = p_professional_id,
      starts_at = p_starts_at,
      ends_at = v_ends_at,
      duration_minutes = v_duration,
      notes = coalesce(nullif(trim(coalesce(p_notes, '')), ''), notes)
  where id = p_appointment_id and business_id = p_business_id;

  insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
  values (p_business_id, v_user_id, 'appointment_rescheduled', 'appointments', p_appointment_id, jsonb_build_object('starts_at', p_starts_at, 'duration_minutes', v_duration));
exception
  when exclusion_violation then
    raise exception 'Já existe um agendamento conflitante para este profissional nesse horário.' using errcode = '23P01';
end;
$$;

revoke all on function public.reschedule_appointment_atomic(uuid, uuid, uuid, timestamptz, integer, text) from public, anon;
grant execute on function public.reschedule_appointment_atomic(uuid, uuid, uuid, timestamptz, integer, text) to authenticated;

create or replace function public.change_appointment_status(
  p_business_id uuid,
  p_appointment_id uuid,
  p_new_status public.appointment_status,
  p_reason text default null,
  p_payment_method public.payment_method default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_appt public.appointments%rowtype;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.' using errcode = '42501'; end if;
  if not public.is_business_member(p_business_id) then raise exception 'Acesso negado.' using errcode = '42501'; end if;

  select * into v_appt from public.appointments a
  where a.id = p_appointment_id and a.business_id = p_business_id for update;
  if v_appt.id is null then raise exception 'Agendamento não encontrado.' using errcode = 'P0002'; end if;

  if v_appt.status = p_new_status then return; end if;

  if v_appt.status in ('completed', 'canceled', 'no_show') then
    raise exception 'Este agendamento já foi finalizado e não pode mudar de status.' using errcode = '22023';
  end if;

  if p_new_status = 'canceled' and not public.has_business_role(p_business_id, array['owner', 'manager']::public.business_role[]) then
    -- Funcionário pode cancelar apenas se for o criador e ainda agendado; caso contrário exige gerente/proprietário.
    if v_appt.created_by is distinct from v_user_id or v_appt.status <> 'scheduled' then
      raise exception 'Apenas proprietários e gerentes podem cancelar este agendamento.' using errcode = '42501';
    end if;
  end if;

  update public.appointments
  set status = p_new_status,
      payment_method = case when p_new_status = 'completed' then coalesce(p_payment_method, payment_method) else payment_method end,
      completed_at = case when p_new_status = 'completed' then timezone('utc', now()) else completed_at end,
      canceled_at = case when p_new_status = 'canceled' then timezone('utc', now()) else canceled_at end,
      canceled_by = case when p_new_status = 'canceled' then v_user_id else canceled_by end,
      canceled_reason = case when p_new_status = 'canceled' then nullif(trim(coalesce(p_reason, '')), '') else canceled_reason end
  where id = p_appointment_id and business_id = p_business_id;

  -- Registra receita real em public.transactions ao concluir o atendimento.
  if p_new_status = 'completed' and v_appt.total_cents > 0 then
    insert into public.transactions (business_id, customer_id, type, category, description, amount_cents, occurred_at, created_by)
    values (
      p_business_id,
      v_appt.customer_id,
      'income',
      'atendimento',
      'Atendimento concluído #' || coalesce(v_appt.queue_number::text, left(v_appt.id::text, 8)),
      v_appt.total_cents,
      timezone('utc', now()),
      v_user_id
    );
  end if;

  insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
  values (p_business_id, v_user_id, 'appointment_status_changed', 'appointments', p_appointment_id, jsonb_build_object('from', v_appt.status, 'to', p_new_status));
end;
$$;

revoke all on function public.change_appointment_status(uuid, uuid, public.appointment_status, text, public.payment_method) from public, anon;
grant execute on function public.change_appointment_status(uuid, uuid, public.appointment_status, text, public.payment_method) to authenticated;

-- ----------------------------------------------------------------------------
-- 11. RPCs ATÔMICAS — VARIAÇÕES DE PRODUTO E VENDAS
-- ----------------------------------------------------------------------------
create or replace function public.record_variant_inventory_movement(
  p_business_id uuid,
  p_variant_id uuid,
  p_movement_type public.stock_movement_type,
  p_quantity numeric(12, 3),
  p_reason text,
  p_idempotency_key text
)
returns numeric(12, 3)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_variant public.product_variants%rowtype;
  v_existing public.inventory_movements%rowtype;
  v_prev numeric(12, 3);
  v_new numeric(12, 3);
  v_delta numeric(12, 3);
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.' using errcode = '42501'; end if;
  if not public.has_business_role(p_business_id, array['owner', 'manager']::public.business_role[]) then
    raise exception 'Apenas proprietários e gerentes podem ajustar estoque de variações.' using errcode = '42501';
  end if;

  select * into v_existing from public.inventory_movements m
  where m.business_id = p_business_id and m.idempotency_key = trim(p_idempotency_key) limit 1;
  if v_existing.id is not null then return v_existing.new_balance; end if;

  select * into v_variant from public.product_variants v
  where v.id = p_variant_id and v.business_id = p_business_id for update;
  if v_variant.id is null then raise exception 'Variação não encontrada.' using errcode = 'P0002'; end if;

  v_prev := v_variant.stock_quantity;
  if p_movement_type = 'in' then
    if p_quantity <= 0 then raise exception 'Quantidade deve ser maior que zero.' using errcode = '22023'; end if;
    v_delta := round(p_quantity, 3);
    v_new := v_prev + v_delta;
  elsif p_movement_type = 'out' then
    if p_quantity <= 0 then raise exception 'Quantidade deve ser maior que zero.' using errcode = '22023'; end if;
    v_delta := round(p_quantity, 3);
    v_new := v_prev - v_delta;
    if v_new < 0 then raise exception 'Estoque insuficiente na variação. Saldo: %.', v_prev using errcode = '23514'; end if;
  else
    if p_quantity < 0 then raise exception 'Saldo ajustado não pode ser negativo.' using errcode = '22023'; end if;
    v_new := round(p_quantity, 3);
    if v_new = v_prev then raise exception 'O saldo informado é igual ao atual.' using errcode = '22023'; end if;
    v_delta := abs(v_new - v_prev);
  end if;

  perform set_config('brevio.allow_stock_mutation', 'on', true);
  insert into public.inventory_movements (
    business_id, product_id, variant_id, movement_type, quantity,
    previous_balance, new_balance, reason, idempotency_key, created_by
  ) values (
    p_business_id, v_variant.product_id, v_variant.id, p_movement_type, v_delta,
    v_prev, v_new, trim(p_reason), trim(p_idempotency_key), v_user_id
  );
  update public.product_variants set stock_quantity = v_new where id = v_variant.id and business_id = p_business_id;
  perform set_config('brevio.allow_stock_mutation', 'off', true);

  return v_new;
end;
$$;

revoke all on function public.record_variant_inventory_movement(uuid, uuid, public.stock_movement_type, numeric, text, text) from public, anon;
grant execute on function public.record_variant_inventory_movement(uuid, uuid, public.stock_movement_type, numeric, text, text) to authenticated;

create or replace function public.create_sale_atomic(
  p_business_id uuid,
  p_customer_id uuid,
  p_payment_method public.payment_method,
  p_discount_cents integer,
  p_notes text,
  p_items jsonb,
  p_idempotency_key text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_key text := trim(coalesce(p_idempotency_key, ''));
  v_sale_id uuid;
  v_sale_number integer;
  v_discount integer := greatest(0, coalesce(p_discount_cents, 0));
  v_subtotal integer := 0;
  v_total integer := 0;
  v_item jsonb;
  v_product public.products%rowtype;
  v_variant public.product_variants%rowtype;
  v_qty numeric(12, 3);
  v_unit_price integer;
  v_line_total integer;
  v_variant_id uuid;
  v_idx integer := 0;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.' using errcode = '42501'; end if;
  if not public.is_business_member(p_business_id) then raise exception 'Acesso negado.' using errcode = '42501'; end if;
  if char_length(v_key) < 8 then raise exception 'Chave de idempotência inválida.' using errcode = '22023'; end if;

  if v_discount > 0 and not public.has_business_role(p_business_id, array['owner', 'manager']::public.business_role[]) then
    raise exception 'Apenas proprietários e gerentes podem aplicar descontos.' using errcode = '42501';
  end if;

  select s.id into v_sale_id from public.sales s
  where s.business_id = p_business_id and s.idempotency_key = v_key limit 1;
  if v_sale_id is not null then return v_sale_id; end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Adicione pelo menos um item à venda.' using errcode = '22023';
  end if;

  if p_customer_id is not null and not exists (select 1 from public.customers c where c.id = p_customer_id and c.business_id = p_business_id) then
    raise exception 'Cliente inválido neste estabelecimento.' using errcode = '22023';
  end if;

  perform 1 from public.businesses b where b.id = p_business_id for update;
  select coalesce(max(s.sale_number), 0) + 1 into v_sale_number from public.sales s where s.business_id = p_business_id;

  -- Cria o cabeçalho temporariamente com 0 e atualiza com o subtotal real apurado no servidor.
  insert into public.sales (
    business_id, sale_number, customer_id, status, subtotal_cents, discount_cents, total_cents,
    payment_method, notes, idempotency_key, created_by
  ) values (
    p_business_id, v_sale_number, p_customer_id, 'completed', 0, v_discount, 0,
    p_payment_method, nullif(trim(coalesce(p_notes, '')), ''), v_key, v_user_id
  )
  returning id into v_sale_id;

  perform set_config('brevio.allow_stock_mutation', 'on', true);

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_idx := v_idx + 1;
    v_qty := round((v_item ->> 'quantity')::numeric, 3);
    if v_qty is null or v_qty <= 0 then
      raise exception 'Quantidade inválida no item %.', v_idx using errcode = '22023';
    end if;

    select * into v_product from public.products p
    where p.id = (v_item ->> 'productId')::uuid and p.business_id = p_business_id and p.is_active = true
    for update;
    if v_product.id is null then
      raise exception 'Produto inválido ou inativo no item %.', v_idx using errcode = 'P0002';
    end if;

    v_variant_id := nullif(trim(coalesce(v_item ->> 'variantId', '')), '')::uuid;
    v_unit_price := v_product.price_cents;

    if v_variant_id is not null then
      select * into v_variant from public.product_variants v
      where v.id = v_variant_id and v.product_id = v_product.id and v.business_id = p_business_id and v.is_active = true
      for update;
      if v_variant.id is null then
        raise exception 'Variação inválida no item %.', v_idx using errcode = 'P0002';
      end if;
      v_unit_price := coalesce(v_variant.price_override_cents, v_product.price_cents);

      if v_product.track_inventory then
        if v_variant.stock_quantity < v_qty then
          raise exception 'Estoque insuficiente para "% - %". Saldo: %.', v_product.name, v_variant.label, v_variant.stock_quantity using errcode = '23514';
        end if;
        insert into public.inventory_movements (
          business_id, product_id, variant_id, movement_type, quantity,
          previous_balance, new_balance, reason, idempotency_key,
          reference_type, reference_id, created_by
        ) values (
          p_business_id, v_product.id, v_variant.id, 'out', v_qty,
          v_variant.stock_quantity, v_variant.stock_quantity - v_qty,
          'Venda #' || v_sale_number, v_key || '-i' || v_idx,
          'sale', v_sale_id, v_user_id
        );
        update public.product_variants set stock_quantity = stock_quantity - v_qty where id = v_variant.id;
      end if;
    elsif v_product.track_inventory then
      if v_product.stock_quantity < v_qty then
        raise exception 'Estoque insuficiente para "%". Saldo: %.', v_product.name, v_product.stock_quantity using errcode = '23514';
      end if;
      insert into public.inventory_movements (
        business_id, product_id, movement_type, quantity,
        previous_balance, new_balance, reason, idempotency_key,
        reference_type, reference_id, created_by
      ) values (
        p_business_id, v_product.id, 'out', v_qty,
        v_product.stock_quantity, v_product.stock_quantity - v_qty,
        'Venda #' || v_sale_number, v_key || '-i' || v_idx,
        'sale', v_sale_id, v_user_id
      );
      update public.products set stock_quantity = stock_quantity - v_qty where id = v_product.id;
    end if;

    v_line_total := round(v_unit_price * v_qty)::integer;
    v_subtotal := v_subtotal + v_line_total;

    insert into public.sale_items (
      business_id, sale_id, product_id, variant_id, product_name,
      variant_label, quantity, unit_price_cents, line_total_cents
    ) values (
      p_business_id, v_sale_id, v_product.id, v_variant_id, v_product.name,
      case when v_variant_id is not null then v_variant.label else null end,
      v_qty, v_unit_price, v_line_total
    );
  end loop;

  perform set_config('brevio.allow_stock_mutation', 'off', true);

  if v_discount > v_subtotal then
    raise exception 'O desconto não pode ultrapassar o subtotal da venda.' using errcode = '22023';
  end if;

  v_total := v_subtotal - v_discount;

  update public.sales
  set subtotal_cents = v_subtotal,
      discount_cents = v_discount,
      total_cents = v_total
  where id = v_sale_id;

  insert into public.transactions (business_id, customer_id, type, category, description, amount_cents, occurred_at, created_by)
  values (p_business_id, p_customer_id, 'income', 'venda', 'Venda #' || v_sale_number, v_total, timezone('utc', now()), v_user_id);

  insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
  values (p_business_id, v_user_id, 'sale_completed', 'sales', v_sale_id, jsonb_build_object('sale_number', v_sale_number, 'total_cents', v_total, 'payment_method', p_payment_method));

  return v_sale_id;
end;
$$;

revoke all on function public.create_sale_atomic(uuid, uuid, public.payment_method, integer, text, jsonb, text) from public, anon;
grant execute on function public.create_sale_atomic(uuid, uuid, public.payment_method, integer, text, jsonb, text) to authenticated;

create or replace function public.cancel_sale_atomic(
  p_business_id uuid,
  p_sale_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_sale public.sales%rowtype;
  v_item record;
  v_product public.products%rowtype;
  v_variant public.product_variants%rowtype;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.' using errcode = '42501'; end if;
  if not public.has_business_role(p_business_id, array['owner', 'manager']::public.business_role[]) then
    raise exception 'Apenas proprietários e gerentes podem cancelar vendas.' using errcode = '42501';
  end if;
  if char_length(v_reason) < 3 then
    raise exception 'Informe o motivo do cancelamento (mínimo 3 caracteres).' using errcode = '22023';
  end if;

  select * into v_sale from public.sales s
  where s.id = p_sale_id and s.business_id = p_business_id for update;
  if v_sale.id is null then raise exception 'Venda não encontrada.' using errcode = 'P0002'; end if;
  if v_sale.status = 'canceled' then return; end if;

  perform set_config('brevio.allow_stock_mutation', 'on', true);

  for v_item in
    select * from public.sale_items si
    where si.sale_id = p_sale_id and si.business_id = p_business_id
  loop
    select * into v_product from public.products p where p.id = v_item.product_id and p.business_id = p_business_id for update;
    if v_product.track_inventory then
      if v_item.variant_id is not null then
        select * into v_variant from public.product_variants v where v.id = v_item.variant_id and v.business_id = p_business_id for update;
        insert into public.inventory_movements (
          business_id, product_id, variant_id, movement_type, quantity,
          previous_balance, new_balance, reason, idempotency_key,
          reference_type, reference_id, created_by
        ) values (
          p_business_id, v_product.id, v_variant.id, 'in', v_item.quantity,
          v_variant.stock_quantity, v_variant.stock_quantity + v_item.quantity,
          'Cancelamento Venda #' || v_sale.sale_number, 'cancel-' || p_sale_id || '-' || v_item.id,
          'sale_cancel', p_sale_id, v_user_id
        );
        update public.product_variants set stock_quantity = stock_quantity + v_item.quantity where id = v_variant.id;
      else
        insert into public.inventory_movements (
          business_id, product_id, movement_type, quantity,
          previous_balance, new_balance, reason, idempotency_key,
          reference_type, reference_id, created_by
        ) values (
          p_business_id, v_product.id, 'in', v_item.quantity,
          v_product.stock_quantity, v_product.stock_quantity + v_item.quantity,
          'Cancelamento Venda #' || v_sale.sale_number, 'cancel-' || p_sale_id || '-' || v_item.id,
          'sale_cancel', p_sale_id, v_user_id
        );
        update public.products set stock_quantity = stock_quantity + v_item.quantity where id = v_product.id;
      end if;
    end if;
  end loop;

  perform set_config('brevio.allow_stock_mutation', 'off', true);

  update public.sales
  set status = 'canceled',
      canceled_at = timezone('utc', now()),
      canceled_by = v_user_id,
      canceled_reason = v_reason
  where id = p_sale_id;

  if v_sale.total_cents > 0 then
    insert into public.transactions (business_id, customer_id, type, category, description, amount_cents, occurred_at, created_by)
    values (p_business_id, v_sale.customer_id, 'expense', 'estorno_venda', 'Estorno Venda #' || v_sale.sale_number, v_sale.total_cents, timezone('utc', now()), v_user_id);
  end if;

  insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
  values (p_business_id, v_user_id, 'sale_canceled', 'sales', p_sale_id, jsonb_build_object('sale_number', v_sale.sale_number));
end;
$$;

revoke all on function public.cancel_sale_atomic(uuid, uuid, text) from public, anon;
grant execute on function public.cancel_sale_atomic(uuid, uuid, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 12. RPCs ATÔMICAS — ORDENS DE SERVIÇO (OFICINAS MECÂNICAS)
-- ----------------------------------------------------------------------------
create or replace function public.create_work_order_atomic(
  p_business_id uuid,
  p_customer_id uuid,
  p_vehicle_id uuid,
  p_professional_id uuid default null,
  p_reported_issue text default '',
  p_estimated_delivery_at timestamptz default null,
  p_discount_cents integer default 0,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_wo_id uuid;
  v_number integer;
  v_issue text := trim(coalesce(p_reported_issue, ''));
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.' using errcode = '42501'; end if;
  if not public.is_business_member(p_business_id) then raise exception 'Acesso negado.' using errcode = '42501'; end if;
  if char_length(v_issue) < 3 then raise exception 'Descreva o problema informado (mínimo 3 caracteres).' using errcode = '22023'; end if;

  if p_idempotency_key is not null and trim(p_idempotency_key) <> '' then
    select w.id into v_wo_id from public.work_orders w
    where w.business_id = p_business_id and w.idempotency_key = trim(p_idempotency_key) limit 1;
    if v_wo_id is not null then return v_wo_id; end if;
  end if;

  if not exists (select 1 from public.customer_vehicles v where v.id = p_vehicle_id and v.customer_id = p_customer_id and v.business_id = p_business_id) then
    raise exception 'Veículo não pertence ao cliente selecionado neste estabelecimento.' using errcode = '22023';
  end if;

  perform 1 from public.businesses b where b.id = p_business_id for update;
  select coalesce(max(w.order_number), 0) + 1 into v_number from public.work_orders w where w.business_id = p_business_id;

  insert into public.work_orders (
    business_id, order_number, customer_id, vehicle_id, professional_id,
    status, reported_issue, estimated_delivery_at, discount_cents, idempotency_key, created_by
  ) values (
    p_business_id, v_number, p_customer_id, p_vehicle_id, p_professional_id,
    'open', v_issue, p_estimated_delivery_at, greatest(0, coalesce(p_discount_cents, 0)),
    nullif(trim(coalesce(p_idempotency_key, '')), ''), v_user_id
  )
  returning id into v_wo_id;

  insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
  values (p_business_id, v_user_id, 'work_order_created', 'work_orders', v_wo_id, jsonb_build_object('order_number', v_number));

  return v_wo_id;
end;
$$;

revoke all on function public.create_work_order_atomic(uuid, uuid, uuid, uuid, text, timestamptz, integer, text) from public, anon;
grant execute on function public.create_work_order_atomic(uuid, uuid, uuid, uuid, text, timestamptz, integer, text) to authenticated;

create or replace function public.add_work_order_item_atomic(
  p_business_id uuid,
  p_work_order_id uuid,
  p_item_type text,
  p_service_id uuid default null,
  p_product_id uuid default null,
  p_quantity numeric(12, 3) default 1,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_wo public.work_orders%rowtype;
  v_svc public.services%rowtype;
  v_prod public.products%rowtype;
  v_item_id uuid;
  v_qty numeric(12, 3) := round(coalesce(p_quantity, 1), 3);
  v_unit integer;
  v_line integer;
  v_desc text;
  v_deducted boolean := false;
  v_services_total integer;
  v_parts_total integer;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.' using errcode = '42501'; end if;
  if not public.is_business_member(p_business_id) then raise exception 'Acesso negado.' using errcode = '42501'; end if;
  if v_qty <= 0 then raise exception 'Quantidade deve ser maior que zero.' using errcode = '22023'; end if;

  select * into v_wo from public.work_orders w where w.id = p_work_order_id and w.business_id = p_business_id for update;
  if v_wo.id is null then raise exception 'Ordem de serviço não encontrada.' using errcode = 'P0002'; end if;
  if v_wo.status in ('completed', 'delivered', 'canceled') then
    raise exception 'Não é permitido alterar itens de uma ordem concluída, entregue ou cancelada.' using errcode = '22023';
  end if;

  if p_item_type = 'service' then
    select * into v_svc from public.services s where s.id = p_service_id and s.business_id = p_business_id and s.is_active = true;
    if v_svc.id is null then raise exception 'Serviço inválido.' using errcode = 'P0002'; end if;
    v_unit := v_svc.price_cents;
    v_desc := coalesce(nullif(trim(coalesce(p_description, '')), ''), v_svc.name);
    v_line := round(v_unit * v_qty)::integer;

    insert into public.work_order_items (
      business_id, work_order_id, item_type, service_id, description, quantity, unit_price_cents, line_total_cents, stock_deducted
    ) values (
      p_business_id, p_work_order_id, 'service', v_svc.id, v_desc, v_qty, v_unit, v_line, false
    ) returning id into v_item_id;
  elsif p_item_type = 'part' then
    select * into v_prod from public.products p where p.id = p_product_id and p.business_id = p_business_id and p.is_active = true for update;
    if v_prod.id is null then raise exception 'Peça/produto inválido.' using errcode = 'P0002'; end if;
    v_unit := v_prod.price_cents;
    v_desc := coalesce(nullif(trim(coalesce(p_description, '')), ''), v_prod.name);
    v_line := round(v_unit * v_qty)::integer;

    insert into public.work_order_items (
      business_id, work_order_id, item_type, product_id, description, quantity, unit_price_cents, line_total_cents, stock_deducted
    ) values (
      p_business_id, p_work_order_id, 'part', v_prod.id, v_desc, v_qty, v_unit, v_line, false
    ) returning id into v_item_id;

    -- Se a ordem já está em execução, consome a peça atomicamente do estoque.
    if v_wo.status = 'in_progress' and v_prod.track_inventory then
      if v_prod.stock_quantity < v_qty then
        raise exception 'Estoque insuficiente para "%". Saldo: %.', v_prod.name, v_prod.stock_quantity using errcode = '23514';
      end if;
      perform set_config('brevio.allow_stock_mutation', 'on', true);
      insert into public.inventory_movements (
        business_id, product_id, movement_type, quantity, previous_balance, new_balance,
        reason, idempotency_key, reference_type, reference_id, created_by
      ) values (
        p_business_id, v_prod.id, 'out', v_qty, v_prod.stock_quantity, v_prod.stock_quantity - v_qty,
        'Consumo OS #' || v_wo.order_number, 'wo-' || v_item_id, 'work_order', p_work_order_id, v_user_id
      );
      update public.products set stock_quantity = stock_quantity - v_qty where id = v_prod.id;
      perform set_config('brevio.allow_stock_mutation', 'off', true);
      v_deducted := true;
      update public.work_order_items set stock_deducted = v_deducted where id = v_item_id;
    end if;
  else
    raise exception 'Tipo de item inválido.' using errcode = '22023';
  end if;

  select
    coalesce(sum(case when item_type = 'service' then line_total_cents else 0 end), 0),
    coalesce(sum(case when item_type = 'part' then line_total_cents else 0 end), 0)
  into v_services_total, v_parts_total
  from public.work_order_items
  where work_order_id = p_work_order_id and business_id = p_business_id;

  update public.work_orders
  set services_total_cents = v_services_total,
      parts_total_cents = v_parts_total,
      total_cents = greatest(0, v_services_total + v_parts_total - discount_cents)
  where id = p_work_order_id;

  return v_item_id;
end;
$$;

revoke all on function public.add_work_order_item_atomic(uuid, uuid, text, uuid, uuid, numeric, text) from public, anon;
grant execute on function public.add_work_order_item_atomic(uuid, uuid, text, uuid, uuid, numeric, text) to authenticated;

create or replace function public.remove_work_order_item_atomic(
  p_business_id uuid,
  p_work_order_id uuid,
  p_item_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_wo public.work_orders%rowtype;
  v_item public.work_order_items%rowtype;
  v_prod public.products%rowtype;
  v_services_total integer;
  v_parts_total integer;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.' using errcode = '42501'; end if;
  if not public.is_business_member(p_business_id) then raise exception 'Acesso negado.' using errcode = '42501'; end if;

  select * into v_wo from public.work_orders w where w.id = p_work_order_id and w.business_id = p_business_id for update;
  if v_wo.id is null then raise exception 'Ordem de serviço não encontrada.' using errcode = 'P0002'; end if;
  if v_wo.status in ('completed', 'delivered', 'canceled') then
    raise exception 'Não é permitido remover itens de uma ordem encerrada.' using errcode = '22023';
  end if;

  select * into v_item from public.work_order_items i
  where i.id = p_item_id and i.work_order_id = p_work_order_id and i.business_id = p_business_id;
  if v_item.id is null then raise exception 'Item não encontrado.' using errcode = 'P0002'; end if;

  if v_item.item_type = 'part' and v_item.stock_deducted then
    select * into v_prod from public.products p where p.id = v_item.product_id and p.business_id = p_business_id for update;
    if v_prod.track_inventory then
      perform set_config('brevio.allow_stock_mutation', 'on', true);
      insert into public.inventory_movements (
        business_id, product_id, movement_type, quantity, previous_balance, new_balance,
        reason, idempotency_key, reference_type, reference_id, created_by
      ) values (
        p_business_id, v_prod.id, 'in', v_item.quantity, v_prod.stock_quantity, v_prod.stock_quantity + v_item.quantity,
        'Estorno peça OS #' || v_wo.order_number, 'wo-rm-' || v_item.id, 'work_order_reversal', p_work_order_id, v_user_id
      );
      update public.products set stock_quantity = stock_quantity + v_item.quantity where id = v_prod.id;
      perform set_config('brevio.allow_stock_mutation', 'off', true);
    end if;
  end if;

  delete from public.work_order_items where id = p_item_id;

  select
    coalesce(sum(case when item_type = 'service' then line_total_cents else 0 end), 0),
    coalesce(sum(case when item_type = 'part' then line_total_cents else 0 end), 0)
  into v_services_total, v_parts_total
  from public.work_order_items where work_order_id = p_work_order_id;

  update public.work_orders
  set services_total_cents = v_services_total,
      parts_total_cents = v_parts_total,
      total_cents = greatest(0, v_services_total + v_parts_total - discount_cents)
  where id = p_work_order_id;
end;
$$;

revoke all on function public.remove_work_order_item_atomic(uuid, uuid, uuid) from public, anon;
grant execute on function public.remove_work_order_item_atomic(uuid, uuid, uuid) to authenticated;

create or replace function public.change_work_order_status(
  p_business_id uuid,
  p_work_order_id uuid,
  p_new_status public.work_order_status,
  p_reason text default null,
  p_payment_method public.payment_method default null,
  p_diagnosis_notes text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_wo public.work_orders%rowtype;
  v_item record;
  v_prod public.products%rowtype;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.' using errcode = '42501'; end if;
  if not public.is_business_member(p_business_id) then raise exception 'Acesso negado.' using errcode = '42501'; end if;

  select * into v_wo from public.work_orders w where w.id = p_work_order_id and w.business_id = p_business_id for update;
  if v_wo.id is null then raise exception 'Ordem de serviço não encontrada.' using errcode = 'P0002'; end if;
  if v_wo.status = p_new_status then return; end if;

  if v_wo.status in ('delivered', 'canceled') then
    raise exception 'Ordens entregues ou canceladas não podem ser alteradas.' using errcode = '22023';
  end if;

  if p_new_status = 'canceled' and not public.has_business_role(p_business_id, array['owner', 'manager']::public.business_role[]) then
    raise exception 'Apenas proprietários e gerentes podem cancelar ordens de serviço.' using errcode = '42501';
  end if;

  perform set_config('brevio.allow_stock_mutation', 'on', true);

  -- Consome peças pendentes ao iniciar execução ou concluir/entregar.
  if p_new_status in ('in_progress', 'completed', 'delivered') then
    for v_item in
      select * from public.work_order_items i
      where i.work_order_id = p_work_order_id and i.business_id = p_business_id
        and i.item_type = 'part' and i.stock_deducted = false
    loop
      select * into v_prod from public.products p where p.id = v_item.product_id and p.business_id = p_business_id for update;
      if v_prod.track_inventory then
        if v_prod.stock_quantity < v_item.quantity then
          raise exception 'Estoque insuficiente para peça "%". Saldo: %.', v_prod.name, v_prod.stock_quantity using errcode = '23514';
        end if;
        insert into public.inventory_movements (
          business_id, product_id, movement_type, quantity, previous_balance, new_balance,
          reason, idempotency_key, reference_type, reference_id, created_by
        ) values (
          p_business_id, v_prod.id, 'out', v_item.quantity, v_prod.stock_quantity, v_prod.stock_quantity - v_item.quantity,
          'Consumo OS #' || v_wo.order_number, 'wo-' || v_item.id, 'work_order', p_work_order_id, v_user_id
        );
        update public.products set stock_quantity = stock_quantity - v_item.quantity where id = v_prod.id;
      end if;
      update public.work_order_items set stock_deducted = true where id = v_item.id;
    end loop;
  end if;

  -- Estorna peças consumidas ao cancelar a ordem.
  if p_new_status = 'canceled' then
    for v_item in
      select * from public.work_order_items i
      where i.work_order_id = p_work_order_id and i.business_id = p_business_id
        and i.item_type = 'part' and i.stock_deducted = true
    loop
      select * into v_prod from public.products p where p.id = v_item.product_id and p.business_id = p_business_id for update;
      if v_prod.track_inventory then
        insert into public.inventory_movements (
          business_id, product_id, movement_type, quantity, previous_balance, new_balance,
          reason, idempotency_key, reference_type, reference_id, created_by
        ) values (
          p_business_id, v_prod.id, 'in', v_item.quantity, v_prod.stock_quantity, v_prod.stock_quantity + v_item.quantity,
          'Cancelamento OS #' || v_wo.order_number, 'wo-cancel-' || v_item.id, 'work_order_cancel', p_work_order_id, v_user_id
        );
        update public.products set stock_quantity = stock_quantity + v_item.quantity where id = v_prod.id;
      end if;
      update public.work_order_items set stock_deducted = false where id = v_item.id;
    end loop;
  end if;

  perform set_config('brevio.allow_stock_mutation', 'off', true);

  update public.work_orders
  set status = p_new_status,
      diagnosis_notes = coalesce(nullif(trim(coalesce(p_diagnosis_notes, '')), ''), diagnosis_notes),
      payment_method = case when p_new_status in ('completed', 'delivered') then coalesce(p_payment_method, payment_method) else payment_method end,
      completed_at = case when p_new_status = 'completed' and completed_at is null then timezone('utc', now()) else completed_at end,
      delivered_at = case when p_new_status = 'delivered' then timezone('utc', now()) else delivered_at end,
      canceled_at = case when p_new_status = 'canceled' then timezone('utc', now()) else canceled_at end,
      canceled_by = case when p_new_status = 'canceled' then v_user_id else canceled_by end,
      canceled_reason = case when p_new_status = 'canceled' then nullif(trim(coalesce(p_reason, '')), '') else canceled_reason end
  where id = p_work_order_id;

  -- Lança receita real uma única vez na primeira transição para completed/delivered.
  if p_new_status in ('completed', 'delivered') and v_wo.completed_at is null and v_wo.total_cents > 0 then
    insert into public.transactions (business_id, customer_id, type, category, description, amount_cents, occurred_at, created_by)
    values (p_business_id, v_wo.customer_id, 'income', 'ordem_servico', 'OS #' || v_wo.order_number, v_wo.total_cents, timezone('utc', now()), v_user_id);
  elsif p_new_status = 'canceled' and v_wo.completed_at is not null and v_wo.total_cents > 0 then
    insert into public.transactions (business_id, customer_id, type, category, description, amount_cents, occurred_at, created_by)
    values (p_business_id, v_wo.customer_id, 'expense', 'estorno_os', 'Estorno OS #' || v_wo.order_number, v_wo.total_cents, timezone('utc', now()), v_user_id);
  end if;

  insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
  values (p_business_id, v_user_id, 'work_order_status_changed', 'work_orders', p_work_order_id, jsonb_build_object('from', v_wo.status, 'to', p_new_status));
end;
$$;

revoke all on function public.change_work_order_status(uuid, uuid, public.work_order_status, text, public.payment_method, text) from public, anon;
grant execute on function public.change_work_order_status(uuid, uuid, public.work_order_status, text, public.payment_method, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 13. RPCs ATÔMICAS — PEDIDOS, MESAS E COZINHA (ALIMENTAÇÃO)
-- ----------------------------------------------------------------------------
create or replace function public.create_food_order_atomic(
  p_business_id uuid,
  p_mode public.food_order_mode,
  p_customer_id uuid default null,
  p_table_id uuid default null,
  p_payment_method public.payment_method default null,
  p_discount_cents integer default 0,
  p_notes text default null,
  p_items jsonb default '[]'::jsonb,
  p_idempotency_key text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_key text := trim(coalesce(p_idempotency_key, ''));
  v_order_id uuid;
  v_number integer;
  v_discount integer := greatest(0, coalesce(p_discount_cents, 0));
  v_subtotal integer := 0;
  v_item jsonb;
  v_mod_id text;
  v_mod public.product_modifiers%rowtype;
  v_mod_list jsonb;
  v_mod_total integer;
  v_prod public.products%rowtype;
  v_qty numeric(12, 3);
  v_line integer;
  v_idx integer := 0;
  v_deducted boolean;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.' using errcode = '42501'; end if;
  if not public.is_business_member(p_business_id) then raise exception 'Acesso negado.' using errcode = '42501'; end if;
  if char_length(v_key) < 8 then raise exception 'Chave de idempotência inválida.' using errcode = '22023'; end if;
  if v_discount > 0 and not public.has_business_role(p_business_id, array['owner', 'manager']::public.business_role[]) then
    raise exception 'Apenas proprietários e gerentes podem aplicar descontos.' using errcode = '42501';
  end if;

  select o.id into v_order_id from public.food_orders o
  where o.business_id = p_business_id and o.idempotency_key = v_key limit 1;
  if v_order_id is not null then return v_order_id; end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Adicione pelo menos um item ao pedido.' using errcode = '22023';
  end if;

  if p_customer_id is not null and not exists (select 1 from public.customers c where c.id = p_customer_id and c.business_id = p_business_id) then
    raise exception 'Cliente inválido neste estabelecimento.' using errcode = '22023';
  end if;

  if p_mode = 'dine_in' and p_table_id is not null then
    perform 1 from public.dining_tables t where t.id = p_table_id and t.business_id = p_business_id and t.is_active = true for update;
    if not found then raise exception 'Mesa inválida neste estabelecimento.' using errcode = 'P0002'; end if;
  end if;

  perform 1 from public.businesses b where b.id = p_business_id for update;
  select coalesce(max(o.order_number), 0) + 1 into v_number from public.food_orders o where o.business_id = p_business_id;

  insert into public.food_orders (
    business_id, order_number, mode, status, customer_id, table_id,
    subtotal_cents, discount_cents, total_cents, payment_method, notes, idempotency_key, created_by
  ) values (
    p_business_id, v_number, p_mode, 'received', p_customer_id, case when p_mode = 'dine_in' then p_table_id else null end,
    0, v_discount, 0, p_payment_method, nullif(trim(coalesce(p_notes, '')), ''), v_key, v_user_id
  )
  returning id into v_order_id;

  perform set_config('brevio.allow_stock_mutation', 'on', true);

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_idx := v_idx + 1;
    v_qty := round((v_item ->> 'quantity')::numeric, 3);
    if v_qty is null or v_qty <= 0 then
      raise exception 'Quantidade inválida no item %.', v_idx using errcode = '22023';
    end if;

    select * into v_prod from public.products p
    where p.id = (v_item ->> 'productId')::uuid and p.business_id = p_business_id and p.is_active = true for update;
    if v_prod.id is null then raise exception 'Item do cardápio inválido no item %.', v_idx using errcode = 'P0002'; end if;

    v_mod_list := '[]'::jsonb;
    v_mod_total := 0;
    if jsonb_typeof(v_item -> 'modifierIds') = 'array' then
      for v_mod_id in select jsonb_array_elements_text(v_item -> 'modifierIds')
      loop
        select * into v_mod from public.product_modifiers pm
        where pm.id = v_mod_id::uuid and pm.business_id = p_business_id and pm.is_active = true;
        if found then
          v_mod_total := v_mod_total + v_mod.price_cents;
          v_mod_list := v_mod_list || jsonb_build_object(
            'id', v_mod.id,
            'name', v_mod.name,
            'type', v_mod.modifier_type,
            'priceCents', v_mod.price_cents
          );
        end if;
      end loop;
    end if;

    v_deducted := false;
    if v_prod.track_inventory then
      if v_prod.stock_quantity < v_qty then
        raise exception 'Estoque insuficiente para "%". Saldo: %.', v_prod.name, v_prod.stock_quantity using errcode = '23514';
      end if;
      insert into public.inventory_movements (
        business_id, product_id, movement_type, quantity, previous_balance, new_balance,
        reason, idempotency_key, reference_type, reference_id, created_by
      ) values (
        p_business_id, v_prod.id, 'out', v_qty, v_prod.stock_quantity, v_prod.stock_quantity - v_qty,
        'Pedido #' || v_number, v_key || '-i' || v_idx, 'food_order', v_order_id, v_user_id
      );
      update public.products set stock_quantity = stock_quantity - v_qty where id = v_prod.id;
      v_deducted := true;
    end if;

    v_line := round((v_prod.price_cents + v_mod_total) * v_qty)::integer;
    v_subtotal := v_subtotal + v_line;

    insert into public.food_order_items (
      business_id, food_order_id, product_id, product_name, quantity,
      unit_price_cents, modifiers_json, modifiers_total_cents, line_total_cents, notes, stock_deducted
    ) values (
      p_business_id, v_order_id, v_prod.id, v_prod.name, v_qty,
      v_prod.price_cents, v_mod_list, v_mod_total, v_line,
      nullif(trim(coalesce(v_item ->> 'notes', '')), ''), v_deducted
    );
  end loop;

  perform set_config('brevio.allow_stock_mutation', 'off', true);

  if v_discount > v_subtotal then
    raise exception 'Desconto maior que o subtotal do pedido.' using errcode = '22023';
  end if;

  update public.food_orders
  set subtotal_cents = v_subtotal,
      total_cents = v_subtotal - v_discount
  where id = v_order_id;

  if p_mode = 'dine_in' and p_table_id is not null then
    update public.dining_tables set status = 'occupied' where id = p_table_id and business_id = p_business_id;
  end if;

  insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
  values (p_business_id, v_user_id, 'food_order_created', 'food_orders', v_order_id, jsonb_build_object('order_number', v_number, 'mode', p_mode, 'total_cents', v_subtotal - v_discount));

  return v_order_id;
end;
$$;

revoke all on function public.create_food_order_atomic(uuid, public.food_order_mode, uuid, uuid, public.payment_method, integer, text, jsonb, text) from public, anon;
grant execute on function public.create_food_order_atomic(uuid, public.food_order_mode, uuid, uuid, public.payment_method, integer, text, jsonb, text) to authenticated;

create or replace function public.change_food_order_status(
  p_business_id uuid,
  p_order_id uuid,
  p_new_status public.food_order_status,
  p_reason text default null,
  p_payment_method public.payment_method default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_order public.food_orders%rowtype;
  v_item record;
  v_prod public.products%rowtype;
  v_other_active integer;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.' using errcode = '42501'; end if;
  if not public.is_business_member(p_business_id) then raise exception 'Acesso negado.' using errcode = '42501'; end if;

  select * into v_order from public.food_orders o where o.id = p_order_id and o.business_id = p_business_id for update;
  if v_order.id is null then raise exception 'Pedido não encontrado.' using errcode = 'P0002'; end if;
  if v_order.status = p_new_status then return; end if;

  if v_order.status in ('completed', 'canceled') then
    raise exception 'Este pedido já está encerrado.' using errcode = '22023';
  end if;

  if p_new_status = 'canceled' and not public.has_business_role(p_business_id, array['owner', 'manager']::public.business_role[]) then
    raise exception 'Apenas proprietários e gerentes podem cancelar pedidos.' using errcode = '42501';
  end if;

  if p_new_status = 'canceled' then
    perform set_config('brevio.allow_stock_mutation', 'on', true);
    for v_item in
      select * from public.food_order_items fi
      where fi.food_order_id = p_order_id and fi.business_id = p_business_id and fi.stock_deducted = true
    loop
      select * into v_prod from public.products p where p.id = v_item.product_id and p.business_id = p_business_id for update;
      if v_prod.track_inventory then
        insert into public.inventory_movements (
          business_id, product_id, movement_type, quantity, previous_balance, new_balance,
          reason, idempotency_key, reference_type, reference_id, created_by
        ) values (
          p_business_id, v_prod.id, 'in', v_item.quantity, v_prod.stock_quantity, v_prod.stock_quantity + v_item.quantity,
          'Cancelamento Pedido #' || v_order.order_number, 'fo-cancel-' || v_item.id, 'food_order_cancel', p_order_id, v_user_id
        );
        update public.products set stock_quantity = stock_quantity + v_item.quantity where id = v_prod.id;
      end if;
      update public.food_order_items set stock_deducted = false where id = v_item.id;
    end loop;
    perform set_config('brevio.allow_stock_mutation', 'off', true);
  end if;

  update public.food_orders
  set status = p_new_status,
      payment_method = case when p_new_status = 'completed' then coalesce(p_payment_method, payment_method) else payment_method end,
      started_preparing_at = case when p_new_status = 'preparing' and started_preparing_at is null then timezone('utc', now()) else started_preparing_at end,
      ready_at = case when p_new_status = 'ready' and ready_at is null then timezone('utc', now()) else ready_at end,
      completed_at = case when p_new_status = 'completed' then timezone('utc', now()) else completed_at end,
      canceled_at = case when p_new_status = 'canceled' then timezone('utc', now()) else canceled_at end,
      canceled_by = case when p_new_status = 'canceled' then v_user_id else canceled_by end,
      canceled_reason = case when p_new_status = 'canceled' then nullif(trim(coalesce(p_reason, '')), '') else canceled_reason end
  where id = p_order_id;

  if p_new_status in ('completed', 'canceled') and v_order.table_id is not null then
    select count(*) into v_other_active from public.food_orders o
    where o.business_id = p_business_id and o.table_id = v_order.table_id
      and o.id <> p_order_id and o.status not in ('completed', 'canceled');
    if v_other_active = 0 then
      update public.dining_tables set status = 'available' where id = v_order.table_id and business_id = p_business_id;
    end if;
  end if;

  if p_new_status = 'completed' and v_order.total_cents > 0 then
    insert into public.transactions (business_id, customer_id, type, category, description, amount_cents, occurred_at, created_by)
    values (p_business_id, v_order.customer_id, 'income', 'pedido', 'Pedido #' || v_order.order_number, v_order.total_cents, timezone('utc', now()), v_user_id);
  end if;

  insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
  values (p_business_id, v_user_id, 'food_order_status_changed', 'food_orders', p_order_id, jsonb_build_object('from', v_order.status, 'to', p_new_status));
end;
$$;

revoke all on function public.change_food_order_status(uuid, uuid, public.food_order_status, text, public.payment_method) from public, anon;
grant execute on function public.change_food_order_status(uuid, uuid, public.food_order_status, text, public.payment_method) to authenticated;

-- ----------------------------------------------------------------------------
-- 14. RPC AGREGADA DE DASHBOARD (ETAPA F4 — ZERO DADOS FICTÍCIOS)
-- ----------------------------------------------------------------------------
create or replace function public.get_business_dashboard_summary(
  p_business_id uuid,
  p_start_date date,
  p_end_date date,
  p_timezone text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_tz text;
  v_segment_slug text;
  v_start_utc timestamptz;
  v_end_utc timestamptz;
  v_today_start timestamptz;
  v_today_end timestamptz;
  v_result jsonb;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.' using errcode = '42501'; end if;
  if not public.is_business_member(p_business_id) then raise exception 'Acesso negado ao painel deste estabelecimento.' using errcode = '42501'; end if;
  if p_start_date is null or p_end_date is null or p_end_date < p_start_date then
    raise exception 'Período inválido para consulta do painel.' using errcode = '22023';
  end if;
  if (p_end_date - p_start_date) > 366 then
    raise exception 'Selecione um intervalo de até 366 dias.' using errcode = '22023';
  end if;

  select s.slug, coalesce(nullif(trim(p_timezone), ''), nullif(trim(b.timezone), ''), 'America/Sao_Paulo')
  into v_segment_slug, v_tz
  from public.businesses b
  join public.segments s on s.id = b.segment_id
  where b.id = p_business_id;

  v_start_utc := (p_start_date::timestamp at time zone v_tz);
  v_end_utc := ((p_end_date + 1)::timestamp at time zone v_tz);
  v_today_start := (((timezone(v_tz, now()))::date)::timestamp at time zone v_tz);
  v_today_end := ((((timezone(v_tz, now()))::date + 1)::timestamp) at time zone v_tz);

  select jsonb_build_object(
    'segmentSlug', v_segment_slug,
    'timezone', v_tz,
    'period', jsonb_build_object(
      'startDate', p_start_date,
      'endDate', p_end_date
    ),
    'counts', jsonb_build_object(
      'activeCustomers', (select count(*) from public.customers c where c.business_id = p_business_id and c.is_active = true),
      'activeServices', (select count(*) from public.services s where s.business_id = p_business_id and s.is_active = true),
      'activeProducts', (select count(*) from public.products p where p.business_id = p_business_id and p.is_active = true),
      'trackedProducts', (select count(*) from public.products p where p.business_id = p_business_id and p.is_active = true and p.track_inventory = true),
      'lowStockProducts', (select count(*) from public.products p where p.business_id = p_business_id and p.is_active = true and p.track_inventory = true and p.stock_quantity <= p.min_stock_quantity),
      'outOfStockProducts', (select count(*) from public.products p where p.business_id = p_business_id and p.is_active = true and p.track_inventory = true and p.stock_quantity = 0)
    ),
    'financial', (
      select jsonb_build_object(
        'revenueCents', coalesce(sum(case when t.type = 'income' then t.amount_cents else 0 end), 0),
        'expensesCents', coalesce(sum(case when t.type = 'expense' then t.amount_cents else 0 end), 0),
        'netCents', coalesce(sum(case when t.type = 'income' then t.amount_cents else -t.amount_cents end), 0),
        'transactionCount', count(*)
      )
      from public.transactions t
      where t.business_id = p_business_id and t.occurred_at >= v_start_utc and t.occurred_at < v_end_utc
    ),
    'revenueByDay', coalesce((
      select jsonb_agg(jsonb_build_object('date', d.day, 'revenueCents', d.rev, 'expensesCents', d.exp) order by d.day)
      from (
        select
          (t.occurred_at at time zone v_tz)::date as day,
          coalesce(sum(case when t.type = 'income' then t.amount_cents else 0 end), 0) as rev,
          coalesce(sum(case when t.type = 'expense' then t.amount_cents else 0 end), 0) as exp
        from public.transactions t
        where t.business_id = p_business_id and t.occurred_at >= v_start_utc and t.occurred_at < v_end_utc
        group by 1
      ) d
    ), '[]'::jsonb),
    'inventoryMovements', (
      select jsonb_build_object(
        'inCount', count(*) filter (where m.movement_type = 'in'),
        'outCount', count(*) filter (where m.movement_type = 'out'),
        'adjustmentCount', count(*) filter (where m.movement_type = 'adjustment')
      )
      from public.inventory_movements m
      where m.business_id = p_business_id and m.created_at >= v_start_utc and m.created_at < v_end_utc
    ),
    'appointments', (
      select jsonb_build_object(
        'total', count(*),
        'todayCount', (select count(*) from public.appointments a2 where a2.business_id = p_business_id and a2.starts_at >= v_today_start and a2.starts_at < v_today_end and a2.status <> 'canceled'),
        'scheduled', count(*) filter (where a.status = 'scheduled'),
        'confirmed', count(*) filter (where a.status = 'confirmed'),
        'inProgress', count(*) filter (where a.status = 'in_progress'),
        'completed', count(*) filter (where a.status = 'completed'),
        'canceled', count(*) filter (where a.status = 'canceled'),
        'noShow', count(*) filter (where a.status = 'no_show'),
        'vehiclesServed', count(distinct a.vehicle_id) filter (where a.status = 'completed' and a.vehicle_id is not null),
        'revenueCents', coalesce(sum(case when a.status = 'completed' then a.total_cents else 0 end), 0),
        'topServices', coalesce((
          select jsonb_agg(jsonb_build_object('name', ts.service_name, 'quantity', ts.qty, 'revenueCents', ts.rev) order by ts.qty desc, ts.rev desc)
          from (
            select ai.service_name, count(*) as qty, sum(ai.price_cents) as rev
            from public.appointment_items ai
            join public.appointments ap on ap.id = ai.appointment_id and ap.business_id = ai.business_id
            where ai.business_id = p_business_id and ap.status = 'completed'
              and ap.starts_at >= v_start_utc and ap.starts_at < v_end_utc
            group by ai.service_name
            order by qty desc, rev desc
            limit 5
          ) ts
        ), '[]'::jsonb)
      )
      from public.appointments a
      where a.business_id = p_business_id and a.starts_at >= v_start_utc and a.starts_at < v_end_utc
    ),
    'sales', (
      select jsonb_build_object(
        'count', count(*) filter (where s.status = 'completed'),
        'canceledCount', count(*) filter (where s.status = 'canceled'),
        'revenueCents', coalesce(sum(case when s.status = 'completed' then s.total_cents else 0 end), 0),
        'itemsSold', coalesce((
          select sum(si.quantity) from public.sale_items si
          join public.sales s2 on s2.id = si.sale_id and s2.business_id = si.business_id
          where si.business_id = p_business_id and s2.status = 'completed'
            and s2.created_at >= v_start_utc and s2.created_at < v_end_utc
        ), 0),
        'topProducts', coalesce((
          select jsonb_agg(jsonb_build_object('name', tp.product_name, 'quantity', tp.qty, 'revenueCents', tp.rev) order by tp.qty desc, tp.rev desc)
          from (
            select si.product_name, sum(si.quantity) as qty, sum(si.line_total_cents) as rev
            from public.sale_items si
            join public.sales s2 on s2.id = si.sale_id and s2.business_id = si.business_id
            where si.business_id = p_business_id and s2.status = 'completed'
              and s2.created_at >= v_start_utc and s2.created_at < v_end_utc
            group by si.product_name
            order by qty desc, rev desc
            limit 5
          ) tp
        ), '[]'::jsonb),
        'topCategories', coalesce((
          select jsonb_agg(jsonb_build_object('name', tc.cat_name, 'quantity', tc.qty, 'revenueCents', tc.rev) order by tc.rev desc)
          from (
            select coalesce(cc.name, 'Sem categoria') as cat_name, sum(si.quantity) as qty, sum(si.line_total_cents) as rev
            from public.sale_items si
            join public.sales s2 on s2.id = si.sale_id and s2.business_id = si.business_id
            join public.products pr on pr.id = si.product_id and pr.business_id = si.business_id
            left join public.catalog_categories cc on cc.id = pr.category_id and cc.business_id = pr.business_id
            where si.business_id = p_business_id and s2.status = 'completed'
              and s2.created_at >= v_start_utc and s2.created_at < v_end_utc
            group by 1
            order by rev desc
            limit 5
          ) tc
        ), '[]'::jsonb)
      )
      from public.sales s
      where s.business_id = p_business_id and s.created_at >= v_start_utc and s.created_at < v_end_utc
    ),
    'workOrders', (
      select jsonb_build_object(
        'openCount', count(*) filter (where w.status = 'open'),
        'evaluatingCount', count(*) filter (where w.status = 'evaluating'),
        'awaitingApprovalCount', count(*) filter (where w.status = 'awaiting_approval'),
        'awaitingPartsCount', count(*) filter (where w.status = 'awaiting_parts'),
        'inProgressCount', count(*) filter (where w.status = 'in_progress'),
        'completedCount', count(*) filter (where w.status = 'completed'),
        'deliveredCount', count(*) filter (where w.status = 'delivered'),
        'canceledCount', count(*) filter (where w.status = 'canceled'),
        'vehiclesInService', (
          select count(distinct w2.vehicle_id) from public.work_orders w2
          where w2.business_id = p_business_id and w2.status not in ('completed', 'delivered', 'canceled')
        ),
        'partsUsedQty', coalesce((
          select sum(wi.quantity) from public.work_order_items wi
          join public.work_orders w3 on w3.id = wi.work_order_id and w3.business_id = wi.business_id
          where wi.business_id = p_business_id and wi.item_type = 'part'
            and w3.status in ('in_progress', 'completed', 'delivered')
            and w3.created_at >= v_start_utc and w3.created_at < v_end_utc
        ), 0),
        'revenueCents', coalesce(sum(case when w.status in ('completed', 'delivered') then w.total_cents else 0 end), 0)
      )
      from public.work_orders w
      where w.business_id = p_business_id and w.created_at >= v_start_utc and w.created_at < v_end_utc
    ),
    'foodOrders', (
      select jsonb_build_object(
        'total', count(*),
        'receivedCount', count(*) filter (where fo.status = 'received'),
        'confirmedCount', count(*) filter (where fo.status = 'confirmed'),
        'preparingCount', count(*) filter (where fo.status = 'preparing'),
        'readyCount', count(*) filter (where fo.status = 'ready'),
        'outForDeliveryCount', count(*) filter (where fo.status = 'out_for_delivery'),
        'completedCount', count(*) filter (where fo.status = 'completed'),
        'canceledCount', count(*) filter (where fo.status = 'canceled'),
        'revenueCents', coalesce(sum(case when fo.status = 'completed' then fo.total_cents else 0 end), 0),
        'occupiedTables', (select count(*) from public.dining_tables dt where dt.business_id = p_business_id and dt.is_active = true and dt.status = 'occupied'),
        'totalTables', (select count(*) from public.dining_tables dt where dt.business_id = p_business_id and dt.is_active = true),
        'topProducts', coalesce((
          select jsonb_agg(jsonb_build_object('name', tf.product_name, 'quantity', tf.qty, 'revenueCents', tf.rev) order by tf.qty desc, tf.rev desc)
          from (
            select fi.product_name, sum(fi.quantity) as qty, sum(fi.line_total_cents) as rev
            from public.food_order_items fi
            join public.food_orders fo2 on fo2.id = fi.food_order_id and fo2.business_id = fi.business_id
            where fi.business_id = p_business_id and fo2.status <> 'canceled'
              and fo2.created_at >= v_start_utc and fo2.created_at < v_end_utc
            group by fi.product_name
            order by qty desc, rev desc
            limit 5
          ) tf
        ), '[]'::jsonb),
        'topModifiers', coalesce((
          select jsonb_agg(jsonb_build_object('name', tm.mod_name, 'quantity', tm.qty, 'revenueCents', tm.rev) order by tm.qty desc)
          from (
            select mod_elem ->> 'name' as mod_name, count(*) as qty, coalesce(sum((mod_elem ->> 'priceCents')::integer), 0) as rev
            from public.food_order_items fi
            join public.food_orders fo2 on fo2.id = fi.food_order_id and fo2.business_id = fi.business_id
            cross join lateral jsonb_array_elements(fi.modifiers_json) mod_elem
            where fi.business_id = p_business_id and fo2.status <> 'canceled'
              and fo2.created_at >= v_start_utc and fo2.created_at < v_end_utc
              and coalesce(mod_elem ->> 'name', '') <> ''
            group by 1
            order by qty desc
            limit 5
          ) tm
        ), '[]'::jsonb)
      )
      from public.food_orders fo
      where fo.business_id = p_business_id and fo.created_at >= v_start_utc and fo.created_at < v_end_utc
    ),
    'recentActivities', coalesce((
      select jsonb_agg(jsonb_build_object('id', al.id, 'action', al.action, 'entityType', al.entity_type, 'createdAt', al.created_at) order by al.created_at desc)
      from (
        select a.id, a.action, a.entity_type, a.created_at
        from public.audit_logs a
        where a.business_id = p_business_id
        order by a.created_at desc
        limit 8
      ) al
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.get_business_dashboard_summary(uuid, date, date, text) from public, anon;
grant execute on function public.get_business_dashboard_summary(uuid, date, date, text) to authenticated;
