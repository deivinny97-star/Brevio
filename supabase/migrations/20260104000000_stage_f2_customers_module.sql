-- ============================================================================
-- BREVIO — ETAPA F2: MÓDULO DE GESTÃO DE CLIENTES (COMPARTILHADO)
-- ============================================================================
-- Migration incremental e aditiva (compatível com PostgreSQL 15+ / Supabase).
-- NÃO altera destrutivamente migrations anteriores nem dados existentes.
--
-- Estratégia de exclusão/arquivamento:
--   Clientes utilizam arquivamento lógico (is_active + archived_at),
--   preservando integridade de futuras relações (transações, agendamentos,
--   ordens de serviço e atendimentos). Exclusão física permanece fora da
--   interface operacional e restrita no banco ao papel 'owner'.
--
-- Alterações incluídas:
--   1. Colunas is_active, archived_at e phone_normalized (gerada para busca
--      rápida por dígitos) em public.customers.
--   2. Constraints de integridade e minimização/limites (nome, e-mail, notas).
--   3. Índices compostos para listagem, filtros e busca por estabelecimento.
--   4. Endurecimento RLS (princípio do menor privilégio):
--        - SELECT: membros ativos (owner, manager, staff).
--        - INSERT: membros ativos (owner, manager, staff).
--        - UPDATE (edição e arquivamento/reativação): apenas owner e manager.
--        - DELETE (exclusão física excepcional): apenas owner.
--   5. Trigger de consistência archived_at + trigger de auditoria sem PII.
--   6. RPC parametrizada (SECURITY INVOKER) search_business_customers para
--      pesquisa, filtro e paginação no servidor sem concatenação de filtros.
--
-- ESTRATÉGIA DE ROLLBACK (ambiente controlado):
--   -- drop function if exists public.search_business_customers(uuid, text, text, integer, integer);
--   -- drop trigger if exists trg_customers_audit_status on public.customers;
--   -- drop function if exists public.log_customer_status_change();
--   -- drop trigger if exists trg_customers_archive_timestamp on public.customers;
--   -- drop function if exists public.sync_customer_archive_timestamp();
--   -- drop policy if exists "customers_delete_owner" on public.customers;
--   -- create policy "customers_delete_admin" on public.customers for delete
--   --   using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));
--   -- drop policy if exists "customers_update_admin" on public.customers;
--   -- create policy "customers_update_member" on public.customers for update
--   --   using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));
--   -- drop index if exists idx_customers_business_active_created;
--   -- drop index if exists idx_customers_business_lower_name;
--   -- drop index if exists idx_customers_business_lower_email;
--   -- drop index if exists idx_customers_business_phone_norm;
--   -- alter table public.customers drop constraint if exists chk_customers_full_name_length;
--   -- alter table public.customers drop constraint if exists chk_customers_notes_length;
--   -- alter table public.customers drop constraint if exists chk_customers_email_format;
--   -- alter table public.customers drop column if exists phone_normalized;
--   -- alter table public.customers drop column if exists archived_at;
--   -- alter table public.customers drop column if exists is_active;
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. COLUNAS DE ARQUIVAMENTO LÓGICO E NORMALIZAÇÃO DE TELEFONE
-- ----------------------------------------------------------------------------
alter table public.customers
  add column if not exists is_active boolean not null default true,
  add column if not exists archived_at timestamptz,
  add column if not exists phone_normalized text generated always as (
    nullif(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), '')
  ) stored;

-- ----------------------------------------------------------------------------
-- 2. CONSTRAINTS DE INTEGRIDADE E LIMITES DE TAMANHO
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'chk_customers_full_name_length'
      and conrelid = 'public.customers'::regclass
  ) then
    alter table public.customers
      add constraint chk_customers_full_name_length
      check (char_length(trim(full_name)) >= 2 and char_length(full_name) <= 120) not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'chk_customers_notes_length'
      and conrelid = 'public.customers'::regclass
  ) then
    alter table public.customers
      add constraint chk_customers_notes_length
      check (notes is null or char_length(notes) <= 1000) not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'chk_customers_email_format'
      and conrelid = 'public.customers'::regclass
  ) then
    alter table public.customers
      add constraint chk_customers_email_format
      check (
        email is null
        or email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
      ) not valid;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 3. ÍNDICES PARA BUSCA, FILTRO E PAGINAÇÃO POR ESTABELECIMENTO
-- ----------------------------------------------------------------------------
create index if not exists idx_customers_business_active_created
  on public.customers (business_id, is_active, created_at desc);

create index if not exists idx_customers_business_lower_name
  on public.customers (business_id, lower(full_name));

create index if not exists idx_customers_business_lower_email
  on public.customers (business_id, lower(email))
  where email is not null;

create index if not exists idx_customers_business_phone_norm
  on public.customers (business_id, phone_normalized)
  where phone_normalized is not null;

-- ----------------------------------------------------------------------------
-- 4. ENDURECIMENTO DE POLÍTICAS RLS (MENOR PRIVILÉGIO)
-- ----------------------------------------------------------------------------
-- SELECT e INSERT: membros ativos (owner, manager, staff) do estabelecimento.
-- UPDATE (edição e arquivamento/reativação): somente owner e manager.
-- DELETE (exclusão física excepcional): somente owner.
drop policy if exists "customers_update_member" on public.customers;
drop policy if exists "customers_update_admin" on public.customers;
create policy "customers_update_admin" on public.customers
  for update
  using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]))
  with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));

drop policy if exists "customers_delete_admin" on public.customers;
drop policy if exists "customers_delete_owner" on public.customers;
create policy "customers_delete_owner" on public.customers
  for delete
  using (public.has_business_role(business_id, array['owner']::public.business_role[]));

-- ----------------------------------------------------------------------------
-- 5. TRIGGERS: TIMESTAMP DE ARQUIVAMENTO E AUDITORIA SEM PII
-- ----------------------------------------------------------------------------
create or replace function public.sync_customer_archive_timestamp()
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

drop trigger if exists trg_customers_archive_timestamp on public.customers;
create trigger trg_customers_archive_timestamp
  before insert or update of is_active on public.customers
  for each row execute function public.sync_customer_archive_timestamp();

-- Registra apenas o evento de status em audit_logs (sem nome, e-mail, telefone ou notas).
create or replace function public.log_customer_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_active is distinct from old.is_active then
    insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
    values (
      new.business_id,
      auth.uid(),
      case when new.is_active then 'customer_reactivated' else 'customer_archived' end,
      'customers',
      new.id,
      jsonb_build_object('is_active', new.is_active)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_customers_audit_status on public.customers;
create trigger trg_customers_audit_status
  after update of is_active on public.customers
  for each row execute function public.log_customer_status_change();

-- ----------------------------------------------------------------------------
-- 6. RPC DE BUSCA, FILTRO E PAGINAÇÃO NO SERVIDOR (SECURITY INVOKER)
-- ----------------------------------------------------------------------------
-- Executa com as permissões do usuário autenticado (RLS integralmente ativo).
-- Utiliza parâmetros SQL nativos sem concatenação de filtros PostgREST.
create or replace function public.search_business_customers(
  p_business_id uuid,
  p_search text default null,
  p_status text default 'active',
  p_page integer default 1,
  p_page_size integer default 20
)
returns table (
  id uuid,
  business_id uuid,
  full_name text,
  phone text,
  email text,
  notes text,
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
  v_digits text;
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_page_size integer := least(50, greatest(1, coalesce(p_page_size, 20)));
  v_offset integer := (v_page - 1) * v_page_size;
begin
  if auth.uid() is null then
    raise exception 'Usuário não autenticado.'
      using errcode = '42501';
  end if;

  if not public.is_business_member(p_business_id) then
    raise exception 'Acesso negado aos clientes deste estabelecimento.'
      using errcode = '42501';
  end if;

  if v_status not in ('active', 'archived', 'all') then
    raise exception 'Filtro de status inválido.'
      using errcode = '22023';
  end if;

  if v_term <> '' then
    v_escaped_like := '%' || replace(replace(replace(v_term, '\', '\\'), '%', '\%'), '_', '\_') || '%';
    v_digits := nullif(regexp_replace(v_term, '[^0-9]', '', 'g'), '');
  end if;

  return query
  with filtered as (
    select
      c.id,
      c.business_id,
      c.full_name,
      c.phone,
      c.email,
      c.notes,
      c.is_active,
      c.archived_at,
      c.created_at,
      c.updated_at,
      count(*) over() as total_count
    from public.customers c
    where c.business_id = p_business_id
      and (
        v_status = 'all'
        or (v_status = 'active' and c.is_active = true)
        or (v_status = 'archived' and c.is_active = false)
      )
      and (
        v_term = ''
        or c.full_name ilike v_escaped_like escape '\'
        or coalesce(c.email, '') ilike v_escaped_like escape '\'
        or coalesce(c.phone, '') ilike v_escaped_like escape '\'
        or (v_digits is not null and coalesce(c.phone_normalized, '') like ('%' || v_digits || '%'))
      )
  )
  select
    f.id,
    f.business_id,
    f.full_name,
    f.phone,
    f.email,
    f.notes,
    f.is_active,
    f.archived_at,
    f.created_at,
    f.updated_at,
    f.total_count
  from filtered f
  order by f.created_at desc, f.full_name asc
  limit v_page_size
  offset v_offset;
end;
$$;

revoke all on function public.search_business_customers(uuid, text, text, integer, integer) from public, anon;
grant execute on function public.search_business_customers(uuid, text, text, integer, integer) to authenticated;
