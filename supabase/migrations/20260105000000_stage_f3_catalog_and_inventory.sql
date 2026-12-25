-- ============================================================================
-- BREVIO — ETAPA F3: SERVIÇOS, PRODUTOS, CATEGORIAS E ESTOQUE (COMPARTILHADO)
-- ============================================================================
-- Migration incremental e aditiva (compatível com PostgreSQL 15+ / Supabase).
-- NÃO altera destrutivamente migrations anteriores nem dados existentes.
--
-- Ordem obrigatória de aplicação:
--   1. 20260101000000_phase1_foundation.sql
--   2. 20260102000000_harden_rls_and_integrity.sql
--   3. 20260103000000_stage_f1_businesses_core.sql
--   4. 20260104000000_stage_f2_customers_module.sql
--   5. 20260105000000_stage_f3_catalog_and_inventory.sql (esta migration)
--
-- Riscos conhecidos ao aplicar em bases com dados legados:
--   - Constraints de formato/intervalo em services e products são criadas como
--     NOT VALID para não falhar com linhas antigas inconsistentes.
--   - A constraint chk_products_stock_non_negative e o índice único de SKU
--     (case-insensitive por estabelecimento) exigem que dados legados não
--     possuam estoque negativo ou SKU duplicado no mesmo estabelecimento.
--   - A partir desta migration, alterações diretas em products.stock_quantity
--     são bloqueadas pelo trigger protect_product_stock_quantity() e devem
--     ocorrer exclusivamente via RPC atômica record_inventory_movement() ou
--     create_product_with_initial_stock().
--
-- Estratégia de exclusão/desativação:
--   Categorias, serviços e produtos utilizam desativação lógica
--   (is_active + archived_at), preservando integridade com movimentações
--   de estoque e futuras operações (F4/F5/F6). Exclusão física permanece
--   fora da interface e restrita no banco exclusivamente ao papel 'owner'.
--
-- ESTRATÉGIA DE ROLLBACK (ambiente controlado):
--   -- drop function if exists public.create_product_with_initial_stock(uuid, text, text, uuid, text, text, integer, integer, boolean, numeric, numeric, text);
--   -- drop function if exists public.record_inventory_movement(uuid, uuid, public.stock_movement_type, numeric, text, text);
--   -- drop function if exists public.get_business_inventory_movements(uuid, uuid, text, integer, integer);
--   -- drop function if exists public.search_business_products(uuid, text, uuid, text, text, integer, integer);
--   -- drop function if exists public.search_business_services(uuid, text, uuid, text, integer, integer);
--   -- drop function if exists public.search_business_categories(uuid, text, text, text, integer, integer);
--   -- drop table if exists public.inventory_movements;
--   -- drop trigger if exists trg_products_protect_stock on public.products;
--   -- drop function if exists public.protect_product_stock_quantity();
--   -- drop trigger if exists trg_products_audit_changes on public.products;
--   -- drop trigger if exists trg_products_archive_timestamp on public.products;
--   -- drop trigger if exists trg_services_audit_changes on public.services;
--   -- drop trigger if exists trg_services_archive_timestamp on public.services;
--   -- alter table public.products drop constraint if exists fk_products_category_same_business;
--   -- alter table public.products drop constraint if exists uq_products_id_business_id;
--   -- alter table public.services drop constraint if exists fk_services_category_same_business;
--   -- alter table public.services drop constraint if exists uq_services_id_business_id;
--   -- drop table if exists public.catalog_categories;
--   -- drop function if exists public.log_catalog_entity_changes();
--   -- drop function if exists public.sync_catalog_archive_timestamp();
--   -- drop type if exists public.stock_movement_type;
--   -- drop type if exists public.catalog_category_scope;
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ENUMS DO CATÁLOGO E DO ESTOQUE
-- ----------------------------------------------------------------------------
do $$ begin
  create type public.catalog_category_scope as enum ('service', 'product', 'both');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.stock_movement_type as enum ('in', 'out', 'adjustment');
exception when duplicate_object then null; end $$;

-- ----------------------------------------------------------------------------
-- 2. FUNÇÕES GENÉRICAS DE ARQUIVAMENTO E AUDITORIA (SEM PII)
-- ----------------------------------------------------------------------------
create or replace function public.sync_catalog_archive_timestamp()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.is_active is false then
    if tg_op = 'INSERT' or old.is_active is true or new.archived_at is null then
      new.archived_at = timezone('utc', now());
    end if;
  else
    new.archived_at = null;
  end if;
  return new;
end;
$$;

create or replace function public.log_catalog_entity_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_action text;
  v_meta jsonb := '{}'::jsonb;
begin
  if tg_table_name = 'catalog_categories' then
    if new.is_active is not distinct from old.is_active then
      return new;
    end if;
    v_action := case when new.is_active then 'category_reactivated' else 'category_deactivated' end;
    v_meta := jsonb_build_object('is_active', new.is_active, 'scope', new.scope);
  elsif tg_table_name = 'services' then
    if new.is_active is not distinct from old.is_active
       and new.price_cents is not distinct from old.price_cents then
      return new;
    end if;
    v_action := case
      when new.is_active is distinct from old.is_active and not new.is_active then 'service_deactivated'
      when new.is_active is distinct from old.is_active and new.is_active then 'service_reactivated'
      else 'service_price_updated'
    end;
    v_meta := jsonb_build_object(
      'is_active', new.is_active,
      'previous_price_cents', old.price_cents,
      'new_price_cents', new.price_cents
    );
  elsif tg_table_name = 'products' then
    if new.is_active is not distinct from old.is_active
       and new.price_cents is not distinct from old.price_cents
       and new.cost_cents is not distinct from old.cost_cents then
      return new;
    end if;
    v_action := case
      when new.is_active is distinct from old.is_active and not new.is_active then 'product_deactivated'
      when new.is_active is distinct from old.is_active and new.is_active then 'product_reactivated'
      else 'product_price_updated'
    end;
    v_meta := jsonb_build_object(
      'is_active', new.is_active,
      'previous_price_cents', old.price_cents,
      'new_price_cents', new.price_cents,
      'previous_cost_cents', old.cost_cents,
      'new_cost_cents', new.cost_cents
    );
  else
    return new;
  end if;

  if exists (select 1 from public.businesses b where b.id = new.business_id) then
    insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
    values (new.business_id, auth.uid(), v_action, tg_table_name, new.id, v_meta);
  end if;

  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. TABELA DE CATEGORIAS DO ESTABELECIMENTO (CATALOG_CATEGORIES)
-- ----------------------------------------------------------------------------
create table if not exists public.catalog_categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2 and char_length(name) <= 80),
  description text check (description is null or char_length(description) <= 400),
  scope public.catalog_category_scope not null default 'both',
  is_active boolean not null default true,
  archived_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_catalog_categories_id_business_id unique (id, business_id)
);

create unique index if not exists uq_catalog_categories_business_lower_name
  on public.catalog_categories (business_id, lower(trim(name)));

create index if not exists idx_catalog_categories_business_scope_active
  on public.catalog_categories (business_id, is_active, scope, lower(name));

drop trigger if exists trg_catalog_categories_updated_at on public.catalog_categories;
create trigger trg_catalog_categories_updated_at
  before update on public.catalog_categories
  for each row execute function public.set_updated_at();

drop trigger if exists trg_catalog_categories_immutable_tenant on public.catalog_categories;
create trigger trg_catalog_categories_immutable_tenant
  before update on public.catalog_categories
  for each row execute function public.prevent_business_id_change();

drop trigger if exists trg_catalog_categories_archive_timestamp on public.catalog_categories;
create trigger trg_catalog_categories_archive_timestamp
  before insert or update of is_active on public.catalog_categories
  for each row execute function public.sync_catalog_archive_timestamp();

drop trigger if exists trg_catalog_categories_audit_status on public.catalog_categories;
create trigger trg_catalog_categories_audit_status
  after update of is_active on public.catalog_categories
  for each row execute function public.log_catalog_entity_changes();

alter table public.catalog_categories enable row level security;

drop policy if exists "catalog_categories_select_member" on public.catalog_categories;
create policy "catalog_categories_select_member" on public.catalog_categories
  for select
  using (public.is_business_member(business_id));

drop policy if exists "catalog_categories_insert_admin" on public.catalog_categories;
create policy "catalog_categories_insert_admin" on public.catalog_categories
  for insert
  with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));

drop policy if exists "catalog_categories_update_admin" on public.catalog_categories;
create policy "catalog_categories_update_admin" on public.catalog_categories
  for update
  using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]))
  with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));

drop policy if exists "catalog_categories_delete_owner" on public.catalog_categories;
create policy "catalog_categories_delete_owner" on public.catalog_categories
  for delete
  using (public.has_business_role(business_id, array['owner']::public.business_role[]));

-- ----------------------------------------------------------------------------
-- 4. EVOLUÇÃO DA TABELA PUBLIC.SERVICES
-- ----------------------------------------------------------------------------
alter table public.services
  add column if not exists category_id uuid,
  add column if not exists archived_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'uq_services_id_business_id'
      and conrelid = 'public.services'::regclass
  ) then
    alter table public.services
      add constraint uq_services_id_business_id unique (id, business_id);
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_services_category_same_business'
      and conrelid = 'public.services'::regclass
  ) then
    alter table public.services
      add constraint fk_services_category_same_business
      foreign key (category_id, business_id)
      references public.catalog_categories(id, business_id)
      on delete set null (category_id);
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_services_name_length'
      and conrelid = 'public.services'::regclass
  ) then
    alter table public.services
      add constraint chk_services_name_length
      check (char_length(trim(name)) >= 2 and char_length(name) <= 120) not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_services_description_length'
      and conrelid = 'public.services'::regclass
  ) then
    alter table public.services
      add constraint chk_services_description_length
      check (description is null or char_length(description) <= 1000) not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_services_duration_range'
      and conrelid = 'public.services'::regclass
  ) then
    alter table public.services
      add constraint chk_services_duration_range
      check (duration_minutes is null or (duration_minutes >= 1 and duration_minutes <= 10080)) not valid;
  end if;
end $$;

create index if not exists idx_services_business_active_name
  on public.services (business_id, is_active, lower(name));

create index if not exists idx_services_business_category
  on public.services (business_id, category_id)
  where category_id is not null;

drop trigger if exists trg_services_archive_timestamp on public.services;
create trigger trg_services_archive_timestamp
  before insert or update of is_active on public.services
  for each row execute function public.sync_catalog_archive_timestamp();

drop trigger if exists trg_services_audit_changes on public.services;
create trigger trg_services_audit_changes
  after update of is_active, price_cents on public.services
  for each row execute function public.log_catalog_entity_changes();

-- Defesa em profundidade nas policies de services
drop policy if exists "services_write_admin" on public.services;
create policy "services_write_admin" on public.services
  for insert
  with check (
    public.has_business_role(business_id, array['owner', 'manager']::public.business_role[])
    and (
      category_id is null
      or exists (
        select 1 from public.catalog_categories cc
        where cc.id = services.category_id
          and cc.business_id = services.business_id
      )
    )
  );

drop policy if exists "services_update_admin" on public.services;
create policy "services_update_admin" on public.services
  for update
  using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]))
  with check (
    public.has_business_role(business_id, array['owner', 'manager']::public.business_role[])
    and (
      category_id is null
      or exists (
        select 1 from public.catalog_categories cc
        where cc.id = services.category_id
          and cc.business_id = services.business_id
      )
    )
  );

drop policy if exists "services_delete_admin" on public.services;
drop policy if exists "services_delete_owner" on public.services;
create policy "services_delete_owner" on public.services
  for delete
  using (public.has_business_role(business_id, array['owner']::public.business_role[]));

-- ----------------------------------------------------------------------------
-- 5. EVOLUÇÃO DA TABELA PUBLIC.PRODUCTS + PROTEÇÃO DE ESTOQUE
-- ----------------------------------------------------------------------------
alter table public.products
  add column if not exists category_id uuid,
  add column if not exists barcode text,
  add column if not exists cost_cents integer,
  add column if not exists track_inventory boolean not null default true,
  add column if not exists min_stock_quantity numeric(12, 3) not null default 0,
  add column if not exists archived_at timestamptz;

do $$
begin
  if exists (
    select 1 from public.products where stock_quantity < 0
  ) then
    raise exception 'Foram detectados produtos com estoque negativo. Corrija os saldos antes de aplicar esta migration.';
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'uq_products_id_business_id'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint uq_products_id_business_id unique (id, business_id);
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_products_category_same_business'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint fk_products_category_same_business
      foreign key (category_id, business_id)
      references public.catalog_categories(id, business_id)
      on delete set null (category_id);
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_products_name_length'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint chk_products_name_length
      check (char_length(trim(name)) >= 2 and char_length(name) <= 120) not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_products_description_length'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint chk_products_description_length
      check (description is null or char_length(description) <= 1000) not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_products_sku_length'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint chk_products_sku_length
      check (sku is null or char_length(sku) <= 64) not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_products_barcode_length'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint chk_products_barcode_length
      check (barcode is null or char_length(barcode) <= 64) not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_products_cost_non_negative'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint chk_products_cost_non_negative
      check (cost_cents is null or cost_cents >= 0);
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_products_stock_non_negative'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint chk_products_stock_non_negative
      check (stock_quantity >= 0);
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_products_min_stock_non_negative'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint chk_products_min_stock_non_negative
      check (min_stock_quantity >= 0);
  end if;
end $$;

create index if not exists idx_products_business_active_name
  on public.products (business_id, is_active, lower(name));

create index if not exists idx_products_business_category
  on public.products (business_id, category_id)
  where category_id is not null;

create unique index if not exists uq_products_business_lower_sku
  on public.products (business_id, lower(trim(sku)))
  where sku is not null and trim(sku) <> '';

create index if not exists idx_products_business_barcode
  on public.products (business_id, trim(barcode))
  where barcode is not null and trim(barcode) <> '';

-- Bloqueia alteração direta de products.stock_quantity pela API.
-- O saldo só pode ser modificado dentro da transação controlada pela RPC
-- record_inventory_movement() (ou por operação privilegiada de manutenção).
create or replace function public.protect_product_stock_quantity()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_allowed_by_rpc boolean :=
    coalesce(current_setting('brevio.allow_stock_mutation', true), '') = 'on';
  v_privileged boolean :=
    coalesce(auth.role(), '') = 'service_role'
    or (auth.uid() is null and session_user in ('postgres', 'supabase_admin'));
begin
  if v_allowed_by_rpc or v_privileged then
    return new;
  end if;

  if tg_op = 'INSERT' and new.stock_quantity is distinct from 0 then
    raise exception 'O saldo inicial deve ser registrado por movimentação de estoque controlada.'
      using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' and new.stock_quantity is distinct from old.stock_quantity then
    raise exception 'Alteração direta de estoque não permitida. Registre uma entrada, saída ou ajuste.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_products_protect_stock on public.products;
create trigger trg_products_protect_stock
  before insert or update on public.products
  for each row execute function public.protect_product_stock_quantity();

drop trigger if exists trg_products_archive_timestamp on public.products;
create trigger trg_products_archive_timestamp
  before insert or update of is_active on public.products
  for each row execute function public.sync_catalog_archive_timestamp();

drop trigger if exists trg_products_audit_changes on public.products;
create trigger trg_products_audit_changes
  after update of is_active, price_cents, cost_cents on public.products
  for each row execute function public.log_catalog_entity_changes();

-- Defesa em profundidade nas policies de products
drop policy if exists "products_write_admin" on public.products;
create policy "products_write_admin" on public.products
  for insert
  with check (
    public.has_business_role(business_id, array['owner', 'manager']::public.business_role[])
    and (
      category_id is null
      or exists (
        select 1 from public.catalog_categories cc
        where cc.id = products.category_id
          and cc.business_id = products.business_id
      )
    )
  );

drop policy if exists "products_update_admin" on public.products;
create policy "products_update_admin" on public.products
  for update
  using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]))
  with check (
    public.has_business_role(business_id, array['owner', 'manager']::public.business_role[])
    and (
      category_id is null
      or exists (
        select 1 from public.catalog_categories cc
        where cc.id = products.category_id
          and cc.business_id = products.business_id
      )
    )
  );

drop policy if exists "products_delete_admin" on public.products;
drop policy if exists "products_delete_owner" on public.products;
create policy "products_delete_owner" on public.products
  for delete
  using (public.has_business_role(business_id, array['owner']::public.business_role[]));

-- ----------------------------------------------------------------------------
-- 6. TABELA IMUTÁVEL DE MOVIMENTAÇÕES DE ESTOQUE (INVENTORY_MOVEMENTS)
-- ----------------------------------------------------------------------------
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid not null,
  movement_type public.stock_movement_type not null,
  quantity numeric(12, 3) not null check (quantity >= 0),
  previous_balance numeric(12, 3) not null check (previous_balance >= 0),
  new_balance numeric(12, 3) not null check (new_balance >= 0),
  reason text not null check (char_length(trim(reason)) >= 3 and char_length(reason) <= 300),
  idempotency_key text not null check (char_length(trim(idempotency_key)) >= 8 and char_length(idempotency_key) <= 120),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  constraint fk_inventory_movements_product_same_business
    foreign key (product_id, business_id)
    references public.products(id, business_id)
    on delete restrict,
  constraint uq_inventory_movements_business_idempotency
    unique (business_id, idempotency_key),
  constraint chk_inventory_movements_math check (
    (movement_type = 'in' and quantity > 0 and new_balance = previous_balance + quantity)
    or (movement_type = 'out' and quantity > 0 and new_balance = previous_balance - quantity)
    or (movement_type = 'adjustment' and quantity = abs(new_balance - previous_balance))
  )
);

create index if not exists idx_inventory_movements_business_created
  on public.inventory_movements (business_id, created_at desc);

create index if not exists idx_inventory_movements_product_created
  on public.inventory_movements (business_id, product_id, created_at desc);

-- Histórico imutável: impede alteração ou exclusão arbitrária de movimentações.
create or replace function public.prevent_inventory_movement_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Permite apenas remoção em cascata quando o estabelecimento pai deixa de existir.
  if tg_op = 'DELETE' and not exists (
    select 1 from public.businesses b where b.id = old.business_id
  ) then
    return old;
  end if;

  raise exception 'Movimentações de estoque são imutáveis e não podem ser alteradas ou excluídas.'
    using errcode = '42501';
end;
$$;

drop trigger if exists trg_inventory_movements_immutable on public.inventory_movements;
create trigger trg_inventory_movements_immutable
  before update or delete on public.inventory_movements
  for each row execute function public.prevent_inventory_movement_mutation();

alter table public.inventory_movements enable row level security;

-- Apenas leitura via RLS; escrita ocorre exclusivamente via RPC atômica record_inventory_movement.
drop policy if exists "inventory_movements_select_member" on public.inventory_movements;
create policy "inventory_movements_select_member" on public.inventory_movements
  for select
  using (public.is_business_member(business_id));

-- ----------------------------------------------------------------------------
-- 7. RPCs DE BUSCA, FILTRO E PAGINAÇÃO (SECURITY INVOKER)
-- ----------------------------------------------------------------------------
create or replace function public.search_business_categories(
  p_business_id uuid,
  p_search text default null,
  p_scope text default 'all',
  p_status text default 'active',
  p_page integer default 1,
  p_page_size integer default 20
)
returns table (
  id uuid,
  business_id uuid,
  name text,
  description text,
  scope public.catalog_category_scope,
  is_active boolean,
  archived_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_scope text := lower(trim(coalesce(p_scope, 'all')));
  v_status text := lower(trim(coalesce(p_status, 'active')));
  v_term text := trim(coalesce(p_search, ''));
  v_escaped_like text;
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_page_size integer := least(50, greatest(1, coalesce(p_page_size, 20)));
  v_offset integer := (v_page - 1) * v_page_size;
begin
  if auth.uid() is null then
    raise exception 'Usuário não autenticado.' using errcode = '42501';
  end if;

  if not public.is_business_member(p_business_id) then
    raise exception 'Acesso negado às categorias deste estabelecimento.' using errcode = '42501';
  end if;

  if v_scope not in ('all', 'service', 'product', 'both') then
    raise exception 'Filtro de escopo inválido.' using errcode = '22023';
  end if;

  if v_status not in ('active', 'inactive', 'all') then
    raise exception 'Filtro de status inválido.' using errcode = '22023';
  end if;

  if v_term <> '' then
    v_escaped_like := '%' || replace(replace(replace(v_term, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
  with filtered as (
    select
      c.id,
      c.business_id,
      c.name,
      c.description,
      c.scope,
      c.is_active,
      c.archived_at,
      c.created_at,
      c.updated_at,
      count(*) over() as total_count
    from public.catalog_categories c
    where c.business_id = p_business_id
      and (
        v_scope = 'all'
        or (v_scope = 'service' and c.scope in ('service', 'both'))
        or (v_scope = 'product' and c.scope in ('product', 'both'))
        or (v_scope = 'both' and c.scope = 'both')
      )
      and (
        v_status = 'all'
        or (v_status = 'active' and c.is_active = true)
        or (v_status = 'inactive' and c.is_active = false)
      )
      and (
        v_term = ''
        or c.name ilike v_escaped_like escape '\'
        or coalesce(c.description, '') ilike v_escaped_like escape '\'
      )
  )
  select
    f.id, f.business_id, f.name, f.description, f.scope,
    f.is_active, f.archived_at, f.created_at, f.updated_at, f.total_count
  from filtered f
  order by lower(f.name) asc, f.created_at desc
  limit v_page_size
  offset v_offset;
end;
$$;

revoke all on function public.search_business_categories(uuid, text, text, text, integer, integer) from public, anon;
grant execute on function public.search_business_categories(uuid, text, text, text, integer, integer) to authenticated;

create or replace function public.search_business_services(
  p_business_id uuid,
  p_search text default null,
  p_category_id uuid default null,
  p_status text default 'active',
  p_page integer default 1,
  p_page_size integer default 20
)
returns table (
  id uuid,
  business_id uuid,
  category_id uuid,
  category_name text,
  name text,
  description text,
  duration_minutes integer,
  price_cents integer,
  is_active boolean,
  archived_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_status text := lower(trim(coalesce(p_status, 'active')));
  v_term text := trim(coalesce(p_search, ''));
  v_escaped_like text;
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_page_size integer := least(50, greatest(1, coalesce(p_page_size, 20)));
  v_offset integer := (v_page - 1) * v_page_size;
begin
  if auth.uid() is null then
    raise exception 'Usuário não autenticado.' using errcode = '42501';
  end if;

  if not public.is_business_member(p_business_id) then
    raise exception 'Acesso negado aos serviços deste estabelecimento.' using errcode = '42501';
  end if;

  if v_status not in ('active', 'inactive', 'all') then
    raise exception 'Filtro de status inválido.' using errcode = '22023';
  end if;

  if v_term <> '' then
    v_escaped_like := '%' || replace(replace(replace(v_term, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
  with filtered as (
    select
      s.id,
      s.business_id,
      s.category_id,
      cc.name as category_name,
      s.name,
      s.description,
      s.duration_minutes,
      s.price_cents,
      s.is_active,
      s.archived_at,
      s.created_at,
      s.updated_at,
      count(*) over() as total_count
    from public.services s
    left join public.catalog_categories cc
      on cc.id = s.category_id and cc.business_id = s.business_id
    where s.business_id = p_business_id
      and (p_category_id is null or s.category_id = p_category_id)
      and (
        v_status = 'all'
        or (v_status = 'active' and s.is_active = true)
        or (v_status = 'inactive' and s.is_active = false)
      )
      and (
        v_term = ''
        or s.name ilike v_escaped_like escape '\'
        or coalesce(s.description, '') ilike v_escaped_like escape '\'
      )
  )
  select
    f.id, f.business_id, f.category_id, f.category_name, f.name, f.description,
    f.duration_minutes, f.price_cents, f.is_active, f.archived_at,
    f.created_at, f.updated_at, f.total_count
  from filtered f
  order by lower(f.name) asc, f.created_at desc
  limit v_page_size
  offset v_offset;
end;
$$;

revoke all on function public.search_business_services(uuid, text, uuid, text, integer, integer) from public, anon;
grant execute on function public.search_business_services(uuid, text, uuid, text, integer, integer) to authenticated;

create or replace function public.search_business_products(
  p_business_id uuid,
  p_search text default null,
  p_category_id uuid default null,
  p_status text default 'active',
  p_stock_filter text default 'all',
  p_page integer default 1,
  p_page_size integer default 20
)
returns table (
  id uuid,
  business_id uuid,
  category_id uuid,
  category_name text,
  sku text,
  barcode text,
  name text,
  description text,
  price_cents integer,
  cost_cents integer,
  track_inventory boolean,
  stock_quantity numeric(12, 3),
  min_stock_quantity numeric(12, 3),
  is_active boolean,
  archived_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_status text := lower(trim(coalesce(p_status, 'active')));
  v_stock_filter text := lower(trim(coalesce(p_stock_filter, 'all')));
  v_term text := trim(coalesce(p_search, ''));
  v_escaped_like text;
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_page_size integer := least(50, greatest(1, coalesce(p_page_size, 20)));
  v_offset integer := (v_page - 1) * v_page_size;
begin
  if auth.uid() is null then
    raise exception 'Usuário não autenticado.' using errcode = '42501';
  end if;

  if not public.is_business_member(p_business_id) then
    raise exception 'Acesso negado aos produtos deste estabelecimento.' using errcode = '42501';
  end if;

  if v_status not in ('active', 'inactive', 'all') then
    raise exception 'Filtro de status inválido.' using errcode = '22023';
  end if;

  if v_stock_filter not in ('all', 'low', 'out', 'tracked') then
    raise exception 'Filtro de estoque inválido.' using errcode = '22023';
  end if;

  if v_term <> '' then
    v_escaped_like := '%' || replace(replace(replace(v_term, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
  with filtered as (
    select
      p.id,
      p.business_id,
      p.category_id,
      cc.name as category_name,
      p.sku,
      p.barcode,
      p.name,
      p.description,
      p.price_cents,
      p.cost_cents,
      p.track_inventory,
      p.stock_quantity,
      p.min_stock_quantity,
      p.is_active,
      p.archived_at,
      p.created_at,
      p.updated_at,
      count(*) over() as total_count
    from public.products p
    left join public.catalog_categories cc
      on cc.id = p.category_id and cc.business_id = p.business_id
    where p.business_id = p_business_id
      and (p_category_id is null or p.category_id = p_category_id)
      and (
        v_status = 'all'
        or (v_status = 'active' and p.is_active = true)
        or (v_status = 'inactive' and p.is_active = false)
      )
      and (
        v_stock_filter = 'all'
        or (v_stock_filter = 'tracked' and p.track_inventory = true)
        or (v_stock_filter = 'low' and p.track_inventory = true and p.stock_quantity <= p.min_stock_quantity)
        or (v_stock_filter = 'out' and p.track_inventory = true and p.stock_quantity = 0)
      )
      and (
        v_term = ''
        or p.name ilike v_escaped_like escape '\'
        or coalesce(p.sku, '') ilike v_escaped_like escape '\'
        or coalesce(p.barcode, '') ilike v_escaped_like escape '\'
        or coalesce(p.description, '') ilike v_escaped_like escape '\'
      )
  )
  select
    f.id, f.business_id, f.category_id, f.category_name, f.sku, f.barcode,
    f.name, f.description, f.price_cents, f.cost_cents, f.track_inventory,
    f.stock_quantity, f.min_stock_quantity, f.is_active, f.archived_at,
    f.created_at, f.updated_at, f.total_count
  from filtered f
  order by lower(f.name) asc, f.created_at desc
  limit v_page_size
  offset v_offset;
end;
$$;

revoke all on function public.search_business_products(uuid, text, uuid, text, text, integer, integer) from public, anon;
grant execute on function public.search_business_products(uuid, text, uuid, text, text, integer, integer) to authenticated;

-- ----------------------------------------------------------------------------
-- 8. RPC DE HISTÓRICO DE MOVIMENTAÇÕES (SECURITY DEFINER APENAS PARA NOME DO RESPONSÁVEL)
-- ----------------------------------------------------------------------------
-- public.profiles restringe SELECT ao próprio titular. Esta RPC retorna apenas
-- o nome exibível do responsável (nunca e-mail, telefone ou senha) após validar
-- estritamente pertinência ativa ao estabelecimento.
create or replace function public.get_business_inventory_movements(
  p_business_id uuid,
  p_product_id uuid default null,
  p_movement_type text default 'all',
  p_page integer default 1,
  p_page_size integer default 20
)
returns table (
  id uuid,
  business_id uuid,
  product_id uuid,
  product_name text,
  product_sku text,
  movement_type public.stock_movement_type,
  quantity numeric(12, 3),
  previous_balance numeric(12, 3),
  new_balance numeric(12, 3),
  reason text,
  created_by uuid,
  responsible_name text,
  created_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_type text := lower(trim(coalesce(p_movement_type, 'all')));
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_page_size integer := least(50, greatest(1, coalesce(p_page_size, 20)));
  v_offset integer := (v_page - 1) * v_page_size;
begin
  if auth.uid() is null then
    raise exception 'Usuário não autenticado.' using errcode = '42501';
  end if;

  if not public.is_business_member(p_business_id) then
    raise exception 'Acesso negado às movimentações deste estabelecimento.' using errcode = '42501';
  end if;

  if v_type not in ('all', 'in', 'out', 'adjustment') then
    raise exception 'Tipo de movimentação inválido.' using errcode = '22023';
  end if;

  return query
  with filtered as (
    select
      m.id,
      m.business_id,
      m.product_id,
      p.name as product_name,
      p.sku as product_sku,
      m.movement_type,
      m.quantity,
      m.previous_balance,
      m.new_balance,
      m.reason,
      m.created_by,
      coalesce(nullif(trim(pr.full_name), ''), 'Usuário removido') as responsible_name,
      m.created_at,
      count(*) over() as total_count
    from public.inventory_movements m
    join public.products p
      on p.id = m.product_id and p.business_id = m.business_id
    left join public.profiles pr
      on pr.id = m.created_by
    where m.business_id = p_business_id
      and (p_product_id is null or m.product_id = p_product_id)
      and (v_type = 'all' or m.movement_type::text = v_type)
  )
  select
    f.id, f.business_id, f.product_id, f.product_name, f.product_sku,
    f.movement_type, f.quantity, f.previous_balance, f.new_balance,
    f.reason, f.created_by, f.responsible_name, f.created_at, f.total_count
  from filtered f
  order by f.created_at desc, f.id desc
  limit v_page_size
  offset v_offset;
end;
$$;

revoke all on function public.get_business_inventory_movements(uuid, uuid, text, integer, integer) from public, anon;
grant execute on function public.get_business_inventory_movements(uuid, uuid, text, integer, integer) to authenticated;

-- ----------------------------------------------------------------------------
-- 9. RPC ATÔMICA DE MOVIMENTAÇÃO DE ESTOQUE (COM LOCK FOR UPDATE E IDEMPOTÊNCIA)
-- ----------------------------------------------------------------------------
-- Regras impostas no banco:
--   - Apenas owner e manager podem registrar entrada, saída ou ajuste manual.
--   - Lock pessimista (FOR UPDATE) na linha do produto garante consistência sob
--     operação concorrente.
--   - Chave de idempotência impede duplicidade por clique/reenvio de requisição.
--   - Saldo anterior e posterior são calculados exclusivamente no servidor.
--   - Estoque negativo é bloqueado por padrão.
--   - Histórico e saldo são gravados atomicamente na mesma transação.
create or replace function public.record_inventory_movement(
  p_business_id uuid,
  p_product_id uuid,
  p_movement_type public.stock_movement_type,
  p_quantity numeric(12, 3),
  p_reason text,
  p_idempotency_key text
)
returns table (
  id uuid,
  business_id uuid,
  product_id uuid,
  product_name text,
  product_sku text,
  movement_type public.stock_movement_type,
  quantity numeric(12, 3),
  previous_balance numeric(12, 3),
  new_balance numeric(12, 3),
  reason text,
  created_by uuid,
  responsible_name text,
  created_at timestamptz,
  was_duplicate boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_reason text := trim(coalesce(p_reason, ''));
  v_key text := trim(coalesce(p_idempotency_key, ''));
  v_product public.products%rowtype;
  v_existing public.inventory_movements%rowtype;
  v_inserted public.inventory_movements%rowtype;
  v_previous numeric(12, 3);
  v_new numeric(12, 3);
  v_delta_abs numeric(12, 3);
  v_responsible_name text;
begin
  if v_user_id is null then
    raise exception 'Usuário não autenticado.' using errcode = '42501';
  end if;

  if not public.has_business_role(p_business_id, array['owner', 'manager']::public.business_role[]) then
    raise exception 'Apenas proprietários e gerentes podem movimentar o estoque manualmente.'
      using errcode = '42501';
  end if;

  if p_movement_type is null then
    raise exception 'Tipo de movimentação obrigatório.' using errcode = '22023';
  end if;

  if p_quantity is null or p_quantity > 999999999.999 then
    raise exception 'Informe uma quantidade válida.' using errcode = '22023';
  end if;

  if p_movement_type in ('in', 'out') and p_quantity <= 0 then
    raise exception 'A quantidade para entrada ou saída deve ser maior que zero.' using errcode = '22023';
  end if;

  if p_movement_type = 'adjustment' and p_quantity < 0 then
    raise exception 'O novo saldo do ajuste não pode ser negativo.' using errcode = '22023';
  end if;

  if char_length(v_reason) < 3 or char_length(v_reason) > 300 then
    raise exception 'Informe o motivo da movimentação (entre 3 e 300 caracteres).' using errcode = '22023';
  end if;

  if char_length(v_key) < 8 or char_length(v_key) > 120 then
    raise exception 'Chave de idempotência inválida.' using errcode = '22023';
  end if;

  -- Lock pessimista no produto para serializar movimentações simultâneas.
  select *
  into v_product
  from public.products p
  where p.id = p_product_id
    and p.business_id = p_business_id
  for update;

  if v_product.id is null then
    raise exception 'Produto não encontrado neste estabelecimento.' using errcode = 'P0002';
  end if;

  -- Idempotência: retorna o registro existente sem alterar o saldo novamente.
  select *
  into v_existing
  from public.inventory_movements m
  where m.business_id = p_business_id
    and m.idempotency_key = v_key
  limit 1;

  if v_existing.id is not null then
    select coalesce(nullif(trim(pr.full_name), ''), 'Usuário')
    into v_responsible_name
    from public.profiles pr
    where pr.id = v_existing.created_by;

    return query
    select
      v_existing.id,
      v_existing.business_id,
      v_existing.product_id,
      v_product.name,
      v_product.sku,
      v_existing.movement_type,
      v_existing.quantity,
      v_existing.previous_balance,
      v_existing.new_balance,
      v_existing.reason,
      v_existing.created_by,
      coalesce(v_responsible_name, 'Usuário'),
      v_existing.created_at,
      true;
    return;
  end if;

  if not v_product.track_inventory then
    raise exception 'Este produto não utiliza controle de estoque.' using errcode = '22023';
  end if;

  if not v_product.is_active then
    raise exception 'Reative o produto antes de registrar movimentações de estoque.' using errcode = '22023';
  end if;

  v_previous := v_product.stock_quantity;

  if p_movement_type = 'in' then
    v_new := v_previous + round(p_quantity, 3);
    v_delta_abs := round(p_quantity, 3);
  elsif p_movement_type = 'out' then
    v_delta_abs := round(p_quantity, 3);
    v_new := v_previous - v_delta_abs;
    if v_new < 0 then
      raise exception 'Estoque insuficiente. Saldo disponível: %.', v_previous
        using errcode = '23514';
    end if;
  else
    -- Ajuste administrativo recebe o saldo real contado e calcula a diferença no servidor.
    v_new := round(p_quantity, 3);
    if v_new = v_previous then
      raise exception 'O saldo informado é igual ao saldo atual (%).', v_previous
        using errcode = '22023';
    end if;
    v_delta_abs := abs(v_new - v_previous);
  end if;

  if v_new > 999999999.999 then
    raise exception 'O saldo resultante excede o limite suportado.' using errcode = '22023';
  end if;

  perform set_config('brevio.allow_stock_mutation', 'on', true);

  begin
    insert into public.inventory_movements (
      business_id,
      product_id,
      movement_type,
      quantity,
      previous_balance,
      new_balance,
      reason,
      idempotency_key,
      created_by
    )
    values (
      p_business_id,
      p_product_id,
      p_movement_type,
      v_delta_abs,
      v_previous,
      v_new,
      v_reason,
      v_key,
      v_user_id
    )
    returning * into v_inserted;
  exception when unique_violation then
    perform set_config('brevio.allow_stock_mutation', 'off', true);
    select *
    into v_existing
    from public.inventory_movements m
    where m.business_id = p_business_id
      and m.idempotency_key = v_key
    limit 1;

    if v_existing.id is not null then
      select coalesce(nullif(trim(pr.full_name), ''), 'Usuário')
      into v_responsible_name
      from public.profiles pr
      where pr.id = v_existing.created_by;

      return query
      select
        v_existing.id,
        v_existing.business_id,
        v_existing.product_id,
        v_product.name,
        v_product.sku,
        v_existing.movement_type,
        v_existing.quantity,
        v_existing.previous_balance,
        v_existing.new_balance,
        v_existing.reason,
        v_existing.created_by,
        coalesce(v_responsible_name, 'Usuário'),
        v_existing.created_at,
        true;
      return;
    end if;
    raise;
  end;

  update public.products
  set stock_quantity = v_new
  where id = p_product_id
    and business_id = p_business_id;

  perform set_config('brevio.allow_stock_mutation', 'off', true);

  if p_movement_type = 'adjustment' then
    insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
    values (
      p_business_id,
      v_user_id,
      'inventory_adjusted',
      'inventory_movements',
      v_inserted.id,
      jsonb_build_object(
        'product_id', p_product_id,
        'previous_balance', v_previous,
        'new_balance', v_new
      )
    );
  end if;

  select coalesce(nullif(trim(pr.full_name), ''), 'Usuário')
  into v_responsible_name
  from public.profiles pr
  where pr.id = v_user_id;

  return query
  select
    v_inserted.id,
    v_inserted.business_id,
    v_inserted.product_id,
    v_product.name,
    v_product.sku,
    v_inserted.movement_type,
    v_inserted.quantity,
    v_inserted.previous_balance,
    v_inserted.new_balance,
    v_inserted.reason,
    v_inserted.created_by,
    coalesce(v_responsible_name, 'Usuário'),
    v_inserted.created_at,
    false;
end;
$$;

revoke all on function public.record_inventory_movement(
  uuid, uuid, public.stock_movement_type, numeric, text, text
) from public, anon;
grant execute on function public.record_inventory_movement(
  uuid, uuid, public.stock_movement_type, numeric, text, text
) to authenticated;

-- ----------------------------------------------------------------------------
-- 10. RPC ATÔMICA DE CRIAÇÃO DE PRODUTO COM SALDO INICIAL OPCIONAL
-- ----------------------------------------------------------------------------
create or replace function public.create_product_with_initial_stock(
  p_business_id uuid,
  p_name text,
  p_description text default null,
  p_category_id uuid default null,
  p_sku text default null,
  p_barcode text default null,
  p_price_cents integer default 0,
  p_cost_cents integer default null,
  p_track_inventory boolean default true,
  p_min_stock_quantity numeric(12, 3) default 0,
  p_initial_stock numeric(12, 3) default 0,
  p_idempotency_key text default null
)
returns table (
  id uuid,
  business_id uuid,
  category_id uuid,
  category_name text,
  sku text,
  barcode text,
  name text,
  description text,
  price_cents integer,
  cost_cents integer,
  track_inventory boolean,
  stock_quantity numeric(12, 3),
  min_stock_quantity numeric(12, 3),
  is_active boolean,
  archived_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_name text := trim(coalesce(p_name, ''));
  v_description text := nullif(trim(coalesce(p_description, '')), '');
  v_sku text := nullif(trim(coalesce(p_sku, '')), '');
  v_barcode text := nullif(trim(coalesce(p_barcode, '')), '');
  v_category_name text;
  v_product public.products%rowtype;
  v_initial numeric(12, 3) := round(coalesce(p_initial_stock, 0), 3);
  v_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
begin
  if v_user_id is null then
    raise exception 'Usuário não autenticado.' using errcode = '42501';
  end if;

  if not public.has_business_role(p_business_id, array['owner', 'manager']::public.business_role[]) then
    raise exception 'Apenas proprietários e gerentes podem cadastrar produtos.' using errcode = '42501';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'Informe o nome do produto (entre 2 e 120 caracteres).' using errcode = '22023';
  end if;

  if v_description is not null and char_length(v_description) > 1000 then
    raise exception 'A descrição deve ter no máximo 1000 caracteres.' using errcode = '22023';
  end if;

  if p_price_cents is null or p_price_cents < 0 then
    raise exception 'O preço de venda não pode ser negativo.' using errcode = '22023';
  end if;

  if p_cost_cents is not null and p_cost_cents < 0 then
    raise exception 'O custo do produto não pode ser negativo.' using errcode = '22023';
  end if;

  if coalesce(p_min_stock_quantity, 0) < 0 then
    raise exception 'O estoque mínimo não pode ser negativo.' using errcode = '22023';
  end if;

  if v_initial < 0 then
    raise exception 'O estoque inicial não pode ser negativo.' using errcode = '22023';
  end if;

  if p_category_id is not null then
    select cc.name
    into v_category_name
    from public.catalog_categories cc
    where cc.id = p_category_id
      and cc.business_id = p_business_id;

    if v_category_name is null then
      raise exception 'Categoria não encontrada neste estabelecimento.' using errcode = '22023';
    end if;
  end if;

  insert into public.products (
    business_id,
    category_id,
    sku,
    barcode,
    name,
    description,
    price_cents,
    cost_cents,
    track_inventory,
    stock_quantity,
    min_stock_quantity,
    is_active
  )
  values (
    p_business_id,
    p_category_id,
    v_sku,
    v_barcode,
    v_name,
    v_description,
    p_price_cents,
    p_cost_cents,
    coalesce(p_track_inventory, true),
    0,
    round(coalesce(p_min_stock_quantity, 0), 3),
    true
  )
  returning * into v_product;

  if coalesce(p_track_inventory, true) and v_initial > 0 then
    perform * from public.record_inventory_movement(
      p_business_id,
      v_product.id,
      'in'::public.stock_movement_type,
      v_initial,
      'Saldo inicial no cadastro do produto',
      coalesce(v_key, 'init-' || v_product.id::text)
    );

    select * into v_product
    from public.products
    where id = v_product.id;
  end if;

  return query
  select
    v_product.id,
    v_product.business_id,
    v_product.category_id,
    v_category_name,
    v_product.sku,
    v_product.barcode,
    v_product.name,
    v_product.description,
    v_product.price_cents,
    v_product.cost_cents,
    v_product.track_inventory,
    v_product.stock_quantity,
    v_product.min_stock_quantity,
    v_product.is_active,
    v_product.archived_at,
    v_product.created_at,
    v_product.updated_at;
end;
$$;

revoke all on function public.create_product_with_initial_stock(
  uuid, text, text, uuid, text, text, integer, integer, boolean, numeric, numeric, text
) from public, anon;
grant execute on function public.create_product_with_initial_stock(
  uuid, text, text, uuid, text, text, integer, integer, boolean, numeric, numeric, text
) to authenticated;
