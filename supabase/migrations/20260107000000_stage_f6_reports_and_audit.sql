-- ============================================================================
-- BREVIO — ETAPA F6: RELATÓRIOS REAIS, ALERTAS OPERACIONAIS E AUDITORIA IMUTÁVEL
-- Migration aditiva sobre 20260101..20260106 (não altera migrations antigas).
-- ============================================================================
-- ROLLBACK MANUAL (referência):
--   drop function if exists public.log_report_export_audit(uuid, text, text, date, date, integer);
--   drop function if exists public.get_business_audit_logs(uuid, text, text, date, date, integer, integer);
--   drop function if exists public.get_business_operational_alerts(uuid, text);
--   drop function if exists public.get_business_report_data(uuid, text, date, date, text, text, uuid, uuid, uuid, uuid, uuid, text, integer, integer);
--   drop trigger if exists trg_product_modifiers_audit on public.product_modifiers;
--   drop trigger if exists trg_product_variants_audit on public.product_variants;
--   drop function if exists public.log_variant_and_modifier_changes();
--   drop trigger if exists trg_audit_logs_immutable on public.audit_logs;
--   drop function if exists public.prevent_audit_log_mutation();
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ÍNDICES COMPLEMENTARES PARA RELATÓRIOS E AUDITORIA
-- ----------------------------------------------------------------------------
create index if not exists idx_transactions_business_occurred
  on public.transactions(business_id, occurred_at desc);

create index if not exists idx_sales_business_status_created
  on public.sales(business_id, status, created_at desc);

create index if not exists idx_appointments_business_prof_starts
  on public.appointments(business_id, professional_id, starts_at desc);

create index if not exists idx_work_orders_business_eta
  on public.work_orders(business_id, estimated_delivery_at)
  where status not in ('completed', 'delivered', 'canceled');

create index if not exists idx_food_orders_business_created
  on public.food_orders(business_id, created_at desc);

create index if not exists idx_audit_logs_business_action_created
  on public.audit_logs(business_id, action, created_at desc);

create index if not exists idx_audit_logs_business_entity_created
  on public.audit_logs(business_id, entity_type, created_at desc);

-- ----------------------------------------------------------------------------
-- 2. IMUTABILIDADE DA TRILHA DE AUDITORIA (AUDIT_LOGS)
-- ----------------------------------------------------------------------------
create or replace function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  raise exception 'Registros de auditoria sao imutaveis e nao podem ser alterados ou excluidos.'
    using errcode = '42501';
end;
$$;

drop trigger if exists trg_audit_logs_immutable on public.audit_logs;
create trigger trg_audit_logs_immutable
  before update or delete on public.audit_logs
  for each row execute function public.prevent_audit_log_mutation();

-- ----------------------------------------------------------------------------
-- 3. AUDITORIA DE ALTERAÇÃO DE PREÇOS E STATUS EM VARIAÇÕES E MODIFICADORES
-- ----------------------------------------------------------------------------
create or replace function public.log_variant_and_modifier_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_action text;
  v_meta jsonb := '{}'::jsonb;
begin
  if tg_table_name = 'product_variants' then
    if new.price_override_cents is not distinct from old.price_override_cents
       and new.is_active is not distinct from old.is_active then
      return new;
    end if;
    v_action := case
      when new.is_active is distinct from old.is_active and not new.is_active then 'variant_deactivated'
      when new.is_active is distinct from old.is_active and new.is_active then 'variant_reactivated'
      else 'variant_price_updated'
    end;
    v_meta := jsonb_build_object(
      'is_active', new.is_active,
      'previous_price_cents', old.price_override_cents,
      'new_price_cents', new.price_override_cents
    );
  elsif tg_table_name = 'product_modifiers' then
    if new.price_cents is not distinct from old.price_cents
       and new.is_active is not distinct from old.is_active then
      return new;
    end if;
    v_action := case
      when new.is_active is distinct from old.is_active and not new.is_active then 'modifier_deactivated'
      when new.is_active is distinct from old.is_active and new.is_active then 'modifier_reactivated'
      else 'modifier_price_updated'
    end;
    v_meta := jsonb_build_object(
      'is_active', new.is_active,
      'modifier_type', new.modifier_type,
      'previous_price_cents', old.price_cents,
      'new_price_cents', new.price_cents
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

drop trigger if exists trg_product_variants_audit on public.product_variants;
create trigger trg_product_variants_audit
  after update on public.product_variants
  for each row execute function public.log_variant_and_modifier_changes();

drop trigger if exists trg_product_modifiers_audit on public.product_modifiers;
create trigger trg_product_modifiers_audit
  after update on public.product_modifiers
  for each row execute function public.log_variant_and_modifier_changes();

-- ----------------------------------------------------------------------------
-- 4. RPC: ALERTAS OPERACIONAIS REAIS (SEM NOTIFICAÇÕES FICTÍCIAS)
--    Acessível por qualquer membro ativo do estabelecimento.
-- ----------------------------------------------------------------------------
create or replace function public.get_business_operational_alerts(
  p_business_id uuid,
  p_timezone text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tz text;
  v_today_end timestamptz;
  v_alerts jsonb := '[]'::jsonb;
  v_low_products integer := 0;
  v_out_products integer := 0;
  v_low_variants integer := 0;
  v_pending_appts integer := 0;
  v_overdue_work_orders integer := 0;
  v_delayed_food_orders integer := 0;
begin
  if auth.uid() is null or not public.is_business_member(p_business_id) then
    raise exception 'Acesso negado aos alertas deste estabelecimento.' using errcode = '42501';
  end if;

  select coalesce(nullif(trim(p_timezone), ''), b.timezone, 'America/Sao_Paulo')
  into v_tz
  from public.businesses b
  where b.id = p_business_id;

  if v_tz is null then
    raise exception 'Estabelecimento nao encontrado.' using errcode = 'P0002';
  end if;

  v_today_end := ((timezone(v_tz, now())::date + 1)::timestamp at time zone v_tz);

  select
    count(*) filter (where p.stock_quantity <= 0),
    count(*) filter (where p.stock_quantity > 0 and p.stock_quantity <= p.min_stock_quantity)
  into v_out_products, v_low_products
  from public.products p
  where p.business_id = p_business_id
    and p.is_active = true
    and p.track_inventory = true;

  select count(*)
  into v_low_variants
  from public.product_variants pv
  where pv.business_id = p_business_id
    and pv.is_active = true
    and pv.stock_quantity <= pv.min_stock_quantity;

  select count(*)
  into v_pending_appts
  from public.appointments a
  where a.business_id = p_business_id
    and a.status = 'scheduled'
    and a.starts_at < v_today_end;

  select count(*)
  into v_overdue_work_orders
  from public.work_orders wo
  where wo.business_id = p_business_id
    and wo.status not in ('completed', 'delivered', 'canceled')
    and wo.estimated_delivery_at is not null
    and wo.estimated_delivery_at < now();

  select count(*)
  into v_delayed_food_orders
  from public.food_orders fo
  where fo.business_id = p_business_id
    and fo.status in ('received', 'confirmed', 'preparing')
    and fo.created_at < (now() - interval '30 minutes');

  if v_out_products > 0 then
    v_alerts := v_alerts || jsonb_build_object(
      'id', 'out_of_stock_products',
      'severity', 'danger',
      'category', 'inventory',
      'title', 'Produtos com estoque zerado',
      'description', format('%s produto(s) ativo(s) com saldo igual ou menor que zero.', v_out_products),
      'count', v_out_products,
      'actionPath', '/painel/estoque'
    );
  end if;

  if v_low_products > 0 then
    v_alerts := v_alerts || jsonb_build_object(
      'id', 'low_stock_products',
      'severity', 'warning',
      'category', 'inventory',
      'title', 'Produtos abaixo do estoque minimo',
      'description', format('%s produto(s) ativo(s) atingiram ou ficaram abaixo do minimo configurado.', v_low_products),
      'count', v_low_products,
      'actionPath', '/painel/estoque'
    );
  end if;

  if v_low_variants > 0 then
    v_alerts := v_alerts || jsonb_build_object(
      'id', 'low_stock_variants',
      'severity', 'warning',
      'category', 'inventory',
      'title', 'Variacoes com estoque baixo ou zerado',
      'description', format('%s variacao(oes) ativa(s) no limite ou abaixo do estoque minimo.', v_low_variants),
      'count', v_low_variants,
      'actionPath', '/painel/vendas'
    );
  end if;

  if v_pending_appts > 0 then
    v_alerts := v_alerts || jsonb_build_object(
      'id', 'pending_appointments',
      'severity', 'warning',
      'category', 'appointments',
      'title', 'Agendamentos aguardando confirmacao',
      'description', format('%s agendamento(s) ate o fim do dia ainda estao sem confirmacao.', v_pending_appts),
      'count', v_pending_appts,
      'actionPath', '/painel/agenda'
    );
  end if;

  if v_overdue_work_orders > 0 then
    v_alerts := v_alerts || jsonb_build_object(
      'id', 'overdue_work_orders',
      'severity', 'danger',
      'category', 'work_orders',
      'title', 'Ordens de servico com entrega atrasada',
      'description', format('%s ordem(ns) ultrapassaram a previsao de entrega informada.', v_overdue_work_orders),
      'count', v_overdue_work_orders,
      'actionPath', '/painel/ordens'
    );
  end if;

  if v_delayed_food_orders > 0 then
    v_alerts := v_alerts || jsonb_build_object(
      'id', 'delayed_food_orders',
      'severity', 'warning',
      'category', 'food_orders',
      'title', 'Pedidos pendentes ha mais de 30 minutos',
      'description', format('%s pedido(s) em aberto ou preparo ultrapassaram 30 minutos.', v_delayed_food_orders),
      'count', v_delayed_food_orders,
      'actionPath', '/painel/pedidos'
    );
  end if;

  return jsonb_build_object(
    'generatedAt', timezone('utc', now()),
    'timezone', v_tz,
    'alerts', v_alerts
  );
end;
$$;

revoke all on function public.get_business_operational_alerts(uuid, text) from public, anon;
grant execute on function public.get_business_operational_alerts(uuid, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 5. RPC: CONSULTA PAGINADA DO HISTÓRICO DE AUDITORIA (SOMENTE OWNER/MANAGER)
-- ----------------------------------------------------------------------------
create or replace function public.get_business_audit_logs(
  p_business_id uuid,
  p_action text default null,
  p_entity_type text default null,
  p_start_date date default null,
  p_end_date date default null,
  p_page integer default 1,
  p_page_size integer default 25
)
returns table (
  id uuid,
  business_id uuid,
  actor_id uuid,
  actor_name text,
  action text,
  entity_type text,
  entity_id uuid,
  metadata jsonb,
  created_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tz text;
  v_safe_page integer := greatest(1, coalesce(p_page, 1));
  v_safe_size integer := least(100, greatest(1, coalesce(p_page_size, 25)));
  v_offset integer := (v_safe_page - 1) * v_safe_size;
  v_start_ts timestamptz := null;
  v_end_ts timestamptz := null;
begin
  if auth.uid() is null or not public.has_business_role(p_business_id, array['owner', 'manager']::public.business_role[]) then
    raise exception 'Acesso restrito a proprietarios e gerentes.' using errcode = '42501';
  end if;

  select coalesce(b.timezone, 'America/Sao_Paulo') into v_tz
  from public.businesses b
  where b.id = p_business_id;

  if p_start_date is not null then
    v_start_ts := (p_start_date::timestamp at time zone v_tz);
  end if;
  if p_end_date is not null then
    v_end_ts := ((p_end_date + 1)::timestamp at time zone v_tz);
  end if;

  if v_start_ts is not null and v_end_ts is not null and v_start_ts >= v_end_ts then
    raise exception 'Intervalo de datas invalido.' using errcode = '22023';
  end if;

  return query
  select
    a.id,
    a.business_id,
    a.actor_id,
    coalesce(nullif(trim(pr.full_name), ''), 'Sistema') as actor_name,
    a.action,
    a.entity_type,
    a.entity_id,
    coalesce(a.metadata, '{}'::jsonb) as metadata,
    a.created_at,
    count(*) over () as total_count
  from public.audit_logs a
  left join public.profiles pr on pr.id = a.actor_id
  where a.business_id = p_business_id
    and (nullif(trim(p_action), '') is null or a.action = trim(p_action))
    and (nullif(trim(p_entity_type), '') is null or a.entity_type = trim(p_entity_type))
    and (v_start_ts is null or a.created_at >= v_start_ts)
    and (v_end_ts is null or a.created_at < v_end_ts)
  order by a.created_at desc
  limit v_safe_size
  offset v_offset;
end;
$$;

revoke all on function public.get_business_audit_logs(uuid, text, text, date, date, integer, integer) from public, anon;
grant execute on function public.get_business_audit_logs(uuid, text, text, date, date, integer, integer) to authenticated;

-- ----------------------------------------------------------------------------
-- 6. RPC: REGISTRO DE AUDITORIA DE EXPORTAÇÃO DE RELATÓRIOS
-- ----------------------------------------------------------------------------
create or replace function public.log_report_export_audit(
  p_business_id uuid,
  p_report_key text,
  p_format text,
  p_start_date date,
  p_end_date date,
  p_row_count integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_format text := lower(trim(coalesce(p_format, '')));
  v_key text := lower(trim(coalesce(p_report_key, '')));
begin
  if auth.uid() is null or not public.has_business_role(p_business_id, array['owner', 'manager']::public.business_role[]) then
    raise exception 'Acesso restrito a proprietarios e gerentes.' using errcode = '42501';
  end if;

  if v_format not in ('csv', 'pdf') then
    raise exception 'Formato de exportacao invalido.' using errcode = '22023';
  end if;

  if v_key = '' or char_length(v_key) > 64 then
    raise exception 'Identificador de relatorio invalido.' using errcode = '22023';
  end if;

  insert into public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
  values (
    p_business_id,
    auth.uid(),
    'report_exported',
    'reports',
    null,
    jsonb_build_object(
      'report_key', v_key,
      'format', v_format,
      'start_date', p_start_date,
      'end_date', p_end_date,
      'row_count', greatest(0, coalesce(p_row_count, 0))
    )
  );
end;
$$;

revoke all on function public.log_report_export_audit(uuid, text, text, date, date, integer) from public, anon;
grant execute on function public.log_report_export_audit(uuid, text, text, date, date, integer) to authenticated;

-- ----------------------------------------------------------------------------
-- 7. RPC PRINCIPAL DE RELATÓRIOS AGREGADOS NO SERVIDOR (SOMENTE OWNER/MANAGER)
-- ----------------------------------------------------------------------------
create or replace function public.get_business_report_data(
  p_business_id uuid,
  p_report_key text,
  p_start_date date,
  p_end_date date,
  p_timezone text default null,
  p_status text default null,
  p_category_id uuid default null,
  p_product_id uuid default null,
  p_service_id uuid default null,
  p_customer_id uuid default null,
  p_professional_id uuid default null,
  p_payment_method text default null,
  p_limit integer default 100,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_key text := lower(trim(coalesce(p_report_key, '')));
  v_segment_slug text;
  v_tz text;
  v_days integer;
  v_start_ts timestamptz;
  v_end_ts timestamptz;
  v_prev_start_date date;
  v_prev_end_date date;
  v_prev_start_ts timestamptz;
  v_prev_end_ts timestamptz;
  v_limit integer := least(500, greatest(1, coalesce(p_limit, 100)));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_status text := nullif(trim(coalesce(p_status, '')), '');
  v_payment text := nullif(trim(coalesce(p_payment_method, '')), '');
  v_summary jsonb := '{}'::jsonb;
  v_comparison jsonb := '{}'::jsonb;
  v_formula_notes jsonb := '[]'::jsonb;
  v_series jsonb := '[]'::jsonb;
  v_breakdowns jsonb := '[]'::jsonb;
  v_rows jsonb := '[]'::jsonb;
  v_total_rows bigint := 0;
  v_cur_rev bigint := 0;
  v_prev_rev bigint := 0;
  v_cur_ops bigint := 0;
  v_prev_ops bigint := 0;
  v_cur_cancel bigint := 0;
  v_exp_cents bigint := 0;
  v_avg_prep numeric := null;
  v_avg_exec numeric := null;
begin
  if auth.uid() is null or not public.has_business_role(p_business_id, array['owner', 'manager']::public.business_role[]) then
    raise exception 'Acesso restrito a proprietarios e gerentes.' using errcode = '42501';
  end if;

  if p_start_date is null or p_end_date is null or p_start_date > p_end_date then
    raise exception 'Informe um intervalo de datas valido (inicio menor ou igual ao fim).' using errcode = '22023';
  end if;

  v_days := (p_end_date - p_start_date) + 1;
  if v_days > 366 then
    raise exception 'O intervalo maximo para relatorios e de 366 dias.' using errcode = '22023';
  end if;

  select s.slug, coalesce(nullif(trim(p_timezone), ''), b.timezone, 'America/Sao_Paulo')
  into v_segment_slug, v_tz
  from public.businesses b
  join public.segments s on s.id = b.segment_id
  where b.id = p_business_id;

  if v_segment_slug is null then
    raise exception 'Estabelecimento nao encontrado.' using errcode = 'P0002';
  end if;

  v_start_ts := (p_start_date::timestamp at time zone v_tz);
  v_end_ts := ((p_end_date + 1)::timestamp at time zone v_tz);
  v_prev_end_date := p_start_date - 1;
  v_prev_start_date := p_start_date - v_days;
  v_prev_start_ts := (v_prev_start_date::timestamp at time zone v_tz);
  v_prev_end_ts := (p_start_date::timestamp at time zone v_tz);

  -- Garante validação de pertencimento de IDs opcionais ao mesmo estabelecimento
  if p_customer_id is not null and not exists (select 1 from public.customers c where c.id = p_customer_id and c.business_id = p_business_id) then
    raise exception 'Cliente informado nao pertence a este estabelecimento.' using errcode = '42501';
  end if;
  if p_product_id is not null and not exists (select 1 from public.products p where p.id = p_product_id and p.business_id = p_business_id) then
    raise exception 'Produto informado nao pertence a este estabelecimento.' using errcode = '42501';
  end if;
  if p_service_id is not null and not exists (select 1 from public.services s where s.id = p_service_id and s.business_id = p_business_id) then
    raise exception 'Serviço informado nao pertence a este estabelecimento.' using errcode = '42501';
  end if;
  if p_category_id is not null and not exists (select 1 from public.catalog_categories cc where cc.id = p_category_id and cc.business_id = p_business_id) then
    raise exception 'Categoria informada nao pertence a este estabelecimento.' using errcode = '42501';
  end if;
  if p_professional_id is not null and not exists (select 1 from public.professionals pr where pr.id = p_professional_id and pr.business_id = p_business_id) then
    raise exception 'Profissional informado nao pertence a este estabelecimento.' using errcode = '42501';
  end if;

  if v_key = 'operations_summary' then
    v_formula_notes := jsonb_build_array(
      'Receita registrada soma apenas operacoes concluidas/entregues (exclui canceladas).',
      'Ticket medio = receita registrada / volume de operacoes concluidas no periodo.',
      'Comparacao usa o periodo imediatamente anterior com exatamente a mesma quantidade de dias.',
      'Este relatorio nao calcula lucro contabil (nao ha apuracao completa de impostos, taxas e custos fixos).'
    );

    select
      coalesce(sum(t.amount_cents) filter (where t.type = 'income'), 0),
      coalesce(sum(t.amount_cents) filter (where t.type = 'expense'), 0),
      count(*) filter (where t.type = 'income')
    into v_cur_rev, v_exp_cents, v_cur_ops
    from public.transactions t
    where t.business_id = p_business_id
      and t.occurred_at >= v_start_ts and t.occurred_at < v_end_ts;

    select
      coalesce(sum(t.amount_cents) filter (where t.type = 'income'), 0),
      count(*) filter (where t.type = 'income')
    into v_prev_rev, v_prev_ops
    from public.transactions t
    where t.business_id = p_business_id
      and t.occurred_at >= v_prev_start_ts and t.occurred_at < v_prev_end_ts;

    select
      (select count(*) from public.sales s where s.business_id = p_business_id and s.status = 'canceled' and s.created_at >= v_start_ts and s.created_at < v_end_ts)
      + (select count(*) from public.appointments a where a.business_id = p_business_id and a.status = 'canceled' and a.starts_at >= v_start_ts and a.starts_at < v_end_ts)
      + (select count(*) from public.work_orders wo where wo.business_id = p_business_id and wo.status = 'canceled' and wo.created_at >= v_start_ts and wo.created_at < v_end_ts)
      + (select count(*) from public.food_orders fo where fo.business_id = p_business_id and fo.status = 'canceled' and fo.created_at >= v_start_ts and fo.created_at < v_end_ts)
    into v_cur_cancel;

    v_summary := jsonb_build_object(
      'recordedRevenueCents', v_cur_rev,
      'recordedExpensesCents', v_exp_cents,
      'netRecordedCents', v_cur_rev - v_exp_cents,
      'completedOperations', v_cur_ops,
      'averageTicketCents', case when v_cur_ops > 0 then round(v_cur_rev::numeric / v_cur_ops) else 0 end,
      'cancellationsCount', v_cur_cancel
    );

    v_comparison := jsonb_build_object(
      'previousRevenueCents', v_prev_rev,
      'previousOperations', v_prev_ops,
      'revenueDeltaPercent', case when v_prev_rev > 0 then round(((v_cur_rev - v_prev_rev)::numeric / v_prev_rev) * 100, 1) else null end
    );

    select coalesce(jsonb_agg(jsonb_build_object('date', d.dt, 'valueCents', d.rev, 'secondaryCents', d.exp) order by d.dt), '[]'::jsonb)
    into v_series
    from (
      select
        timezone(v_tz, t.occurred_at)::date as dt,
        coalesce(sum(t.amount_cents) filter (where t.type = 'income'), 0) as rev,
        coalesce(sum(t.amount_cents) filter (where t.type = 'expense'), 0) as exp
      from public.transactions t
      where t.business_id = p_business_id
        and t.occurred_at >= v_start_ts and t.occurred_at < v_end_ts
      group by 1
    ) d;

    select coalesce(jsonb_agg(jsonb_build_object('label', b.label, 'count', b.cnt, 'valueCents', b.val)), '[]'::jsonb)
    into v_breakdowns
    from (
      select 'Agendamentos' as label, count(*) as cnt, coalesce(sum(a.total_cents) filter (where a.status = 'completed'), 0) as val
      from public.appointments a where a.business_id = p_business_id and a.starts_at >= v_start_ts and a.starts_at < v_end_ts
      union all
      select 'Vendas', count(*), coalesce(sum(s.total_cents) filter (where s.status = 'completed'), 0)
      from public.sales s where s.business_id = p_business_id and s.created_at >= v_start_ts and s.created_at < v_end_ts
      union all
      select 'Ordens de servico', count(*), coalesce(sum(wo.total_cents) filter (where wo.status in ('completed', 'delivered')), 0)
      from public.work_orders wo where wo.business_id = p_business_id and wo.created_at >= v_start_ts and wo.created_at < v_end_ts
      union all
      select 'Pedidos', count(*), coalesce(sum(fo.total_cents) filter (where fo.status = 'completed'), 0)
      from public.food_orders fo where fo.business_id = p_business_id and fo.created_at >= v_start_ts and fo.created_at < v_end_ts
    ) b;

  elsif v_key = 'customers' then
    v_formula_notes := jsonb_build_array(
      'Minimização de dados: exibe nome e contagens operacionais, sem expor telefone, e-mail ou observacoes na exportacao.'
    );
    select count(*) into v_total_rows
    from public.customers c
    where c.business_id = p_business_id
      and (p_customer_id is null or c.id = p_customer_id);

    select jsonb_build_object(
      'totalCustomers', count(*),
      'activeCustomers', count(*) filter (where c.is_active = true),
      'archivedCustomers', count(*) filter (where c.is_active = false),
      'newInPeriod', count(*) filter (where c.created_at >= v_start_ts and c.created_at < v_end_ts)
    )
    into v_summary
    from public.customers c
    where c.business_id = p_business_id;

    select coalesce(jsonb_agg(r), '[]'::jsonb)
    into v_rows
    from (
      select
        c.id,
        c.full_name as "name",
        case when c.is_active then 'Ativo' else 'Arquivado' end as "status",
        (
          (select count(*) from public.appointments a where a.business_id = p_business_id and a.customer_id = c.id and a.starts_at >= v_start_ts and a.starts_at < v_end_ts and a.status = 'completed')
          + (select count(*) from public.sales s where s.business_id = p_business_id and s.customer_id = c.id and s.created_at >= v_start_ts and s.created_at < v_end_ts and s.status = 'completed')
          + (select count(*) from public.work_orders wo where wo.business_id = p_business_id and wo.customer_id = c.id and wo.created_at >= v_start_ts and wo.created_at < v_end_ts and wo.status in ('completed', 'delivered'))
          + (select count(*) from public.food_orders fo where fo.business_id = p_business_id and fo.customer_id = c.id and fo.created_at >= v_start_ts and fo.created_at < v_end_ts and fo.status = 'completed')
        ) as "operationsCount",
        (
          coalesce((select sum(a.total_cents) from public.appointments a where a.business_id = p_business_id and a.customer_id = c.id and a.starts_at >= v_start_ts and a.starts_at < v_end_ts and a.status = 'completed'), 0)
          + coalesce((select sum(s.total_cents) from public.sales s where s.business_id = p_business_id and s.customer_id = c.id and s.created_at >= v_start_ts and s.created_at < v_end_ts and s.status = 'completed'), 0)
          + coalesce((select sum(wo.total_cents) from public.work_orders wo where wo.business_id = p_business_id and wo.customer_id = c.id and wo.created_at >= v_start_ts and wo.created_at < v_end_ts and wo.status in ('completed', 'delivered')), 0)
          + coalesce((select sum(fo.total_cents) from public.food_orders fo where fo.business_id = p_business_id and fo.customer_id = c.id and fo.created_at >= v_start_ts and fo.created_at < v_end_ts and fo.status = 'completed'), 0)
        ) as "valueCents",
        c.created_at as "date"
      from public.customers c
      where c.business_id = p_business_id
        and (p_customer_id is null or c.id = p_customer_id)
      order by "valueCents" desc, "operationsCount" desc, lower(c.full_name) asc
      limit v_limit offset v_offset
    ) r;

  elsif v_key = 'services' then
    v_formula_notes := jsonb_build_array(
      'Consolida servicos realizados em agendamentos concluidos e ordens de servico concluidas/entregues.'
    );
    with svc_events as (
      select ai.service_id, ai.service_name, 1::numeric as qty, ai.price_cents::bigint as rev
      from public.appointment_items ai
      join public.appointments a on a.id = ai.appointment_id and a.business_id = p_business_id
      where ai.business_id = p_business_id
        and a.status = 'completed'
        and a.starts_at >= v_start_ts and a.starts_at < v_end_ts
        and (p_service_id is null or ai.service_id = p_service_id)
        and (p_professional_id is null or a.professional_id = p_professional_id)
        and (p_customer_id is null or a.customer_id = p_customer_id)
      union all
      select wi.service_id, wi.description, wi.quantity, wi.line_total_cents::bigint
      from public.work_order_items wi
      join public.work_orders wo on wo.id = wi.work_order_id and wo.business_id = p_business_id
      where wi.business_id = p_business_id
        and wi.item_type = 'service'
        and wo.status in ('completed', 'delivered')
        and wo.created_at >= v_start_ts and wo.created_at < v_end_ts
        and (p_service_id is null or wi.service_id = p_service_id)
        and (p_professional_id is null or wo.professional_id = p_professional_id)
        and (p_customer_id is null or wo.customer_id = p_customer_id)
    ), agg as (
      select
        se.service_id,
        se.service_name,
        coalesce(cc.name, 'Sem categoria') as category_name,
        sum(se.qty) as total_qty,
        sum(se.rev) as total_rev
      from svc_events se
      left join public.services sv on sv.id = se.service_id and sv.business_id = p_business_id
      left join public.catalog_categories cc on cc.id = sv.category_id and cc.business_id = p_business_id
      where (p_category_id is null or sv.category_id = p_category_id)
      group by se.service_id, se.service_name, cc.name
    )
    select
      coalesce(sum(total_rev), 0),
      coalesce(sum(total_qty), 0)::bigint,
      count(*)
    into v_cur_rev, v_cur_ops, v_total_rows
    from agg;

    v_summary := jsonb_build_object(
      'recordedRevenueCents', v_cur_rev,
      'servicesPerformed', v_cur_ops,
      'distinctServices', v_total_rows
    );

    select coalesce(jsonb_agg(r), '[]'::jsonb)
    into v_rows
    from (
      with svc_events as (
        select ai.service_id, ai.service_name, 1::numeric as qty, ai.price_cents::bigint as rev
        from public.appointment_items ai
        join public.appointments a on a.id = ai.appointment_id and a.business_id = p_business_id
        where ai.business_id = p_business_id and a.status = 'completed'
          and a.starts_at >= v_start_ts and a.starts_at < v_end_ts
          and (p_service_id is null or ai.service_id = p_service_id)
          and (p_professional_id is null or a.professional_id = p_professional_id)
          and (p_customer_id is null or a.customer_id = p_customer_id)
        union all
        select wi.service_id, wi.description, wi.quantity, wi.line_total_cents::bigint
        from public.work_order_items wi
        join public.work_orders wo on wo.id = wi.work_order_id and wo.business_id = p_business_id
        where wi.business_id = p_business_id and wi.item_type = 'service'
          and wo.status in ('completed', 'delivered')
          and wo.created_at >= v_start_ts and wo.created_at < v_end_ts
          and (p_service_id is null or wi.service_id = p_service_id)
          and (p_professional_id is null or wo.professional_id = p_professional_id)
          and (p_customer_id is null or wo.customer_id = p_customer_id)
      )
      select
        se.service_id as "id",
        se.service_name as "name",
        coalesce(cc.name, 'Sem categoria') as "category",
        sum(se.qty) as "quantity",
        sum(se.rev) as "valueCents"
      from svc_events se
      left join public.services sv on sv.id = se.service_id and sv.business_id = p_business_id
      left join public.catalog_categories cc on cc.id = sv.category_id and cc.business_id = p_business_id
      where (p_category_id is null or sv.category_id = p_category_id)
      group by se.service_id, se.service_name, cc.name
      order by sum(se.rev) desc, sum(se.qty) desc
      limit v_limit offset v_offset
    ) r;

  elsif v_key = 'products' then
    v_formula_notes := jsonb_build_array(
      'Consolida produtos vendidos em vendas concluidas, pecas usadas em OS concluidas/entregues e itens de pedidos concluidos.',
      'Itens de baixa movimentacao sao listados por menor quantidade vendida no periodo.'
    );
    with prod_events as (
      select si.product_id, si.product_name, coalesce(si.variant_label, '') as variant_label, si.quantity, si.line_total_cents::bigint as rev
      from public.sale_items si
      join public.sales s on s.id = si.sale_id and s.business_id = p_business_id
      where si.business_id = p_business_id and s.status = 'completed'
        and s.created_at >= v_start_ts and s.created_at < v_end_ts
        and (p_product_id is null or si.product_id = p_product_id)
        and (p_customer_id is null or s.customer_id = p_customer_id)
        and (v_payment is null or s.payment_method::text = v_payment)
      union all
      select foi.product_id, foi.product_name, '', foi.quantity, foi.line_total_cents::bigint
      from public.food_order_items foi
      join public.food_orders fo on fo.id = foi.food_order_id and fo.business_id = p_business_id
      where foi.business_id = p_business_id and fo.status = 'completed'
        and fo.created_at >= v_start_ts and fo.created_at < v_end_ts
        and (p_product_id is null or foi.product_id = p_product_id)
        and (p_customer_id is null or fo.customer_id = p_customer_id)
        and (v_payment is null or fo.payment_method::text = v_payment)
      union all
      select wi.product_id, wi.description, '', wi.quantity, wi.line_total_cents::bigint
      from public.work_order_items wi
      join public.work_orders wo on wo.id = wi.work_order_id and wo.business_id = p_business_id
      where wi.business_id = p_business_id and wi.item_type = 'part' and wi.product_id is not null
        and wo.status in ('completed', 'delivered')
        and wo.created_at >= v_start_ts and wo.created_at < v_end_ts
        and (p_product_id is null or wi.product_id = p_product_id)
        and (p_customer_id is null or wo.customer_id = p_customer_id)
    )
    select coalesce(sum(rev), 0), coalesce(sum(quantity), 0)::bigint, count(distinct product_id)
    into v_cur_rev, v_cur_ops, v_total_rows
    from prod_events;

    v_summary := jsonb_build_object(
      'recordedRevenueCents', v_cur_rev,
      'unitsSoldOrUsed', v_cur_ops,
      'distinctProducts', v_total_rows
    );

    select coalesce(jsonb_agg(r), '[]'::jsonb)
    into v_rows
    from (
      with prod_events as (
        select si.product_id, si.product_name, coalesce(si.variant_label, '') as variant_label, si.quantity, si.line_total_cents::bigint as rev
        from public.sale_items si
        join public.sales s on s.id = si.sale_id and s.business_id = p_business_id
        where si.business_id = p_business_id and s.status = 'completed'
          and s.created_at >= v_start_ts and s.created_at < v_end_ts
          and (p_product_id is null or si.product_id = p_product_id)
          and (p_customer_id is null or s.customer_id = p_customer_id)
          and (v_payment is null or s.payment_method::text = v_payment)
        union all
        select foi.product_id, foi.product_name, '', foi.quantity, foi.line_total_cents::bigint
        from public.food_order_items foi
        join public.food_orders fo on fo.id = foi.food_order_id and fo.business_id = p_business_id
        where foi.business_id = p_business_id and fo.status = 'completed'
          and fo.created_at >= v_start_ts and fo.created_at < v_end_ts
          and (p_product_id is null or foi.product_id = p_product_id)
          and (p_customer_id is null or fo.customer_id = p_customer_id)
          and (v_payment is null or fo.payment_method::text = v_payment)
        union all
        select wi.product_id, wi.description, '', wi.quantity, wi.line_total_cents::bigint
        from public.work_order_items wi
        join public.work_orders wo on wo.id = wi.work_order_id and wo.business_id = p_business_id
        where wi.business_id = p_business_id and wi.item_type = 'part' and wi.product_id is not null
          and wo.status in ('completed', 'delivered')
          and wo.created_at >= v_start_ts and wo.created_at < v_end_ts
          and (p_product_id is null or wi.product_id = p_product_id)
          and (p_customer_id is null or wo.customer_id = p_customer_id)
      )
      select
        pe.product_id as "id",
        pe.product_name as "name",
        nullif(pe.variant_label, '') as "detail",
        coalesce(cc.name, 'Sem categoria') as "category",
        sum(pe.quantity) as "quantity",
        sum(pe.rev) as "valueCents"
      from prod_events pe
      left join public.products p on p.id = pe.product_id and p.business_id = p_business_id
      left join public.catalog_categories cc on cc.id = p.category_id and cc.business_id = p_business_id
      where (p_category_id is null or p.category_id = p_category_id)
      group by pe.product_id, pe.product_name, pe.variant_label, cc.name
      order by sum(pe.rev) desc, sum(pe.quantity) desc
      limit v_limit offset v_offset
    ) r;

    -- Breakdown de variações mais vendidas (relevante para roupas/calçados)
    select coalesce(jsonb_agg(jsonb_build_object('label', v.lbl, 'count', v.qty, 'valueCents', v.val)), '[]'::jsonb)
    into v_breakdowns
    from (
      select
        si.product_name || ' · ' || si.variant_label as lbl,
        sum(si.quantity) as qty,
        sum(si.line_total_cents)::bigint as val
      from public.sale_items si
      join public.sales s on s.id = si.sale_id and s.business_id = p_business_id
      where si.business_id = p_business_id and s.status = 'completed'
        and si.variant_label is not null and si.variant_label <> ''
        and s.created_at >= v_start_ts and s.created_at < v_end_ts
      group by 1
      order by sum(si.quantity) desc
      limit 10
    ) v;

  elsif v_key = 'sales' then
    v_formula_notes := jsonb_build_array(
      'Faturamento registrado considera exclusivamente vendas com status "Concluida".',
      'Vendas canceladas sao exibidas separadamente e nao somam na receita nem no ticket medio.'
    );
    select
      coalesce(sum(s.total_cents) filter (where s.status = 'completed'), 0),
      count(*) filter (where s.status = 'completed'),
      count(*) filter (where s.status = 'canceled')
    into v_cur_rev, v_cur_ops, v_cur_cancel
    from public.sales s
    where s.business_id = p_business_id
      and s.created_at >= v_start_ts and s.created_at < v_end_ts
      and (v_status is null or s.status::text = v_status)
      and (v_payment is null or s.payment_method::text = v_payment)
      and (p_customer_id is null or s.customer_id = p_customer_id);

    select coalesce(sum(s.total_cents), 0), count(*)
    into v_prev_rev, v_prev_ops
    from public.sales s
    where s.business_id = p_business_id and s.status = 'completed'
      and s.created_at >= v_prev_start_ts and s.created_at < v_prev_end_ts;

    select count(*) into v_total_rows
    from public.sales s
    where s.business_id = p_business_id
      and s.created_at >= v_start_ts and s.created_at < v_end_ts
      and (v_status is null or s.status::text = v_status)
      and (v_payment is null or s.payment_method::text = v_payment)
      and (p_customer_id is null or s.customer_id = p_customer_id);

    v_summary := jsonb_build_object(
      'recordedRevenueCents', v_cur_rev,
      'completedSales', v_cur_ops,
      'canceledSales', v_cur_cancel,
      'averageTicketCents', case when v_cur_ops > 0 then round(v_cur_rev::numeric / v_cur_ops) else 0 end
    );
    v_comparison := jsonb_build_object(
      'previousRevenueCents', v_prev_rev,
      'previousOperations', v_prev_ops,
      'revenueDeltaPercent', case when v_prev_rev > 0 then round(((v_cur_rev - v_prev_rev)::numeric / v_prev_rev) * 100, 1) else null end
    );

    select coalesce(jsonb_agg(jsonb_build_object('date', d.dt, 'valueCents', d.val) order by d.dt), '[]'::jsonb)
    into v_series
    from (
      select timezone(v_tz, s.created_at)::date as dt, coalesce(sum(s.total_cents), 0) as val
      from public.sales s
      where s.business_id = p_business_id and s.status = 'completed'
        and s.created_at >= v_start_ts and s.created_at < v_end_ts
      group by 1
    ) d;

    select coalesce(jsonb_agg(r), '[]'::jsonb)
    into v_rows
    from (
      select
        s.id,
        'Venda #' || s.sale_number as "name",
        coalesce(c.full_name, 'Consumidor nao identificado') as "detail",
        s.status::text as "status",
        s.payment_method::text as "paymentMethod",
        s.total_cents as "valueCents",
        s.created_at as "date"
      from public.sales s
      left join public.customers c on c.id = s.customer_id and c.business_id = p_business_id
      where s.business_id = p_business_id
        and s.created_at >= v_start_ts and s.created_at < v_end_ts
        and (v_status is null or s.status::text = v_status)
        and (v_payment is null or s.payment_method::text = v_payment)
        and (p_customer_id is null or s.customer_id = p_customer_id)
      order by s.created_at desc
      limit v_limit offset v_offset
    ) r;

  elsif v_key = 'inventory' then
    v_formula_notes := jsonb_build_array(
      'Giro de estoque simplificado = saidas no periodo / saldo atual (quando saldo atual > 0).',
      'Produtos sem controle de estoque habilitado nao entram nos alertas de saldo minimo.'
    );
    select jsonb_build_object(
      'trackedProducts', count(*) filter (where p.track_inventory = true and p.is_active = true),
      'lowStockProducts', count(*) filter (where p.track_inventory = true and p.is_active = true and p.stock_quantity > 0 and p.stock_quantity <= p.min_stock_quantity),
      'outOfStockProducts', count(*) filter (where p.track_inventory = true and p.is_active = true and p.stock_quantity <= 0),
      'totalStockUnits', coalesce(sum(p.stock_quantity) filter (where p.track_inventory = true and p.is_active = true), 0)
    )
    into v_summary
    from public.products p
    where p.business_id = p_business_id
      and (p_category_id is null or p.category_id = p_category_id);

    select count(*) into v_total_rows
    from public.products p
    where p.business_id = p_business_id
      and p.track_inventory = true
      and (p_category_id is null or p.category_id = p_category_id)
      and (p_product_id is null or p.id = p_product_id);

    select coalesce(jsonb_agg(r), '[]'::jsonb)
    into v_rows
    from (
      select
        p.id,
        p.name,
        coalesce(cc.name, 'Sem categoria') as "category",
        p.stock_quantity as "quantity",
        p.min_stock_quantity as "minQuantity",
        coalesce((
          select sum(im.quantity)
          from public.inventory_movements im
          where im.business_id = p_business_id and im.product_id = p.id
            and im.movement_type = 'out'
            and im.created_at >= v_start_ts and im.created_at < v_end_ts
        ), 0) as "outQty",
        case
          when p.stock_quantity <= 0 then 'Zerado'
          when p.stock_quantity <= p.min_stock_quantity then 'Baixo'
          else 'Normal'
        end as "status",
        p.price_cents as "valueCents"
      from public.products p
      left join public.catalog_categories cc on cc.id = p.category_id and cc.business_id = p_business_id
      where p.business_id = p_business_id
        and p.track_inventory = true
        and (p_category_id is null or p.category_id = p_category_id)
        and (p_product_id is null or p.id = p_product_id)
      order by (p.stock_quantity - p.min_stock_quantity) asc, lower(p.name) asc
      limit v_limit offset v_offset
    ) r;

  elsif v_key = 'financial' then
    v_formula_notes := jsonb_build_array(
      'Este relatorio apresenta valores registrados em public.transactions (entradas e saidas operacionais).',
      'Valores cancelados sao mostrados separadamente e nao representam recebimento efetivo.',
      'Nao representa lucro contabil nem conciliacao bancaria/cartao.'
    );
    select
      coalesce(sum(t.amount_cents) filter (where t.type = 'income'), 0),
      coalesce(sum(t.amount_cents) filter (where t.type = 'expense'), 0),
      count(*)
    into v_cur_rev, v_exp_cents, v_total_rows
    from public.transactions t
    where t.business_id = p_business_id
      and t.occurred_at >= v_start_ts and t.occurred_at < v_end_ts
      and (p_customer_id is null or t.customer_id = p_customer_id);

    select coalesce(sum(s.total_cents), 0)
    into v_cur_cancel
    from public.sales s
    where s.business_id = p_business_id and s.status = 'canceled'
      and s.created_at >= v_start_ts and s.created_at < v_end_ts;

    v_summary := jsonb_build_object(
      'recordedIncomeCents', v_cur_rev,
      'recordedExpensesCents', v_exp_cents,
      'netRegisteredCents', v_cur_rev - v_exp_cents,
      'canceledSalesValueCents', v_cur_cancel
    );

    select coalesce(jsonb_agg(r), '[]'::jsonb)
    into v_rows
    from (
      select
        t.id,
        t.description as "name",
        coalesce(c.full_name, 'Sem cliente') as "detail",
        t.type::text as "status",
        case when t.type = 'income' then t.amount_cents else -t.amount_cents end as "valueCents",
        t.occurred_at as "date"
      from public.transactions t
      left join public.customers c on c.id = t.customer_id and c.business_id = p_business_id
      where t.business_id = p_business_id
        and t.occurred_at >= v_start_ts and t.occurred_at < v_end_ts
        and (p_customer_id is null or t.customer_id = p_customer_id)
      order by t.occurred_at desc
      limit v_limit offset v_offset
    ) r;

  elsif v_key = 'movements' then
    v_formula_notes := jsonb_build_array(
      'Movimentacoes imutaveis de estoque (entradas, saidas e ajustes) com saldo anterior e novo saldo.'
    );
    select count(*) into v_total_rows
    from public.inventory_movements im
    where im.business_id = p_business_id
      and im.created_at >= v_start_ts and im.created_at < v_end_ts
      and (p_product_id is null or im.product_id = p_product_id)
      and (v_status is null or im.movement_type::text = v_status);

    select jsonb_build_object(
      'inCount', count(*) filter (where im.movement_type = 'in'),
      'outCount', count(*) filter (where im.movement_type = 'out'),
      'adjustmentCount', count(*) filter (where im.movement_type = 'adjustment'),
      'totalMovements', count(*)
    )
    into v_summary
    from public.inventory_movements im
    where im.business_id = p_business_id
      and im.created_at >= v_start_ts and im.created_at < v_end_ts
      and (p_product_id is null or im.product_id = p_product_id)
      and (v_status is null or im.movement_type::text = v_status);

    select coalesce(jsonb_agg(r), '[]'::jsonb)
    into v_rows
    from (
      select
        im.id,
        p.name as "name",
        im.reason as "detail",
        im.movement_type::text as "status",
        im.quantity as "quantity",
        im.new_balance as "minQuantity",
        coalesce(nullif(trim(pr.full_name), ''), 'Sistema') as "actorName",
        im.created_at as "date"
      from public.inventory_movements im
      join public.products p on p.id = im.product_id and p.business_id = p_business_id
      left join public.profiles pr on pr.id = im.created_by
      where im.business_id = p_business_id
        and im.created_at >= v_start_ts and im.created_at < v_end_ts
        and (p_product_id is null or im.product_id = p_product_id)
        and (v_status is null or im.movement_type::text = v_status)
      order by im.created_at desc
      limit v_limit offset v_offset
    ) r;

  elsif v_key = 'activities' then
    v_formula_notes := jsonb_build_array(
      'Trilha imutavel de auditoria. Nao registra senhas, tokens, dados de cartao ou segredos.'
    );
    select count(*) into v_total_rows
    from public.audit_logs a
    where a.business_id = p_business_id
      and a.created_at >= v_start_ts and a.created_at < v_end_ts
      and (v_status is null or a.action = v_status);

    v_summary := jsonb_build_object('totalEvents', v_total_rows);

    select coalesce(jsonb_agg(r), '[]'::jsonb)
    into v_rows
    from (
      select
        a.id,
        a.action as "name",
        a.entity_type as "detail",
        coalesce(nullif(trim(pr.full_name), ''), 'Sistema') as "actorName",
        a.created_at as "date"
      from public.audit_logs a
      left join public.profiles pr on pr.id = a.actor_id
      where a.business_id = p_business_id
        and a.created_at >= v_start_ts and a.created_at < v_end_ts
        and (v_status is null or a.action = v_status)
      order by a.created_at desc
      limit v_limit offset v_offset
    ) r;

  elsif v_key = 'cancellations' then
    v_formula_notes := jsonb_build_array(
      'Consolida cancelamentos registrados em vendas, agendamentos, ordens de servico e pedidos.',
      'Valores exibidos representam o montante cancelado (nao compoem receita).'
    );
    with cancels as (
      select s.id, 'Venda #' || s.sale_number as name, 'sales' as origin, coalesce(s.canceled_reason, 'Sem motivo informado') as reason, s.total_cents::bigint as val, coalesce(s.canceled_at, s.created_at) as dt
      from public.sales s
      where s.business_id = p_business_id and s.status = 'canceled' and coalesce(s.canceled_at, s.created_at) >= v_start_ts and coalesce(s.canceled_at, s.created_at) < v_end_ts
      union all
      select a.id, 'Agendamento', 'appointments', coalesce(a.canceled_reason, 'Sem motivo informado'), a.total_cents::bigint, coalesce(a.canceled_at, a.starts_at)
      from public.appointments a
      where a.business_id = p_business_id and a.status in ('canceled', 'no_show') and coalesce(a.canceled_at, a.starts_at) >= v_start_ts and coalesce(a.canceled_at, a.starts_at) < v_end_ts
      union all
      select wo.id, 'OS #' || wo.order_number, 'work_orders', coalesce(wo.canceled_reason, 'Sem motivo informado'), wo.total_cents::bigint, coalesce(wo.canceled_at, wo.created_at)
      from public.work_orders wo
      where wo.business_id = p_business_id and wo.status = 'canceled' and coalesce(wo.canceled_at, wo.created_at) >= v_start_ts and coalesce(wo.canceled_at, wo.created_at) < v_end_ts
      union all
      select fo.id, 'Pedido #' || fo.order_number, 'food_orders', coalesce(fo.canceled_reason, 'Sem motivo informado'), fo.total_cents::bigint, coalesce(fo.canceled_at, fo.created_at)
      from public.food_orders fo
      where fo.business_id = p_business_id and fo.status = 'canceled' and coalesce(fo.canceled_at, fo.created_at) >= v_start_ts and coalesce(fo.canceled_at, fo.created_at) < v_end_ts
    )
    select count(*), coalesce(sum(val), 0) into v_total_rows, v_cur_rev from cancels;

    v_summary := jsonb_build_object('cancellationsCount', v_total_rows, 'canceledValueCents', v_cur_rev);

    select coalesce(jsonb_agg(r), '[]'::jsonb)
    into v_rows
    from (
      with cancels as (
        select s.id, 'Venda #' || s.sale_number as "name", s.canceled_reason as "detail", 'Venda' as "status", s.total_cents::bigint as "valueCents", coalesce(s.canceled_at, s.created_at) as "date"
        from public.sales s
        where s.business_id = p_business_id and s.status = 'canceled' and coalesce(s.canceled_at, s.created_at) >= v_start_ts and coalesce(s.canceled_at, s.created_at) < v_end_ts
        union all
        select a.id, 'Agendamento', a.canceled_reason, case when a.status = 'no_show' then 'Nao compareceu' else 'Agendamento' end, a.total_cents::bigint, coalesce(a.canceled_at, a.starts_at)
        from public.appointments a
        where a.business_id = p_business_id and a.status in ('canceled', 'no_show') and coalesce(a.canceled_at, a.starts_at) >= v_start_ts and coalesce(a.canceled_at, a.starts_at) < v_end_ts
        union all
        select wo.id, 'OS #' || wo.order_number, wo.canceled_reason, 'Ordem de servico', wo.total_cents::bigint, coalesce(wo.canceled_at, wo.created_at)
        from public.work_orders wo
        where wo.business_id = p_business_id and wo.status = 'canceled' and coalesce(wo.canceled_at, wo.created_at) >= v_start_ts and coalesce(wo.canceled_at, wo.created_at) < v_end_ts
        union all
        select fo.id, 'Pedido #' || fo.order_number, fo.canceled_reason, 'Pedido', fo.total_cents::bigint, coalesce(fo.canceled_at, fo.created_at)
        from public.food_orders fo
        where fo.business_id = p_business_id and fo.status = 'canceled' and coalesce(fo.canceled_at, fo.created_at) >= v_start_ts and coalesce(fo.canceled_at, fo.created_at) < v_end_ts
      )
      select * from cancels order by "date" desc limit v_limit offset v_offset
    ) r;

  elsif v_key = 'segment_appointments' then
    v_formula_notes := jsonb_build_array(
      'Relatorio administrativo de agenda e profissionais. Nao expoe anotacoes clinicas ou dados sensiveis.'
    );
    select
      count(*),
      count(*) filter (where a.status = 'completed'),
      count(*) filter (where a.status in ('canceled', 'no_show')),
      coalesce(sum(a.total_cents) filter (where a.status = 'completed'), 0)
    into v_total_rows, v_cur_ops, v_cur_cancel, v_cur_rev
    from public.appointments a
    where a.business_id = p_business_id
      and a.starts_at >= v_start_ts and a.starts_at < v_end_ts
      and (v_status is null or a.status::text = v_status)
      and (p_professional_id is null or a.professional_id = p_professional_id)
      and (p_customer_id is null or a.customer_id = p_customer_id)
      and (v_payment is null or a.payment_method::text = v_payment);

    v_summary := jsonb_build_object(
      'totalAppointments', v_total_rows,
      'completedAppointments', v_cur_ops,
      'canceledOrNoShow', v_cur_cancel,
      'recordedRevenueCents', v_cur_rev
    );

    select coalesce(jsonb_agg(jsonb_build_object('label', pr.name, 'count', x.cnt, 'valueCents', x.val)), '[]'::jsonb)
    into v_breakdowns
    from (
      select a.professional_id, count(*) as cnt, coalesce(sum(a.total_cents) filter (where a.status = 'completed'), 0) as val
      from public.appointments a
      where a.business_id = p_business_id and a.starts_at >= v_start_ts and a.starts_at < v_end_ts
      group by a.professional_id
    ) x
    join public.professionals pr on pr.id = x.professional_id and pr.business_id = p_business_id;

    select coalesce(jsonb_agg(r), '[]'::jsonb)
    into v_rows
    from (
      select
        a.id,
        coalesce(c.full_name, 'Cliente') as "name",
        coalesce(pr.name, 'Profissional') as "detail",
        a.status::text as "status",
        a.payment_method::text as "paymentMethod",
        a.total_cents as "valueCents",
        a.starts_at as "date"
      from public.appointments a
      left join public.customers c on c.id = a.customer_id and c.business_id = p_business_id
      left join public.professionals pr on pr.id = a.professional_id and pr.business_id = p_business_id
      where a.business_id = p_business_id
        and a.starts_at >= v_start_ts and a.starts_at < v_end_ts
        and (v_status is null or a.status::text = v_status)
        and (p_professional_id is null or a.professional_id = p_professional_id)
        and (p_customer_id is null or a.customer_id = p_customer_id)
        and (v_payment is null or a.payment_method::text = v_payment)
      order by a.starts_at desc
      limit v_limit offset v_offset
    ) r;

  elsif v_key = 'segment_work_orders' then
    v_formula_notes := jsonb_build_array(
      'Tempo medio de execucao considera apenas ordens com data de conclusao registrada (horas entre abertura e conclusao).'
    );
    select
      count(*),
      count(*) filter (where wo.status in ('completed', 'delivered')),
      count(*) filter (where wo.status = 'canceled'),
      coalesce(sum(wo.total_cents) filter (where wo.status in ('completed', 'delivered')), 0),
      round(avg(extract(epoch from (wo.completed_at - wo.created_at)) / 3600.0) filter (where wo.completed_at is not null), 1)
    into v_total_rows, v_cur_ops, v_cur_cancel, v_cur_rev, v_avg_exec
    from public.work_orders wo
    where wo.business_id = p_business_id
      and wo.created_at >= v_start_ts and wo.created_at < v_end_ts
      and (v_status is null or wo.status::text = v_status)
      and (p_professional_id is null or wo.professional_id = p_professional_id)
      and (p_customer_id is null or wo.customer_id = p_customer_id);

    v_summary := jsonb_build_object(
      'totalOrders', v_total_rows,
      'completedOrders', v_cur_ops,
      'canceledOrders', v_cur_cancel,
      'recordedRevenueCents', v_cur_rev,
      'avgExecutionHours', v_avg_exec
    );

    select coalesce(jsonb_agg(r), '[]'::jsonb)
    into v_rows
    from (
      select
        wo.id,
        'OS #' || wo.order_number as "name",
        coalesce(c.full_name, 'Cliente') as "detail",
        wo.status::text as "status",
        wo.payment_method::text as "paymentMethod",
        wo.total_cents as "valueCents",
        wo.created_at as "date"
      from public.work_orders wo
      left join public.customers c on c.id = wo.customer_id and c.business_id = p_business_id
      where wo.business_id = p_business_id
        and wo.created_at >= v_start_ts and wo.created_at < v_end_ts
        and (v_status is null or wo.status::text = v_status)
        and (p_professional_id is null or wo.professional_id = p_professional_id)
        and (p_customer_id is null or wo.customer_id = p_customer_id)
      order by wo.created_at desc
      limit v_limit offset v_offset
    ) r;

  elsif v_key = 'segment_food_orders' then
    v_formula_notes := jsonb_build_array(
      'Tempo medio de preparo considera apenas pedidos com inicio e fim de preparacao registrados.',
      'Sabores e adicionais sao contabilizados apenas quando registrados em food_order_items.modifiers_json.'
    );
    select
      count(*),
      count(*) filter (where fo.status = 'completed'),
      count(*) filter (where fo.status = 'canceled'),
      coalesce(sum(fo.total_cents) filter (where fo.status = 'completed'), 0),
      round(avg(extract(epoch from (fo.ready_at - fo.started_preparing_at)) / 60.0) filter (where fo.ready_at is not null and fo.started_preparing_at is not null), 1)
    into v_total_rows, v_cur_ops, v_cur_cancel, v_cur_rev, v_avg_prep
    from public.food_orders fo
    where fo.business_id = p_business_id
      and fo.created_at >= v_start_ts and fo.created_at < v_end_ts
      and (v_status is null or fo.status::text = v_status)
      and (p_customer_id is null or fo.customer_id = p_customer_id)
      and (v_payment is null or fo.payment_method::text = v_payment);

    v_summary := jsonb_build_object(
      'totalOrders', v_total_rows,
      'completedOrders', v_cur_ops,
      'canceledOrders', v_cur_cancel,
      'recordedRevenueCents', v_cur_rev,
      'avgPrepMinutes', v_avg_prep
    );

    select coalesce(jsonb_agg(jsonb_build_object('label', m.lbl, 'count', m.cnt, 'valueCents', m.val)), '[]'::jsonb)
    into v_breakdowns
    from (
      select
        case fo.mode when 'dine_in' then 'Consumo no local' when 'pickup' then 'Retirada' else 'Entrega' end as lbl,
        count(*) as cnt,
        coalesce(sum(fo.total_cents) filter (where fo.status = 'completed'), 0) as val
      from public.food_orders fo
      where fo.business_id = p_business_id and fo.created_at >= v_start_ts and fo.created_at < v_end_ts
      group by fo.mode
      union all
      select
        coalesce(mod_el->>'name', 'Complemento') as lbl,
        count(*) as cnt,
        coalesce(sum((mod_el->>'priceCents')::bigint), 0) as val
      from public.food_order_items foi
      join public.food_orders fo on fo.id = foi.food_order_id and fo.business_id = p_business_id
      cross join lateral jsonb_array_elements(coalesce(foi.modifiers_json, '[]'::jsonb)) as mod_el
      where foi.business_id = p_business_id and fo.status = 'completed'
        and fo.created_at >= v_start_ts and fo.created_at < v_end_ts
      group by 1
    ) m;

    select coalesce(jsonb_agg(r), '[]'::jsonb)
    into v_rows
    from (
      select
        fo.id,
        'Pedido #' || fo.order_number as "name",
        case fo.mode when 'dine_in' then 'Consumo no local' when 'pickup' then 'Retirada' else 'Entrega' end as "detail",
        fo.status::text as "status",
        fo.payment_method::text as "paymentMethod",
        fo.total_cents as "valueCents",
        fo.created_at as "date"
      from public.food_orders fo
      where fo.business_id = p_business_id
        and fo.created_at >= v_start_ts and fo.created_at < v_end_ts
        and (v_status is null or fo.status::text = v_status)
        and (p_customer_id is null or fo.customer_id = p_customer_id)
        and (v_payment is null or fo.payment_method::text = v_payment)
      order by fo.created_at desc
      limit v_limit offset v_offset
    ) r;
  else
    raise exception 'Tipo de relatorio nao suportado.' using errcode = '22023';
  end if;

  return jsonb_build_object(
    'reportKey', v_key,
    'segmentSlug', v_segment_slug,
    'timezone', v_tz,
    'period', jsonb_build_object('startDate', p_start_date, 'endDate', p_end_date, 'days', v_days),
    'comparisonPeriod', jsonb_build_object('startDate', v_prev_start_date, 'endDate', v_prev_end_date, 'days', v_days),
    'formulaNotes', v_formula_notes,
    'summary', v_summary,
    'comparison', v_comparison,
    'series', v_series,
    'breakdowns', v_breakdowns,
    'rows', v_rows,
    'totalRows', v_total_rows,
    'limit', v_limit,
    'offset', v_offset,
    'generatedAt', timezone('utc', now())
  );
end;
$$;

revoke all on function public.get_business_report_data(uuid, text, date, date, text, text, uuid, uuid, uuid, uuid, uuid, text, integer, integer) from public, anon;
grant execute on function public.get_business_report_data(uuid, text, date, date, text, text, uuid, uuid, uuid, uuid, uuid, text, integer, integer) to authenticated;
