import { getSupabaseClient } from '@/src/services/supabase/client';
import { normalizeAppError } from '@/src/lib/errors';
import { isValidUuid } from '@/src/lib/validation';
import { generateIdempotencyKey } from '@/src/lib/catalogValidation';
import type { ServiceResult } from '@/src/services/businesses/businessesService';
import type {
  DiningTableRecord,
  DiningTableStatus,
  FoodOrderItemRecord,
  FoodOrderMode,
  FoodOrderModifierSnapshot,
  FoodOrderRecord,
  FoodOrderStatus,
  PaymentMethod,
  ProductModifierRecord,
  ProductModifierType,
} from '@/src/types/domain';

const SUPABASE_UNCONFIGURED = {
  ok: false as const,
  code: 'supabase_unconfigured',
  error: 'Banco de dados Supabase ainda não conectado neste ambiente.',
  retryable: false,
};

export async function listDiningTables(businessId: string): Promise<ServiceResult<DiningTableRecord[]>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { data, error } = await client
      .from('dining_tables')
      .select('id, business_id, label, capacity, status, is_active')
      .eq('business_id', businessId)
      .eq('is_active', true)
      .order('label', { ascending: true });

    if (error) {
      const n = normalizeAppError(error, 'Não foi possível carregar as mesas.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return {
      ok: true,
      data: (data ?? []).map((t) => ({
        id: t.id,
        businessId: t.business_id,
        label: t.label,
        capacity: t.capacity,
        status: t.status,
        isActive: t.is_active,
      })),
    };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível carregar as mesas.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function createDiningTable(params: {
  businessId: string;
  label: string;
  capacity: number;
}): Promise<ServiceResult<void>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;
  if (!params.label.trim()) {
    return { ok: false, code: 'validation_error', error: 'Informe a identificação da mesa.', retryable: false };
  }

  try {
    const { error } = await client.from('dining_tables').insert({
      business_id: params.businessId,
      label: params.label.trim(),
      capacity: Math.max(1, Math.min(50, Math.round(params.capacity || 4))),
    });
    if (error) {
      const n = normalizeAppError(error, 'Não foi possível cadastrar a mesa.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: undefined };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível cadastrar a mesa.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function updateDiningTableStatus(params: {
  businessId: string;
  tableId: string;
  status: DiningTableStatus;
}): Promise<ServiceResult<void>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { error } = await client
      .from('dining_tables')
      .update({ status: params.status })
      .eq('id', params.tableId)
      .eq('business_id', params.businessId);
    if (error) {
      const n = normalizeAppError(error, 'Não foi possível atualizar a mesa.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: undefined };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível atualizar a mesa.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function listProductModifiers(businessId: string): Promise<ServiceResult<ProductModifierRecord[]>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { data, error } = await client
      .from('product_modifiers')
      .select('id, business_id, product_id, modifier_type, name, price_cents, is_active')
      .eq('business_id', businessId)
      .eq('is_active', true)
      .order('modifier_type', { ascending: true })
      .order('name', { ascending: true });

    if (error) {
      const n = normalizeAppError(error, 'Não foi possível carregar sabores e adicionais.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return {
      ok: true,
      data: (data ?? []).map((m) => ({
        id: m.id,
        businessId: m.business_id,
        productId: m.product_id,
        modifierType: m.modifier_type,
        name: m.name,
        priceCents: m.price_cents,
        isActive: m.is_active,
      })),
    };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível carregar sabores e adicionais.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function createProductModifier(params: {
  businessId: string;
  modifierType: ProductModifierType;
  name: string;
  priceCents: number;
}): Promise<ServiceResult<void>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;
  if (!params.name.trim()) {
    return { ok: false, code: 'validation_error', error: 'Informe o nome do item.', retryable: false };
  }

  try {
    const { error } = await client.from('product_modifiers').insert({
      business_id: params.businessId,
      modifier_type: params.modifierType,
      name: params.name.trim(),
      price_cents: Math.max(0, Math.round(params.priceCents)),
    });
    if (error) {
      const n = normalizeAppError(error, 'Não foi possível cadastrar o complemento.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: undefined };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível cadastrar o complemento.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function listFoodOrders(businessId: string): Promise<ServiceResult<FoodOrderRecord[]>> {
  if (!isValidUuid(businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { data: rows, error } = await client
      .from('food_orders')
      .select(
        'id, business_id, order_number, mode, status, customer_id, table_id, subtotal_cents, discount_cents, total_cents, payment_method, notes, started_preparing_at, ready_at, completed_at, canceled_reason, created_at'
      )
      .eq('business_id', businessId)
      .order('created_at', { ascending: false })
      .limit(60);

    if (error) {
      const n = normalizeAppError(error, 'Não foi possível carregar os pedidos.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }

    const orders = rows ?? [];
    if (orders.length === 0) return { ok: true, data: [] };

    const orderIds = orders.map((o) => o.id);
    const custIds = [...new Set(orders.map((o) => o.customer_id).filter(Boolean) as string[])];
    const tableIds = [...new Set(orders.map((o) => o.table_id).filter(Boolean) as string[])];

    const [itemsRes, custsRes, tablesRes] = await Promise.all([
      client
        .from('food_order_items')
        .select('id, food_order_id, product_id, product_name, quantity, unit_price_cents, modifiers_json, modifiers_total_cents, line_total_cents, notes')
        .eq('business_id', businessId)
        .in('food_order_id', orderIds),
      custIds.length > 0
        ? client.from('customers').select('id, full_name').eq('business_id', businessId).in('id', custIds)
        : Promise.resolve({ data: [] as Array<{ id: string; full_name: string }>, error: null }),
      tableIds.length > 0
        ? client.from('dining_tables').select('id, label').eq('business_id', businessId).in('id', tableIds)
        : Promise.resolve({ data: [] as Array<{ id: string; label: string }>, error: null }),
    ]);

    if (itemsRes.error) {
      const n = normalizeAppError(itemsRes.error, 'Não foi possível carregar os itens dos pedidos.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    if (custsRes.error) {
      const n = normalizeAppError(custsRes.error, 'Não foi possível carregar os clientes vinculados aos pedidos.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    if (tablesRes.error) {
      const n = normalizeAppError(tablesRes.error, 'Não foi possível carregar as mesas vinculadas aos pedidos.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }

    const itemsByOrder = new Map<string, FoodOrderItemRecord[]>();
    for (const it of itemsRes.data ?? []) {
      const list = itemsByOrder.get(it.food_order_id) ?? [];
      const mods = Array.isArray(it.modifiers_json)
        ? (it.modifiers_json as unknown as FoodOrderModifierSnapshot[])
        : [];
      list.push({
        id: it.id,
        productId: it.product_id,
        productName: it.product_name,
        quantity: Number(it.quantity),
        unitPriceCents: it.unit_price_cents,
        modifiers: mods,
        modifiersTotalCents: it.modifiers_total_cents,
        lineTotalCents: it.line_total_cents,
        notes: it.notes,
      });
      itemsByOrder.set(it.food_order_id, list);
    }

    const custMap = new Map((custsRes.data ?? []).map((c) => [c.id, c.full_name]));
    const tableMap = new Map((tablesRes.data ?? []).map((t) => [t.id, t.label]));

    return {
      ok: true,
      data: orders.map((o) => ({
        id: o.id,
        businessId: o.business_id,
        orderNumber: o.order_number,
        mode: o.mode,
        status: o.status,
        customerId: o.customer_id,
        customerName: o.customer_id ? custMap.get(o.customer_id) ?? 'Cliente' : null,
        tableId: o.table_id,
        tableLabel: o.table_id ? tableMap.get(o.table_id) ?? 'Mesa' : null,
        subtotalCents: o.subtotal_cents,
        discountCents: o.discount_cents,
        totalCents: o.total_cents,
        paymentMethod: o.payment_method,
        notes: o.notes,
        startedPreparingAt: o.started_preparing_at,
        readyAt: o.ready_at,
        completedAt: o.completed_at,
        canceledReason: o.canceled_reason,
        items: itemsByOrder.get(o.id) ?? [],
        createdAt: o.created_at,
      })),
    };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível carregar os pedidos.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function createFoodOrder(params: {
  businessId: string;
  mode: FoodOrderMode;
  customerId?: string | null;
  tableId?: string | null;
  paymentMethod?: PaymentMethod | null;
  discountCents?: number;
  notes?: string;
  items: Array<{ productId: string; quantity: number; modifierIds?: string[]; notes?: string }>;
  idempotencyKey?: string;
}): Promise<ServiceResult<string>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  if (params.items.length === 0) {
    return { ok: false, code: 'validation_error', error: 'Adicione pelo menos um item ao pedido.', retryable: false };
  }

  try {
    const { data, error } = await client.rpc('create_food_order_atomic', {
      p_business_id: params.businessId,
      p_mode: params.mode,
      p_customer_id: params.customerId || null,
      p_table_id: params.mode === 'dine_in' ? params.tableId || null : null,
      p_payment_method: params.paymentMethod ?? null,
      p_discount_cents: Math.max(0, Math.round(params.discountCents ?? 0)),
      p_notes: params.notes?.trim() || null,
      p_items: params.items.map((it) => ({
        productId: it.productId,
        quantity: it.quantity,
        modifierIds: it.modifierIds ?? [],
        notes: it.notes?.trim() || '',
      })),
      p_idempotency_key: params.idempotencyKey || generateIdempotencyKey('fo'),
    });
    if (error) {
      const n = normalizeAppError(error, 'Não foi possível criar o pedido.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: String(data) };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível criar o pedido.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function changeFoodOrderStatus(params: {
  businessId: string;
  orderId: string;
  newStatus: FoodOrderStatus;
  reason?: string;
  paymentMethod?: PaymentMethod;
}): Promise<ServiceResult<void>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { error } = await client.rpc('change_food_order_status', {
      p_business_id: params.businessId,
      p_order_id: params.orderId,
      p_new_status: params.newStatus,
      p_reason: params.reason?.trim() || null,
      p_payment_method: params.paymentMethod ?? null,
    });
    if (error) {
      const n = normalizeAppError(error, 'Não foi possível atualizar o status do pedido.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: undefined };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível atualizar o status do pedido.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}
