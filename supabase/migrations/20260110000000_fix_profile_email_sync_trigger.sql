-- ============================================================================
-- BREVIO — MIGRATION CORRETIVA: SINCRONIZAÇÃO SEGURA DE PROFILES.EMAIL
-- ============================================================================
-- Corrige a regressão introduzida em 20260103000000_stage_f1_businesses_core.sql:
--   A função public.protect_profile_identity_fields() passou a exigir:
--     (auth.uid() is null and session_user in ('postgres', 'supabase_admin'))
--   Isso quebrava a sincronização legítima originada por auth.users.email
--   (handle_auth_user_email_updated SECURITY DEFINER) em dois cenários reais:
--     1. No Supabase Auth (GoTrue), session_user é 'supabase_auth_admin' (não
--        'postgres'/'supabase_admin'), mesmo quando o trigger SECURITY DEFINER
--        executa com o papel do proprietário da função (current_user).
--     2. Quando request.jwt.claims permanece preenchido na sessão (ex.: durante
--        testes SQL após RESET ROLE ou fluxos com contexto JWT), auth.uid() não
--        é NULL e bloqueia até a sincronização legítima.
--
-- SOLUÇÃO (zero variáveis de sessão/GUC manipuláveis pelo usuário):
--   1. Mantém public.protect_profile_identity_fields() como SECURITY INVOKER
--      para que current_user reflita o chamador real no kernel do PostgreSQL.
--   2. Bloqueia imediatamente qualquer alteração de profiles.id.
--   3. Permite que campos não relacionados a e-mail (ex.: full_name, phone)
--      continuem sendo atualizados normalmente pelo titular.
--   4. Para alteração de profiles.email, exige AMBOS:
--        a) current_user privilegiado real ('postgres', 'supabase_admin',
--           'service_role' ou o proprietário efetivo de
--           public.handle_auth_user_email_updated()) — nunca session_user,
--           auth.role() ou GUCs customizados; e
--        b) correspondência exata com a fonte autoritativa auth.users.email
--           para o mesmo UUID (old.id).
--   5. Não remove triggers, não desativa RLS, não enfraquece permissões e
--      revoga EXECUTE direto das funções de trigger para public/anon/authenticated.
--
-- NOTA: Migration estritamente versionada e aditiva. Migrations anteriores
-- já aplicadas remotamente permanecem intactas.
--
-- ESTRATÉGIA DE ROLLBACK:
--   Aplicar nova migration corretiva (nunca remover o trigger de proteção nem
--   liberar UPDATE direto em profiles.email para usuários autenticados).
-- ============================================================================

-- 1. Trigger de sincronização auth.users.email -> public.profiles.email
--    Mantido como SECURITY DEFINER com search_path restrito.
create or replace function public.handle_auth_user_email_updated()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.email is distinct from old.email and new.email is not null then
    update public.profiles
    set email = new.email
    where id = new.id
      and email is distinct from new.email;
  end if;
  return new;
end;
$$;

revoke all on function public.handle_auth_user_email_updated() from public, anon, authenticated;

-- 2. Proteção de identidade e e-mail em public.profiles
--    IMPORTANTÍSSIMO: deve permanecer SECURITY INVOKER para que current_user
--    identifique corretamente o chamador (authenticated vs. trigger SECURITY DEFINER).
create or replace function public.protect_profile_identity_fields()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_sync_owner name;
  v_is_trusted_caller boolean := false;
  v_matches_auth_user boolean := false;
begin
  -- O identificador do perfil é sempre imutável.
  if new.id is distinct from old.id then
    raise exception 'Não é permitido alterar o identificador do perfil.'
      using errcode = '42501';
  end if;

  -- Permite atualização normal dos demais campos quando o e-mail não mudou.
  if new.email is not distinct from old.email then
    return new;
  end if;

  -- Identifica o proprietário real da função de sincronização do Supabase Auth.
  select pg_catalog.pg_get_userbyid(p.proowner)
  into v_sync_owner
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname = 'handle_auth_user_email_updated'
    and p.pronargs = 0
  limit 1;

  -- Verifica exclusivamente o papel efetivo do PostgreSQL (current_user).
  -- NÃO depende de auth.uid(), auth.role(), session_user nem variáveis de sessão.
  v_is_trusted_caller :=
    current_user in ('postgres', 'supabase_admin', 'service_role')
    or (v_sync_owner is not null and current_user = v_sync_owner);

  if not v_is_trusted_caller then
    raise exception 'Alteração direta de e-mail não permitida. Utilize o fluxo seguro do Supabase Auth.'
      using errcode = '42501';
  end if;

  -- Defesa em profundidade: mesmo para chamadores privilegiados, exige que
  -- profiles.email coincida exatamente com o valor autoritativo em auth.users.
  select exists (
    select 1
    from auth.users u
    where u.id = old.id
      and u.email is not distinct from new.email
  )
  into v_matches_auth_user;

  if not v_matches_auth_user then
    raise exception 'Alteração direta de e-mail não permitida. Atualize o e-mail através do fluxo seguro do Supabase Auth.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.protect_profile_identity_fields() from public, anon, authenticated;

-- 3. Garante que ambos os triggers existam sem remover triggers existentes.
do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_trigger t
    where t.tgname = 'trg_profiles_protect_email'
      and t.tgrelid = 'public.profiles'::regclass
      and not t.tgisinternal
  ) then
    create trigger trg_profiles_protect_email
      before update on public.profiles
      for each row execute function public.protect_profile_identity_fields();
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_trigger t
    where t.tgname = 'on_auth_user_email_updated'
      and t.tgrelid = 'auth.users'::regclass
      and not t.tgisinternal
  ) then
    create trigger on_auth_user_email_updated
      after update of email on auth.users
      for each row execute function public.handle_auth_user_email_updated();
  end if;
end $$;
