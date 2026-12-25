import { getSupabaseClient } from '@/src/services/supabase/client';
import { normalizeAppError } from '@/src/lib/errors';
import { isValidUuid } from '@/src/lib/validation';
import { generateIdempotencyKey } from '@/src/lib/catalogValidation';
import type { ServiceResult } from '@/src/services/businesses/businessesService';
import type {
  PaymentMethod,
  ProductVariantRecord,
  SaleItemRecord,
  SaleRecord,
  StockMovementType,
} from '@/src/types/domain';

const SUPABASE_UNCONFIGURED = {
  ok: false as const,
  code: 'supabase_unconfigured',
  error: 'Banco de dados Supabase ainda não conectado neste ambiente.',
  retryable: false,
};

export async function listProductVariants(businessId: string): Promise<ServiceResult<ProductVariantRecord[]>> {
  if (!isValidUuid(businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { data, error } = await client
      .from('product_variants')
      .select(
        'id, business_id, product_id, label, size, color, model, sku, barcode, price_override_cents, stock_quantity, min_stock_quantity, is_active'
      )
      .eq('business_id', businessId)
      .eq('is_active', true)
      .order('label', { ascending: true });

    if (error) {
      const n = normalizeAppError(error, 'Não foi possível carregar as variações de produtos.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }

    const rows = data ?? [];
    let prodMap = new Map<string, string>();
    if (rows.length > 0) {
      const { data: prods, error: prodsError } = await client
        .from('products')
        .select('id, name')
        .eq('business_id', businessId)
        .in('id', [...new Set(rows.map((r) => r.product_id))]);
      if (prodsError) {
        const n = normalizeAppError(prodsError, 'Não foi possível carregar os produtos vinculados às variações.');
        return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
      }
      prodMap = new Map((prods ?? []).map((p) => [p.id, p.name]));
    }

    return {
      ok: true,
      data: rows.map((r) => ({
        id: r.id,
        businessId: r.business_id,
        productId: r.product_id,
        productName: prodMap.get(r.product_id) ?? 'Produto',
        label: r.label,
        size: r.size,
        color: r.color,
        model: r.model,
        sku: r.sku,
        barcode: r.barcode,
        priceOverrideCents: r.price_override_cents,
        stockQuantity: Number(r.stock_quantity ?? 0),
        minStockQuantity: Number(r.min_stock_quantity ?? 0),
        isActive: r.is_active,
      })),
    };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível carregar as variações de produtos.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function createProductVariant(params: {
  businessId: string;
  productId: string;
  label: string;
  size?: string;
  color?: string;
  model?: string;
  sku?: string;
  barcode?: string;
  priceOverrideCents?: number | null;
  minStockQuantity?: number;
  initialStock?: number;
  idempotencyKey?: string;
}): Promise<ServiceResult<ProductVariantRecord>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  if (!isValidUuid(params.businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }

  const trimmedLabel = params.label.trim();
  if (!isValidUuid(params.productId) || !trimmedLabel) {
    return { ok: false, code: 'validation_error', error: 'Selecione o produto e informe o nome da variação.', retryable: false };
  }

  const minStock = params.minStockQuantity ?? 0;
  const initialStock = params.initialStock ?? 0;
  if (!Number.isFinite(minStock) || minStock < 0 || !Number.isFinite(initialStock) || initialStock < 0) {
    return {
      ok: false,
      code: 'validation_error',
      error: 'Informe quantidades de estoque válidas (maiores ou iguais a zero).',
      retryable: false,
    };
  }

  if (
    params.priceOverrideCents !== undefined &&
    params.priceOverrideCents !== null &&
    (!Number.isFinite(params.priceOverrideCents) || params.priceOverrideCents < 0)
  ) {
    return {
      ok: false,
      code: 'validation_error',
      error: 'O preço específico da variação não pode ser negativo.',
      retryable: false,
    };
  }

  const idempotencyKey = params.idempotencyKey?.trim() || generateIdempotencyKey('vinit');

  try {
    const { data, error } = await client.rpc('create_product_variant_with_initial_stock', {
      p_business_id: params.businessId,
      p_product_id: params.productId,
      p_label: trimmedLabel,
      p_size: params.size?.trim() || null,
      p_color: params.color?.trim() || null,
      p_model: params.model?.trim() || null,
      p_sku: params.sku?.trim() || null,
      p_barcode: params.barcode?.trim() || null,
      p_price_override_cents: params.priceOverrideCents ?? null,
      p_min_stock_quantity: minStock,
      p_initial_stock: initialStock,
      p_idempotency_key: idempotencyKey,
    });

    if (error) {
      const n = normalizeAppError(error, 'Não foi possível cadastrar a variação.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }

    const row = Array.isArray(data) ? data[0] : null;
    if (!row) {
      return {
        ok: false,
        code: 'empty_response',
        error: 'Não foi possível confirmar o cadastro da variação e do saldo inicial.',
        retryable: true,
      };
    }

    return {
      ok: true,
      data: {
        id: row.id,
        businessId: row.business_id,
        productId: row.product_id,
        label: row.label,
        size: row.size,
        color: row.color,
        model: row.model,
        sku: row.sku,
        barcode: row.barcode,
        priceOverrideCents: row.price_override_cents,
        stockQuantity: Number(row.stock_quantity ?? 0),
        minStockQuantity: Number(row.min_stock_quantity ?? 0),
        isActive: row.is_active,
      },
    };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível cadastrar a variação.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function recordVariantStockMovement(params: {
  businessId: string;
  variantId: string;
  movementType: StockMovementType;
  quantity: number;
  reason: string;
}): Promise<ServiceResult<number>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { data, error } = await client.rpc('record_variant_inventory_movement', {
      p_business_id: params.businessId,
      p_variant_id: params.variantId,
      p_movement_type: params.movementType,
      p_quantity: params.quantity,
      p_reason: params.reason.trim(),
      p_idempotency_key: generateIdempotencyKey('vmov'),
    });
    if (error) {
      const n = normalizeAppError(error, 'Não foi possível movimentar o estoque da variação.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: Number(data ?? 0) };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível movimentar o estoque da variação.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function listSales(businessId: string): Promise<ServiceResult<SaleRecord[]>> {
  if (!isValidUuid(businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { data: salesRows, error } = await client
      .from('sales')
      .select(
        'id, business_id, sale_number, customer_id, status, subtotal_cents, discount_cents, total_cents, payment_method, notes, canceled_reason, canceled_at, created_at'
      )
      .eq('business_id', businessId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      const n = normalizeAppError(error, 'Não foi possível carregar as vendas.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }

    const sales = salesRows ?? [];
    if (sales.length === 0) return { ok: true, data: [] };

    const saleIds = sales.map((s) => s.id);
    const customerIds = [...new Set(sales.map((s) => s.customer_id).filter(Boolean) as string[])];

    const [itemsRes, custsRes] = await Promise.all([
      client
        .from('sale_items')
        .select('id, sale_id, product_id, variant_id, product_name, variant_label, quantity, unit_price_cents, line_total_cents')
        .eq('business_id', businessId)
        .in('sale_id', saleIds),
      customerIds.length > 0
        ? client.from('customers').select('id, full_name').eq('business_id', businessId).in('id', customerIds)
        : Promise.resolve({ data: [] as Array<{ id: string; full_name: string }>, error: null }),
    ]);

    if (itemsRes.error) {
      const n = normalizeAppError(itemsRes.error, 'Não foi possível carregar os itens das vendas.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    if (custsRes.error) {
      const n = normalizeAppError(custsRes.error, 'Não foi possível carregar os clientes vinculados às vendas.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }

    const itemsBySale = new Map<string, SaleItemRecord[]>();
    for (const it of itemsRes.data ?? []) {
      const arr = itemsBySale.get(it.sale_id) ?? [];
      arr.push({
        id: it.id,
        productId: it.product_id,
        variantId: it.variant_id,
        productName: it.product_name,
        variantLabel: it.variant_label,
        quantity: Number(it.quantity),
        unitPriceCents: it.unit_price_cents,
        lineTotalCents: it.line_total_cents,
      });
      itemsBySale.set(it.sale_id, arr);
    }

    const custMap = new Map((custsRes.data ?? []).map((c) => [c.id, c.full_name]));

    return {
      ok: true,
      data: sales.map((s) => ({
        id: s.id,
        businessId: s.business_id,
        saleNumber: s.sale_number,
        customerId: s.customer_id,
        customerName: s.customer_id ? custMap.get(s.customer_id) ?? 'Cliente' : null,
        status: s.status,
        subtotalCents: s.subtotal_cents,
        discountCents: s.discount_cents,
        totalCents: s.total_cents,
        paymentMethod: s.payment_method,
        notes: s.notes,
        canceledReason: s.canceled_reason,
        canceledAt: s.canceled_at,
        items: itemsBySale.get(s.id) ?? [],
        createdAt: s.created_at,
      })),
    };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível carregar as vendas.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function createSale(params: {
  businessId: string;
  customerId: string | null;
  paymentMethod: PaymentMethod;
  discountCents: number;
  notes?: string;
  items: Array<{ productId: string; variantId?: string | null; quantity: number }>;
  idempotencyKey?: string;
}): Promise<ServiceResult<string>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  if (params.items.length === 0) {
    return { ok: false, code: 'validation_error', error: 'Adicione pelo menos um produto à venda.', retryable: false };
  }

  try {
    const { data, error } = await client.rpc('create_sale_atomic', {
      p_business_id: params.businessId,
      p_customer_id: params.customerId || null,
      p_payment_method: params.paymentMethod,
      p_discount_cents: Math.max(0, Math.round(params.discountCents)),
      p_notes: params.notes?.trim() || null,
      p_items: params.items.map((it) => ({
        productId: it.productId,
        variantId: it.variantId || null,
        quantity: it.quantity,
      })),
      p_idempotency_key: params.idempotencyKey || generateIdempotencyKey('sale'),
    });

    if (error) {
      const n = normalizeAppError(error, 'Não foi possível finalizar a venda.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: String(data) };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível finalizar a venda.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function cancelSale(params: {
  businessId: string;
  saleId: string;
  reason: string;
}): Promise<ServiceResult<void>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  if (params.reason.trim().length < 3) {
    return { ok: false, code: 'validation_error', error: 'Informe o motivo do cancelamento (mínimo 3 caracteres).', retryable: false };
  }

  try {
    const { error } = await client.rpc('cancel_sale_atomic', {
      p_business_id: params.businessId,
      p_sale_id: params.saleId,
      p_reason: params.reason.trim(),
    });
    if (error) {
      const n = normalizeAppError(error, 'Não foi possível cancelar a venda.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: undefined };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível cancelar a venda.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}
