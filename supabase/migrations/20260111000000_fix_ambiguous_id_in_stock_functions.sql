-- Corrige 'column reference "id" is ambiguous' (42702) nas RPCs de estoque.
-- Apenas adiciona #variable_conflict use_column; assinatura e permissões não mudam.
begin;
CREATE OR REPLACE FUNCTION public.record_inventory_movement(p_business_id uuid, p_product_id uuid, p_movement_type stock_movement_type, p_quantity numeric, p_reason text, p_idempotency_key text)
 RETURNS TABLE(id uuid, business_id uuid, product_id uuid, product_name text, product_sku text, movement_type stock_movement_type, quantity numeric, previous_balance numeric, new_balance numeric, reason text, created_by uuid, responsible_name text, created_at timestamp with time zone, was_duplicate boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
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
$function$

;
CREATE OR REPLACE FUNCTION public.create_product_with_initial_stock(p_business_id uuid, p_name text, p_description text DEFAULT NULL::text, p_category_id uuid DEFAULT NULL::uuid, p_sku text DEFAULT NULL::text, p_barcode text DEFAULT NULL::text, p_price_cents integer DEFAULT 0, p_cost_cents integer DEFAULT NULL::integer, p_track_inventory boolean DEFAULT true, p_min_stock_quantity numeric DEFAULT 0, p_initial_stock numeric DEFAULT 0, p_idempotency_key text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, business_id uuid, category_id uuid, category_name text, sku text, barcode text, name text, description text, price_cents integer, cost_cents integer, track_inventory boolean, stock_quantity numeric, min_stock_quantity numeric, is_active boolean, archived_at timestamp with time zone, created_at timestamp with time zone, updated_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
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
$function$

;
commit;
