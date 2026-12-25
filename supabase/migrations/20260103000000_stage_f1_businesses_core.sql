-- ============================================================================
-- BREVIO — ETAPA F1: NÚCLEO OPERACIONAL E GERENCIAMENTO DE ESTABELECIMENTOS
-- ============================================================================
-- Migration incremental e aditiva (compatível com PostgreSQL 15+ / Supabase).
-- NÃO altera destrutivamente dados ou migrations anteriores.
--
-- Alterações incluídas:
--   1. Colunas opcionais em public.businesses (description, address, postal_code)
--      e constraints leves de formato para state (UF) e postal_code (CEP).
--   2. Padronização e endurecimento de search_path nas funções utilitárias
--      SECURITY INVOKER e alinhamento de checagem privilegiada
--      (session_user) em protect_business_sensitive_fields e
--      protect_profile_identity_fields.
--   3. RPC transacional public.create_business_with_owner(...) garantindo
--      validação de segmento no servidor, criação atômica de businesses +
--      vínculo owner em business_members + registro em audit_logs.
--   4. RPC controlada public.get_business_members(target_business_id) para
--      listagem segura da equipe respeitando menor privilégio (oculta e-mail
--      de terceiros para membros com papel staff).
--
-- ESTRATÉGIA DE ROLLBACK (caso necessário reverter em ambiente controlado):
--   -- drop function if exists public.get_business_members(uuid);
--   -- drop function if exists public.create_business_with_owner(text, text, text, text, text, text, text, text, text, text);
--   -- alter table public.businesses drop constraint if exists chk_businesses_state_uf;
--   -- alter table public.businesses drop constraint if exists chk_businesses_postal_code_digits;
--   -- alter table public.businesses drop column if exists postal_code;
--   -- alter table public.businesses drop column if exists address;
--   -- alter table public.businesses drop column if exists description;
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CAMPOS OPCIONAIS DE CADASTRO EM PUBLIC.BUSINESSES
-- ----------------------------------------------------------------------------
alter table public.businesses
  add column if not exists description text,
  add column if not exists address text,
  add column if not exists postal_code text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'chk_businesses_state_uf'
      and conrelid = 'public.businesses'::regclass
  ) then
    alter table public.businesses
      add constraint chk_businesses_state_uf
      check (state is null or state ~ '^[A-Z]{2}$');
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'chk_businesses_postal_code_digits'
      and conrelid = 'public.businesses'::regclass
  ) then
    alter table public.businesses
      add constraint chk_businesses_postal_code_digits
      check (postal_code is null or postal_code ~ '^[0-9]{8}$');
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 2. ENDURECIMENTO DE SEARCH_PATH E PADRONIZAÇÃO DE CHECAGEM PRIVILEGIADA
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create or replace function public.prevent_business_id_change()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.business_id is distinct from old.business_id then
    raise exception 'Não é permitido transferir este registro para outro estabelecimento.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.prevent_business_member_reassignment()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.business_id is distinct from old.business_id
     or new.user_id is distinct from old.user_id then
    raise exception 'Não é permitido alterar o vínculo de usuário ou estabelecimento deste membro.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Padronizado para session_user (consistente com protect_business_sensitive_fields).
create or replace function public.protect_profile_identity_fields()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  is_privileged boolean;
begin
  if new.id is distinct from old.id then
    raise exception 'Não é permitido alterar o identificador do perfil.'
      using errcode = '42501';
  end if;

  is_privileged :=
    coalesce(auth.role(), '') = 'service_role'
    or (auth.uid() is null and session_user in ('postgres', 'supabase_admin'));

  if new.email is distinct from old.email and not is_privileged then
    raise exception 'Alteração direta de e-mail não permitida. Utilize o fluxo seguro do Supabase Auth.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. RPC ATÔMICA DE CRIAÇÃO DE ESTABELECIMENTO + VÍNCULO DE PROPRIETÁRIO
-- ----------------------------------------------------------------------------
-- Resolve segment_id no servidor via slug ativo, exige usuário autenticado
-- (auth.uid()), grava em public.businesses e garante o vínculo 'owner' em
-- public.business_members dentro da mesma transação.
create or replace function public.create_business_with_owner(
  p_name text,
  p_segment_slug text,
  p_description text default null,
  p_phone text default null,
  p_email text default null,
  p_address text default null,
  p_city text default null,
  p_state text default null,
  p_postal_code text default null,
  p_timezone text default 'America/Sao_Paulo'
)
returns table (
  id uuid,
  owner_id uuid,
  segment_id uuid,
  segment_slug text,
  segment_name text,
  module_key text,
  name text,
  description text,
  legal_name text,
  phone text,
  email text,
  address text,
  city text,
  state text,
  postal_code text,
  timezone text,
  is_active boolean,
  membership_id uuid,
  role public.business_role,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_segment record;
  v_name text := trim(coalesce(p_name, ''));
  v_description text := nullif(trim(coalesce(p_description, '')), '');
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_address text := nullif(trim(coalesce(p_address, '')), '');
  v_city text := nullif(trim(coalesce(p_city, '')), '');
  v_state text := nullif(upper(trim(coalesce(p_state, ''))), '');
  v_postal_code text := nullif(regexp_replace(coalesce(p_postal_code, ''), '[^0-9]', '', 'g'), '');
  v_timezone text := coalesce(nullif(trim(coalesce(p_timezone, '')), ''), 'America/Sao_Paulo');
  v_business public.businesses%rowtype;
  v_membership_id uuid;
begin
  if v_user_id is null then
    raise exception 'Usuário não autenticado.'
      using errcode = '42501';
  end if;

  if char_length(v_name) < 2 then
    raise exception 'Informe o nome do estabelecimento com pelo menos 2 caracteres.'
      using errcode = '22023';
  end if;

  if v_state is not null and v_state !~ '^[A-Z]{2}$' then
    raise exception 'Informe uma sigla de estado (UF) válida com 2 letras.'
      using errcode = '22023';
  end if;

  if v_postal_code is not null and v_postal_code !~ '^[0-9]{8}$' then
    raise exception 'Informe um CEP válido com 8 dígitos.'
      using errcode = '22023';
  end if;

  if v_email is not null and v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Informe um e-mail comercial válido.'
      using errcode = '22023';
  end if;

  select s.id, s.slug, s.name, s.module_key
  into v_segment
  from public.segments s
  where s.slug = trim(coalesce(p_segment_slug, ''))
    and s.is_active = true
  limit 1;

  if v_segment.id is null then
    raise exception 'Segmento inválido ou inativo.'
      using errcode = '22023';
  end if;

  -- Inserção em public.businesses dispara atomicamente trg_businesses_created_owner
  -- que cria o vínculo 'owner' em business_members e o evento em audit_logs.
  insert into public.businesses (
    owner_id,
    segment_id,
    name,
    description,
    phone,
    email,
    address,
    city,
    state,
    postal_code,
    timezone,
    is_active
  )
  values (
    v_user_id,
    v_segment.id,
    v_name,
    v_description,
    v_phone,
    v_email,
    v_address,
    v_city,
    v_state,
    v_postal_code,
    v_timezone,
    true
  )
  returning * into v_business;

  -- Garantia explícita de consistência caso o trigger tenha sido desabilitado externamente.
  select bm.id
  into v_membership_id
  from public.business_members bm
  where bm.business_id = v_business.id
    and bm.user_id = v_user_id
    and bm.role = 'owner'
    and bm.is_active = true
  limit 1;

  if v_membership_id is null then
    raise exception 'Falha ao criar o vínculo atômico de proprietário.'
      using errcode = '23514';
  end if;

  return query
  select
    v_business.id,
    v_business.owner_id,
    v_business.segment_id,
    v_segment.slug,
    v_segment.name,
    v_segment.module_key,
    v_business.name,
    v_business.description,
    v_business.legal_name,
    v_business.phone,
    v_business.email,
    v_business.address,
    v_business.city,
    v_business.state,
    v_business.postal_code,
    v_business.timezone,
    v_business.is_active,
    v_membership_id,
    'owner'::public.business_role,
    v_business.created_at,
    v_business.updated_at;
end;
$$;

revoke all on function public.create_business_with_owner(
  text, text, text, text, text, text, text, text, text, text
) from public, anon;

grant execute on function public.create_business_with_owner(
  text, text, text, text, text, text, text, text, text, text
) to authenticated;

-- ----------------------------------------------------------------------------
-- 4. RPC CONTROLADA PARA LISTAGEM DE MEMBROS DO ESTABELECIMENTO
-- ----------------------------------------------------------------------------
-- Como public.profiles restringe SELECT ao próprio titular (id = auth.uid()),
-- esta RPC expõe apenas o mínimo necessário para membros autorizados do mesmo
-- estabelecimento. O e-mail de terceiros é ocultado para o papel 'staff'.
create or replace function public.get_business_members(target_business_id uuid)
returns table (
  membership_id uuid,
  business_id uuid,
  user_id uuid,
  role public.business_role,
  is_active boolean,
  full_name text,
  email text,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_can_view_emails boolean;
begin
  if auth.uid() is null then
    raise exception 'Usuário não autenticado.'
      using errcode = '42501';
  end if;

  if not public.is_business_member(target_business_id) then
    raise exception 'Acesso negado aos membros deste estabelecimento.'
      using errcode = '42501';
  end if;

  v_can_view_emails := public.has_business_role(
    target_business_id,
    array['owner', 'manager']::public.business_role[]
  );

  return query
  select
    bm.id as membership_id,
    bm.business_id,
    bm.user_id,
    bm.role,
    bm.is_active,
    coalesce(nullif(trim(p.full_name), ''), 'Membro sem nome') as full_name,
    case
      when bm.user_id = auth.uid() or v_can_view_emails then p.email
      else null
    end as email,
    bm.created_at,
    bm.updated_at
  from public.business_members bm
  join public.profiles p on p.id = bm.user_id
  where bm.business_id = target_business_id
  order by
    case bm.role
      when 'owner' then 1
      when 'manager' then 2
      else 3
    end,
    bm.is_active desc,
    bm.created_at asc;
end;
$$;

revoke all on function public.get_business_members(uuid) from public, anon;
grant execute on function public.get_business_members(uuid) to authenticated;
