-- ============================================================================
-- BREVIO — ETAPA A: ENDURECIMENTO DO BANCO DE DADOS E SEGURANÇA RLS
-- ============================================================================
-- Migration versionada e aditiva (NÃO altera destrutivamente a migration inicial).
-- Compatível com Supabase / PostgreSQL 15+.
--
-- Correções implementadas:
--   1. Isolamento multiestabelecimento estrito em transactions.customer_id
--      (UNIQUE composta + FK composta + validação nas policies INSERT/UPDATE).
--   2. Imutabilidade de business_id em tabelas multi-tenant.
--   3. Restrição de colunas sensíveis em businesses (owner_id, segment_id,
--      is_active) exclusivamente ao papel 'owner'.
--   4. Criação atômica do proprietário em business_members via trigger
--      AFTER INSERT em businesses (sem risco de estabelecimento órfão).
--   5. Proteção concorrente contra remoção/rebaixamento do último owner ativo
--      usando lock de linha (SELECT ... FOR UPDATE) em public.businesses.
--   6. Proteção de profiles.email contra edição arbitrária e sincronização
--      automática com auth.users.email.
--   7. Validação de transactions.created_by contra falsificação de autoria.
--   8. Registro automático de ações administrativas sensíveis em audit_logs
--      (sem dados pessoais sensíveis).
--
-- ESTRATÉGIA DE ROLLBACK (caso necessário reverter em ambiente controlado):
--   -- drop trigger if exists trg_business_members_audit on public.business_members;
--   -- drop trigger if exists trg_businesses_audit on public.businesses;
--   -- drop trigger if exists on_auth_user_email_updated on auth.users;
--   -- drop trigger if exists trg_profiles_protect_email on public.profiles;
--   -- drop trigger if exists trg_business_members_protect_last_owner on public.business_members;
--   -- drop trigger if exists trg_business_members_immutable on public.business_members;
--   -- drop trigger if exists trg_businesses_created_owner on public.businesses;
--   -- drop trigger if exists trg_businesses_protect_sensitive_fields on public.businesses;
--   -- drop trigger if exists trg_transactions_immutable_tenant on public.transactions;
--   -- drop trigger if exists trg_products_immutable_tenant on public.products;
--   -- drop trigger if exists trg_services_immutable_tenant on public.services;
--   -- drop trigger if exists trg_customers_immutable_tenant on public.customers;
--   -- drop trigger if exists trg_subscriptions_immutable_tenant on public.subscriptions;
--   -- alter table public.transactions drop constraint if exists fk_transactions_customer_same_business;
--   -- alter table public.transactions add constraint transactions_customer_id_fkey
--   --   foreign key (customer_id) references public.customers(id) on delete set null;
--   -- alter table public.customers drop constraint if exists uq_customers_id_business_id;
--   -- (Restaurar policies anteriores da migration 20260101000000_phase1_foundation.sql)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ISOLAMENTO MULTIESTABELECIMENTO EM TRANSACTIONS.CUSTOMER_ID
-- ----------------------------------------------------------------------------
-- Aborta explicitamente se já existirem registros cross-tenant inconsistentes.
do $$
begin
  if exists (
    select 1
    from public.transactions t
    join public.customers c on c.id = t.customer_id
    where t.customer_id is not null
      and c.business_id <> t.business_id
  ) then
    raise exception 'Foram detectadas transações vinculadas a clientes de outro estabelecimento. Corrija os dados antes de aplicar esta migration.';
  end if;
end $$;

-- Índice único composto necessário para a chave estrangeira composta.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'uq_customers_id_business_id'
      and conrelid = 'public.customers'::regclass
  ) then
    alter table public.customers
      add constraint uq_customers_id_business_id unique (id, business_id);
  end if;
end $$;

-- Remove FK simples antiga (se existir) e cria FK composta (customer_id, business_id).
alter table public.transactions
  drop constraint if exists transactions_customer_id_fkey;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'fk_transactions_customer_same_business'
      and conrelid = 'public.transactions'::regclass
  ) then
    -- MATCH SIMPLE: permite customer_id IS NULL sem exigir linha em customers;
    -- quando customer_id IS NOT NULL, exige que (customer_id, business_id) exista.
    -- ON DELETE SET NULL (customer_id) requer PostgreSQL 15+ (padrão Supabase).
    alter table public.transactions
      add constraint fk_transactions_customer_same_business
      foreign key (customer_id, business_id)
      references public.customers(id, business_id)
      on delete set null (customer_id);
  end if;
end $$;

-- Defesa em profundidade nas policies de transactions (INSERT/UPDATE).
drop policy if exists "transactions_insert_member" on public.transactions;
create policy "transactions_insert_member" on public.transactions
  for insert
  with check (
    public.is_business_member(business_id)
    and (created_by is null or created_by = auth.uid())
    and (
      customer_id is null
      or exists (
        select 1
        from public.customers c
        where c.id = transactions.customer_id
          and c.business_id = transactions.business_id
      )
    )
  );

drop policy if exists "transactions_update_admin" on public.transactions;
create policy "transactions_update_admin" on public.transactions
  for update
  using (public.has_business_role(business_id, array['owner', 'manager']::public.business_role[]))
  with check (
    public.has_business_role(business_id, array['owner', 'manager']::public.business_role[])
    and (
      customer_id is null
      or exists (
        select 1
        from public.customers c
        where c.id = transactions.customer_id
          and c.business_id = transactions.business_id
      )
    )
  );

-- ----------------------------------------------------------------------------
-- 2. IMUTABILIDADE DE business_id EM ENTIDADES MULTI-TENANT
-- ----------------------------------------------------------------------------
create or replace function public.prevent_business_id_change()
returns trigger
language plpgsql
as $$
begin
  if new.business_id is distinct from old.business_id then
    raise exception 'Não é permitido transferir este registro para outro estabelecimento.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_customers_immutable_tenant on public.customers;
create trigger trg_customers_immutable_tenant
  before update on public.customers
  for each row execute function public.prevent_business_id_change();

drop trigger if exists trg_services_immutable_tenant on public.services;
create trigger trg_services_immutable_tenant
  before update on public.services
  for each row execute function public.prevent_business_id_change();

drop trigger if exists trg_products_immutable_tenant on public.products;
create trigger trg_products_immutable_tenant
  before update on public.products
  for each row execute function public.prevent_business_id_change();

drop trigger if exists trg_transactions_immutable_tenant on public.transactions;
create trigger trg_transactions_immutable_tenant
  before update on public.transactions
  for each row execute function public.prevent_business_id_change();

drop trigger if exists trg_subscriptions_immutable_tenant on public.subscriptions;
create trigger trg_subscriptions_immutable_tenant
  before update on public.subscriptions
  for each row execute function public.prevent_business_id_change();

-- Impede troca de business_id ou user_id em um vínculo de membro existente.
create or replace function public.prevent_business_member_reassignment()
returns trigger
language plpgsql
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

drop trigger if exists trg_business_members_immutable on public.business_members;
create trigger trg_business_members_immutable
  before update on public.business_members
  for each row execute function public.prevent_business_member_reassignment();

-- ----------------------------------------------------------------------------
-- 3. RESTRIÇÃO DE COLUNAS SENSÍVEIS EM BUSINESSES (owner_id, segment_id, is_active)
-- ----------------------------------------------------------------------------
-- Gerentes continuam podendo editar dados cadastrais comuns (nome, contato,
-- cidade, estado, fuso horário). Apenas 'owner' (ou operação privilegiada do
-- servidor/service_role) pode alterar owner_id, segment_id ou is_active.
create or replace function public.protect_business_sensitive_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  is_privileged boolean;
begin
  is_privileged :=
    coalesce(auth.role(), '') = 'service_role'
    or (auth.uid() is null and session_user in ('postgres', 'supabase_admin'));

  if new.owner_id is distinct from old.owner_id
     or new.segment_id is distinct from old.segment_id
     or new.is_active is distinct from old.is_active then

    if not is_privileged
       and not public.has_business_role(old.id, array['owner']::public.business_role[]) then
      raise exception 'Apenas o proprietário pode alterar owner_id, segment_id ou is_active.'
        using errcode = '42501';
    end if;

    -- Se o proprietário transferir owner_id, exige que o novo titular já seja
    -- um membro owner ativo do estabelecimento para manter consistência.
    if new.owner_id is distinct from old.owner_id and not is_privileged then
      if not exists (
        select 1
        from public.business_members bm
        where bm.business_id = old.id
          and bm.user_id = new.owner_id
          and bm.role = 'owner'
          and bm.is_active = true
      ) then
        raise exception 'O novo proprietário deve ser um membro ativo com papel owner neste estabelecimento.'
          using errcode = '23514';
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_businesses_protect_sensitive_fields on public.businesses;
create trigger trg_businesses_protect_sensitive_fields
  before update on public.businesses
  for each row execute function public.protect_business_sensitive_fields();

-- Mantém explícita a policy de atualização administrativa.
drop policy if exists "businesses_update_admin" on public.businesses;
create policy "businesses_update_admin" on public.businesses
  for update
  using (public.has_business_role(id, array['owner', 'manager']::public.business_role[]))
  with check (public.has_business_role(id, array['owner', 'manager']::public.business_role[]));

-- ----------------------------------------------------------------------------
-- 4. CRIAÇÃO ATÔMICA DO PROPRIETÁRIO EM BUSINESS_MEMBERS
-- ----------------------------------------------------------------------------
-- Executa dentro da mesma transação do INSERT em public.businesses.
-- Se falhar a criação do vínculo, o INSERT do estabelecimento é revertido.
create or replace function public.handle_business_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.business_members (business_id, user_id, role, is_active)
  values (new.id, new.owner_id, 'owner', true)
  on conflict (business_id, user_id) do update
    set role = 'owner',
        is_active = true;

  insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
  values (
    new.id,
    coalesce(auth.uid(), new.owner_id),
    'business_created',
    'businesses',
    new.id,
    jsonb_build_object('segment_id', new.segment_id)
  );

  return new;
end;
$$;

drop trigger if exists trg_businesses_created_owner on public.businesses;
create trigger trg_businesses_created_owner
  after insert on public.businesses
  for each row execute function public.handle_business_created();

-- Backfill seguro e idempotente para qualquer estabelecimento pré-existente
-- sem registro correspondente de proprietário em business_members.
insert into public.business_members (business_id, user_id, role, is_active)
select b.id, b.owner_id, 'owner'::public.business_role, true
from public.businesses b
where not exists (
  select 1
  from public.business_members bm
  where bm.business_id = b.id
    and bm.user_id = b.owner_id
);

-- Com o trigger atômico ativo, apenas um owner existente pode inserir membros.
drop policy if exists "business_members_insert_owner" on public.business_members;
create policy "business_members_insert_owner" on public.business_members
  for insert
  with check (
    public.has_business_role(business_id, array['owner']::public.business_role[])
  );

-- ----------------------------------------------------------------------------
-- 5. PROTEÇÃO CONCORRENTE DO ÚLTIMO PROPRIETÁRIO ATIVO
-- ----------------------------------------------------------------------------
-- Utiliza SELECT ... FOR UPDATE na linha pai de public.businesses para
-- serializar transações concorrentes que tentem remover ou rebaixar owners.
create or replace function public.protect_last_business_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  other_active_owners integer;
  parent_exists boolean;
begin
  -- Atua apenas quando o registro afetado era um proprietário ativo.
  if old.role <> 'owner' or old.is_active is not true then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  -- Se for UPDATE que preserva role = 'owner' e is_active = true, permite.
  if tg_op = 'UPDATE' and new.role = 'owner' and new.is_active is true then
    return new;
  end if;

  -- Lock pessimista no estabelecimento para evitar condição de corrida.
  perform 1
  from public.businesses b
  where b.id = old.business_id
  for update;

  parent_exists := found;

  -- Se a linha pai não existe mais (ex.: ON DELETE CASCADE ao excluir o negócio),
  -- permite concluir a exclusão em cascata.
  if tg_op = 'DELETE' and not parent_exists then
    return old;
  end if;

  select count(*)
  into other_active_owners
  from public.business_members bm
  where bm.business_id = old.business_id
    and bm.id <> old.id
    and bm.role = 'owner'
    and bm.is_active = true;

  if other_active_owners = 0 then
    raise exception 'O estabelecimento precisa manter pelo menos um proprietário ativo.'
      using errcode = '23514';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_business_members_protect_last_owner on public.business_members;
create trigger trg_business_members_protect_last_owner
  before update or delete on public.business_members
  for each row execute function public.protect_last_business_owner();

-- ----------------------------------------------------------------------------
-- 6. SINCRONIZAÇÃO E PROTEÇÃO DE PROFILES.EMAIL
-- ----------------------------------------------------------------------------
-- Impede que usuários autenticados alterem profiles.email diretamente pela API.
-- A atualização deve ocorrer pelo fluxo verificado do Supabase Auth (auth.users).
create or replace function public.protect_profile_identity_fields()
returns trigger
language plpgsql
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
    or current_user in ('postgres', 'supabase_admin');

  if new.email is distinct from old.email and not is_privileged then
    raise exception 'Alteração direta de e-mail não permitida. Utilize o fluxo seguro do Supabase Auth.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_profiles_protect_email on public.profiles;
create trigger trg_profiles_protect_email
  before update on public.profiles
  for each row execute function public.protect_profile_identity_fields();

-- Sincroniza profiles.email sempre que auth.users.email for alterado via Auth.
create or replace function public.handle_auth_user_email_updated()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles
    set email = coalesce(new.email, old.email)
    where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row execute function public.handle_auth_user_email_updated();

-- Garante consistência de registros já existentes.
update public.profiles p
set email = u.email
from auth.users u
where u.id = p.id
  and u.email is not null
  and p.email is distinct from u.email;

-- ----------------------------------------------------------------------------
-- 7. AUDITORIA AUTOMÁTICA DE OPERAÇÕES ADMINISTRATIVAS (SEM PII SENSÍVEL)
-- ----------------------------------------------------------------------------
create or replace function public.log_business_admin_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  changed_fields text[] := array[]::text[];
begin
  if new.owner_id is distinct from old.owner_id then
    changed_fields := array_append(changed_fields, 'owner_id');
  end if;
  if new.segment_id is distinct from old.segment_id then
    changed_fields := array_append(changed_fields, 'segment_id');
  end if;
  if new.is_active is distinct from old.is_active then
    changed_fields := array_append(changed_fields, 'is_active');
  end if;

  if array_length(changed_fields, 1) > 0 then
    insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
    values (
      new.id,
      auth.uid(),
      'business_sensitive_update',
      'businesses',
      new.id,
      jsonb_build_object('changed_fields', changed_fields)
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_businesses_audit on public.businesses;
create trigger trg_businesses_audit
  after update on public.businesses
  for each row execute function public.log_business_admin_change();

create or replace function public.log_business_member_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_id uuid;
  target_business_id uuid;
  action_name text;
  meta jsonb;
begin
  if tg_op = 'INSERT' then
    target_id := new.id;
    target_business_id := new.business_id;
    action_name := 'member_added';
    meta := jsonb_build_object('role', new.role, 'is_active', new.is_active);
  elsif tg_op = 'UPDATE' then
    if new.role is not distinct from old.role and new.is_active is not distinct from old.is_active then
      return new;
    end if;
    target_id := new.id;
    target_business_id := new.business_id;
    action_name := 'member_updated';
    meta := jsonb_build_object(
      'previous_role', old.role,
      'new_role', new.role,
      'is_active', new.is_active
    );
  else
    target_id := old.id;
    target_business_id := old.business_id;
    action_name := 'member_removed';
    meta := jsonb_build_object('previous_role', old.role);
  end if;

  -- Evita violar FK se o estabelecimento estiver sendo excluído em cascata.
  if exists (select 1 from public.businesses b where b.id = target_business_id) then
    insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
    values (target_business_id, auth.uid(), action_name, 'business_members', target_id, meta);
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_business_members_audit on public.business_members;
create trigger trg_business_members_audit
  after insert or update or delete on public.business_members
  for each row execute function public.log_business_member_change();
