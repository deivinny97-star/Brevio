-- ============================================================================
-- BREVIO — ETAPA H1 (H1.1): CRIAÇÃO ATÔMICA DE VARIAÇÃO COM ESTOQUE INICIAL
-- Migration aditiva e não destrutiva: 20260108000000_stage_h1_integrity_and_atomic_variants.sql
--
-- Objetivo:
--   Elimina a criação em duas etapas não transacionais no frontend
--   (insert em product_variants + RPC separada de estoque inicial).
--   Agora, variação + saldo inicial + movimentação em inventory_movements
--   ocorrem dentro de uma única transação PostgreSQL. Qualquer falha
--   desfaz completamente a operação (zero registros parciais).
-- ============================================================================

create or replace function public.create_product_variant_with_initial_stock(
  p_business_id uuid,
  p_product_id uuid,
  p_label text,
  p_size text default null,
  p_color text default null,
  p_model text default null,
  p_sku text default null,
  p_barcode text default null,
  p_price_override_cents integer default null,
  p_min_stock_quantity numeric(12, 3) default 0,
  p_initial_stock numeric(12, 3) default 0,
  p_idempotency_key text default null
)
returns table (
  id uuid,
  business_id uuid,
  product_id uuid,
  label text,
  size text,
  color text,
  model text,
  sku text,
  barcode text,
  price_override_cents integer,
  stock_quantity numeric(12, 3),
  min_stock_quantity numeric(12, 3),
  is_active boolean,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_label text := trim(coalesce(p_label, ''));
  v_size text := nullif(trim(coalesce(p_size, '')), '');
  v_color text := nullif(trim(coalesce(p_color, '')), '');
  v_model text := nullif(trim(coalesce(p_model, '')), '');
  v_sku text := nullif(trim(coalesce(p_sku, '')), '');
  v_barcode text := nullif(trim(coalesce(p_barcode, '')), '');
  v_min_stock numeric(12, 3) := round(coalesce(p_min_stock_quantity, 0), 3);
  v_initial numeric(12, 3) := round(coalesce(p_initial_stock, 0), 3);
  v_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_existing_variant_id uuid;
  v_product_exists uuid;
  v_variant public.product_variants%rowtype;
begin
  if v_user_id is null then
    raise exception 'Usuário não autenticado.' using errcode = '42501';
  end if;

  if not public.has_business_role(p_business_id, array['owner', 'manager']::public.business_role[]) then
    raise exception 'Apenas proprietários e gerentes podem cadastrar variações de produtos.' using errcode = '42501';
  end if;

  if char_length(v_label) < 1 or char_length(v_label) > 100 then
    raise exception 'Informe o nome da variação (entre 1 e 100 caracteres).' using errcode = '22023';
  end if;

  if v_size is not null and char_length(v_size) > 30 then
    raise exception 'O tamanho deve ter no máximo 30 caracteres.' using errcode = '22023';
  end if;

  if v_color is not null and char_length(v_color) > 40 then
    raise exception 'A cor deve ter no máximo 40 caracteres.' using errcode = '22023';
  end if;

  if v_model is not null and char_length(v_model) > 60 then
    raise exception 'O modelo deve ter no máximo 60 caracteres.' using errcode = '22023';
  end if;

  if v_sku is not null and char_length(v_sku) > 64 then
    raise exception 'O SKU deve ter no máximo 64 caracteres.' using errcode = '22023';
  end if;

  if v_barcode is not null and char_length(v_barcode) > 64 then
    raise exception 'O código de barras deve ter no máximo 64 caracteres.' using errcode = '22023';
  end if;

  if p_price_override_cents is not null and p_price_override_cents < 0 then
    raise exception 'O preço específico da variação não pode ser negativo.' using errcode = '22023';
  end if;

  if v_min_stock < 0 then
    raise exception 'O estoque mínimo não pode ser negativo.' using errcode = '22023';
  end if;

  if v_initial < 0 then
    raise exception 'O estoque inicial não pode ser negativo.' using errcode = '22023';
  end if;

  if v_key is not null and (char_length(v_key) < 8 or char_length(v_key) > 120) then
    raise exception 'Chave de idempotência inválida.' using errcode = '22023';
  end if;

  -- Proteção contra reenvio duplicado quando houver chave de idempotência
  if v_key is not null then
    select m.variant_id
    into v_existing_variant_id
    from public.inventory_movements m
    where m.business_id = p_business_id
      and m.idempotency_key = v_key
      and m.variant_id is not null
    limit 1;

    if v_existing_variant_id is not null then
      select * into v_variant
      from public.product_variants v
      where v.id = v_existing_variant_id
        and v.business_id = p_business_id;

      if v_variant.id is not null then
        return query
        select
          v_variant.id,
          v_variant.business_id,
          v_variant.product_id,
          v_variant.label,
          v_variant.size,
          v_variant.color,
          v_variant.model,
          v_variant.sku,
          v_variant.barcode,
          v_variant.price_override_cents,
          v_variant.stock_quantity,
          v_variant.min_stock_quantity,
          v_variant.is_active,
          v_variant.created_at,
          v_variant.updated_at;
        return;
      end if;
    end if;
  end if;

  -- Garante que o produto existe e pertence ao mesmo estabelecimento
  select p.id
  into v_product_exists
  from public.products p
  where p.id = p_product_id
    and p.business_id = p_business_id;

  if v_product_exists is null then
    raise exception 'Produto não encontrado neste estabelecimento.' using errcode = 'P0002';
  end if;

  insert into public.product_variants (
    business_id,
    product_id,
    label,
    size,
    color,
    model,
    sku,
    barcode,
    price_override_cents,
    stock_quantity,
    min_stock_quantity,
    is_active
  )
  values (
    p_business_id,
    p_product_id,
    v_label,
    v_size,
    v_color,
    v_model,
    v_sku,
    v_barcode,
    p_price_override_cents,
    0,
    v_min_stock,
    true
  )
  returning * into v_variant;

  -- Registra saldo inicial na mesma transação: qualquer erro reverte a variação
  if v_initial > 0 then
    perform public.record_variant_inventory_movement(
      p_business_id,
      v_variant.id,
      'in'::public.stock_movement_type,
      v_initial,
      'Saldo inicial da variação',
      coalesce(v_key, 'vinit-' || v_variant.id::text)
    );

    select * into v_variant
    from public.product_variants v
    where v.id = v_variant.id
      and v.business_id = p_business_id;
  end if;

  return query
  select
    v_variant.id,
    v_variant.business_id,
    v_variant.product_id,
    v_variant.label,
    v_variant.size,
    v_variant.color,
    v_variant.model,
    v_variant.sku,
    v_variant.barcode,
    v_variant.price_override_cents,
    v_variant.stock_quantity,
    v_variant.min_stock_quantity,
    v_variant.is_active,
    v_variant.created_at,
    v_variant.updated_at;
end;
$$;

revoke all on function public.create_product_variant_with_initial_stock(
  uuid, uuid, text, text, text, text, text, text, integer, numeric, numeric, text
) from public, anon;

grant execute on function public.create_product_variant_with_initial_stock(
  uuid, uuid, text, text, text, text, text, text, integer, numeric, numeric, text
) to authenticated;
