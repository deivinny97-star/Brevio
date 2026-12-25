-- ============================================================================
-- BREVIO — FASE 1: FUNDAÇÃO DO BANCO DE DADOS (POSTGRESQL / SUPABASE)
-- ============================================================================
-- Este schema estabelece:
--   1. Identificadores UUID em todas as entidades.
--   2. Timestamps padronizados (created_at / updated_at).
--   3. Isolamento multi-tenant via business_id e business_members.
--   4. Row Level Security (RLS) obrigatório em todas as tabelas privadas.
--   5. Funções auxiliares SECURITY DEFINER para checagem de papéis no servidor.
--   6. Trilha de auditoria (audit_logs) compatível com princípios LGPD.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- ENUMS
-- ----------------------------------------------------------------------------
do $$ begin
  create type public.internal_segment_group as enum ('A', 'B', 'C', 'D');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.business_role as enum ('owner', 'manager', 'staff');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.subscription_status as enum (
    'trialing',
    'active',
    'past_due',
    'canceled',
    'paused'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.transaction_type as enum ('income', 'expense');
exception when duplicate_object then null; end $$;

-- ----------------------------------------------------------------------------
-- FUNÇÃO GENÉRICA DE ATUALIZAÇÃO DE updated_at
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. PROFILES (vinculado a auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null,
  phone text,
  avatar_url text,
  accepted_terms_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Cria o perfil automaticamente após signup no Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. SEGMENTS (Catálogo dos 12 segmentos iniciais)
--    internal_group (A/B/C/D) é apenas metadado arquitetural interno.
-- ----------------------------------------------------------------------------
create table if not exists public.segments (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null,
  module_key text not null,
  internal_group public.internal_segment_group not null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_segments_updated_at on public.segments;
create trigger trg_segments_updated_at
  before update on public.segments
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. PLANS (Estrutura comercial de planos — sem cobrança real na Fase 1)
-- ----------------------------------------------------------------------------
create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  audience_label text not null,
  description text not null,
  price_monthly_cents integer not null check (price_monthly_cents >= 0),
  currency text not null default 'BRL',
  max_businesses integer not null default 1 check (max_businesses >= 1),
  max_members integer not null default 3 check (max_members >= 1),
  features jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_plans_updated_at on public.plans;
create trigger trg_plans_updated_at
  before update on public.plans
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. BUSINESSES (Estabelecimentos cadastrados pelos clientes)
-- ----------------------------------------------------------------------------
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete restrict,
  segment_id uuid not null references public.segments(id) on delete restrict,
  name text not null check (char_length(trim(name)) >= 2),
  legal_name text,
  document_number text, -- CNPJ/CPF (dados sensíveis; proteger via RLS)
  phone text,
  email text,
  city text,
  state text,
  timezone text not null default 'America/Sao_Paulo',
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_businesses_owner_id on public.businesses(owner_id);
create index if not exists idx_businesses_segment_id on public.businesses(segment_id);

drop trigger if exists trg_businesses_updated_at on public.businesses;
create trigger trg_businesses_updated_at
  before update on public.businesses
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. BUSINESS_MEMBERS (Relação N:N entre usuários e estabelecimentos + papel)
-- ----------------------------------------------------------------------------
create table if not exists public.business_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.business_role not null default 'staff',
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (business_id, user_id)
);

create index if not exists idx_business_members_user_id on public.business_members(user_id);
create index if not exists idx_business_members_business_id on public.business_members(business_id);

drop trigger if exists trg_business_members_updated_at on public.business_members;
create trigger trg_business_members_updated_at
  before update on public.business_members
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. SUBSCRIPTIONS (Preparado para integração futura com Mercado Pago)
-- ----------------------------------------------------------------------------
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  plan_id uuid not null references public.plans(id) on delete restrict,
  status public.subscription_status not null default 'trialing',
  provider text not null default 'pending', -- Futuro: 'mercadopago'
  external_subscription_id text,
  external_customer_id text,
  current_period_start timestamptz not null default timezone('utc', now()),
  current_period_end timestamptz,
  canceled_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_subscriptions_business_id on public.subscriptions(business_id);

drop trigger if exists trg_subscriptions_updated_at on public.subscriptions;
create trigger trg_subscriptions_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. CUSTOMERS (Clientes do estabelecimento)
-- ----------------------------------------------------------------------------
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  full_name text not null,
  email text,
  phone text,
  notes text,
  consent_marketing boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_customers_business_id on public.customers(business_id);

drop trigger if exists trg_customers_updated_at on public.customers;
create trigger trg_customers_updated_at
  before update on public.customers
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. SERVICES (Catálogo base de serviços)
-- ----------------------------------------------------------------------------
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  description text,
  duration_minutes integer check (duration_minutes is null or duration_minutes > 0),
  price_cents integer not null default 0 check (price_cents >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_services_business_id on public.services(business_id);

drop trigger if exists trg_services_updated_at on public.services;
create trigger trg_services_updated_at
  before update on public.services
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. PRODUCTS (Catálogo base de produtos)
-- ----------------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  sku text,
  name text not null,
  description text,
  price_cents integer not null default 0 check (price_cents >= 0),
  stock_quantity numeric(12, 3) not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_products_business_id on public.products(business_id);

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 10. TRANSACTIONS (Movimentações financeiras base)
-- ----------------------------------------------------------------------------
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  type public.transaction_type not null,
  category text not null default 'geral',
  description text not null,
  amount_cents integer not null check (amount_cents >= 0),
  occurred_at timestamptz not null default timezone('utc', now()),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_transactions_business_id on public.transactions(business_id);
create index if not exists idx_transactions_occurred_at on public.transactions(business_id, occurred_at desc);

drop trigger if exists trg_transactions_updated_at on public.transactions;
create trigger trg_transactions_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 11. AUDIT_LOGS (Registro de ações administrativas e segurança)
--     Sem armazenamento de senhas, tokens ou dados pessoais sensíveis no payload.
-- ----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.businesses(id) on delete set null,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_audit_logs_business_id on public.audit_logs(business_id, created_at desc);

-- ============================================================================
-- FUNÇÕES AUXILIARES DE AUTORIZAÇÃO (SECURITY DEFINER)
-- ============================================================================
create or replace function public.is_business_member(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.business_members bm
    where bm.business_id = target_business_id
      and bm.user_id = auth.uid()
      and bm.is_active = true
  );
$$;

create or replace function public.has_business_role(
  target_business_id uuid,
  allowed_roles public.business_role[]
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.business_members bm
    where bm.business_id = target_business_id
      and bm.user_id = auth.uid()
      and bm.is_active = true
      and bm.role = any(allowed_roles)
  );
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.segments enable row level security;
alter table public.plans enable row level security;
alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.subscriptions enable row level security;
alter table public.customers enable row level security;
alter table public.services enable row level security;
alter table public.products enable row level security;
alter table public.transactions enable row level security;
alter table public.audit_logs enable row level security;

-- Catálogos públicos de leitura (sem dados privados)
create policy "segments_public_read" on public.segments
  for select using (is_active = true);

create policy "plans_public_read" on public.plans
  for select using (is_active = true);

-- Profiles: usuário acessa e edita apenas o próprio perfil
create policy "profiles_select_own" on public.profiles
  for select using (id = auth.uid());

create policy "profiles_update_own" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

-- Businesses: membros podem visualizar; proprietário cria/edita/exclui
create policy "businesses_select_member" on public.businesses
  for select using (public.is_business_member(id) or owner_id = auth.uid());

create policy "businesses_insert_owner" on public.businesses
  for insert with check (owner_id = auth.uid());

create policy "businesses_update_admin" on public.businesses
  for update using (public.has_business_role(id, array['owner', 'manager']::public.business_role[]))
  with check (public.has_business_role(id, array['owner', 'manager']::public.business_role[]));

create policy "businesses_delete_owner" on public.businesses
  for delete using (public.has_business_role(id, array['owner']::public.business_role[]));

-- Business Members
create policy "business_members_select_member" on public.business_members
  for select using (public.is_business_member(business_id) or user_id = auth.uid());

create policy "business_members_insert_owner" on public.business_members
  for insert with check (
    public.has_business_role(business_id, array['owner']::public.business_role[])
    or (
      user_id = auth.uid()
      and role = 'owner'
      and exists (
        select 1 from public.businesses b
        where b.id = business_id and b.owner_id = auth.uid()
      )
    )
  );

create policy "business_members_update_owner" on public.business_members
  for update using (public.has_business_role(business_id, array['owner']::public.business_role[]))
  with check (public.has_business_role(business_id, array['owner']::public.business_role[]));

create policy "business_members_delete_owner" on public.business_members
  for delete using (public.has_business_role(business_id, array['owner']::public.business_role[]));

-- Subscriptions: leitura para membros; escrita exclusiva via backend/Edge Function (service_role)
create policy "subscriptions_select_member" on public.subscriptions
  for select using (public.is_business_member(business_id));

-- Customers: membros leem e gerenciam apenas dados do próprio estabelecimento
create policy "customers_select_member" on public.customers
  for select using (public.is_business_member(business_id));

create policy "customers_insert_member" on public.customers
  for insert with check (public.is_business_member(business_id));

create policy "customers_update_member" on public.customers
  for update using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

create policy "customers_delete_admin" on public.customers
  for delete using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));

-- Services
create policy "services_select_member" on public.services
  for select using (public.is_business_member(business_id));

create policy "services_write_admin" on public.services
  for insert with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));

create policy "services_update_admin" on public.services
  for update using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]))
  with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));

create policy "services_delete_admin" on public.services
  for delete using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));

-- Products
create policy "products_select_member" on public.products
  for select using (public.is_business_member(business_id));

create policy "products_write_admin" on public.products
  for insert with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));

create policy "products_update_admin" on public.products
  for update using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]))
  with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));

create policy "products_delete_admin" on public.products
  for delete using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));

-- Transactions
create policy "transactions_select_member" on public.transactions
  for select using (public.is_business_member(business_id));

create policy "transactions_insert_member" on public.transactions
  for insert with check (public.is_business_member(business_id));

create policy "transactions_update_admin" on public.transactions
  for update using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]))
  with check (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]));

create policy "transactions_delete_owner" on public.transactions
  for delete using (public.has_business_role(business_id, array['owner']::public.business_role[]));

-- Audit logs: apenas proprietário e gerente podem ler; inserção controlada pelo servidor
create policy "audit_logs_select_admin" on public.audit_logs
  for select using (
    business_id is not null
    and public.has_business_role(business_id, array['owner', 'manager']::public.business_role[])
  );

-- ============================================================================
-- SEED INICIAL APENAS DOS CATÁLOGOS PÚBLICOS (SEM DADOS FICTÍCIOS DE CLIENTES)
-- ============================================================================
insert into public.segments (slug, name, description, module_key, internal_group, sort_order) values
  ('barbershop', 'Barbearias', 'Agenda por profissional, comandas de atendimento e controle de fidelidade.', 'barbershop', 'A', 1),
  ('beauty-salon', 'Salões de beleza', 'Agendamento de múltiplos serviços, equipe e histórico completo do cliente.', 'beauty-salon', 'A', 2),
  ('aesthetics-clinic', 'Clínicas de estética', 'Gestão de sessões, pacotes, fichas de atendimento e acompanhamento.', 'beauty-salon', 'A', 3),
  ('pet-shop', 'Pet shops', 'Controle de banho e tosa, cadastro de tutores, pets e produtos.', 'pet-shop', 'A', 4),
  ('car-wash', 'Lava-jatos', 'Fila de veículos, serviços por porte e acompanhamento de entrega.', 'car-wash', 'A', 5),
  ('workshop', 'Oficinas mecânicas', 'Ordens de serviço, histórico por veículo, peças e aprovação de orçamentos.', 'workshop', 'C', 6),
  ('clothing-store', 'Lojas de roupas', 'Catálogo com grade de tamanhos e cores, vendas e reposição de estoque.', 'retail', 'B', 7),
  ('shoe-store', 'Lojas de calçados', 'Controle por numeração, giro de modelos, caixa e clientes.', 'retail', 'B', 8),
  ('mini-market', 'Mercadinhos', 'Produtos com leitura rápida, controle de estoque e fechamento diário.', 'retail', 'B', 9),
  ('restaurant', 'Restaurantes', 'Mesas, comandas, fluxo de cozinha e indicadores operacionais.', 'food', 'D', 10),
  ('pizzeria', 'Pizzarias', 'Pedidos para salão e entrega, cardápio modular e tempo de preparo.', 'food', 'D', 11),
  ('snack-bar', 'Lanchonetes', 'Atendimento ágil de balcão, combos, adicionais e resumo diário.', 'food', 'D', 12)
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  module_key = excluded.module_key,
  internal_group = excluded.internal_group,
  sort_order = excluded.sort_order;

insert into public.plans (code, name, audience_label, description, price_monthly_cents, max_businesses, max_members, features, sort_order) values
  (
    'starter',
    'Essencial',
    'Para operações iniciando a gestão digital',
    'Base organizada para um estabelecimento com controle de clientes, serviços ou produtos e resumo financeiro.',
    7900,
    1,
    3,
    '["1 estabelecimento ativo", "Até 3 usuários na equipe", "Módulo adaptado ao segmento", "Relatórios essenciais"]'::jsonb,
    1
  ),
  (
    'pro',
    'Profissional',
    'Para negócios em crescimento estruturado',
    'Recursos ampliados de equipe, acompanhamento financeiro e permissões por função para operações diárias.',
    14900,
    3,
    10,
    '["Até 3 estabelecimentos", "Até 10 usuários na equipe", "Controle de papéis e permissões", "Histórico completo e auditoria"]'::jsonb,
    2
  ),
  (
    'enterprise',
    'Corporativo',
    'Para redes e operações multiunidade',
    'Estrutura dedicada para múltiplos segmentos e unidades sob uma mesma conta administrativa.',
    29900,
    10,
    50,
    '["Até 10 estabelecimentos", "Até 50 usuários na equipe", "Múltiplos segmentos na mesma conta", "Suporte prioritário e trilha LGPD"]'::jsonb,
    3
  )
on conflict (code) do update set
  name = excluded.name,
  audience_label = excluded.audience_label,
  description = excluded.description,
  price_monthly_cents = excluded.price_monthly_cents,
  max_businesses = excluded.max_businesses,
  max_members = excluded.max_members,
  features = excluded.features,
  sort_order = excluded.sort_order;
