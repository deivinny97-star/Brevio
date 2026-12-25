import { getSupabaseClient } from '@/src/services/supabase/client';
import { normalizeAppError } from '@/src/lib/errors';
import { isValidUuid } from '@/src/lib/validation';
import { generateIdempotencyKey } from '@/src/lib/catalogValidation';
import type { ServiceResult } from '@/src/services/businesses/businessesService';
import type {
  PaymentMethod,
  WorkOrderItemRecord,
  WorkOrderRecord,
  WorkOrderStatus,
} from '@/src/types/domain';

const SUPABASE_UNCONFIGURED = {
  ok: false as const,
  code: 'supabase_unconfigured',
  error: 'Banco de dados Supabase ainda não conectado neste ambiente.',
  retryable: false,
};

export async function listWorkOrders(businessId: string): Promise<ServiceResult<WorkOrderRecord[]>> {
  if (!isValidUuid(businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { data: rows, error } = await client
      .from('work_orders')
      .select(
        'id, business_id, order_number, customer_id, vehicle_id, professional_id, status, reported_issue, diagnosis_notes, estimated_delivery_at, services_total_cents, parts_total_cents, discount_cents, total_cents, payment_method, canceled_reason, created_at'
      )
      .eq('business_id', businessId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      const n = normalizeAppError(error, 'Não foi possível carregar as ordens de serviço.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }

    const orders = rows ?? [];
    if (orders.length === 0) return { ok: true, data: [] };

    const woIds = orders.map((o) => o.id);
    const profIds = [...new Set(orders.map((o) => o.professional_id).filter(Boolean) as string[])];

    const [itemsRes, custsRes, vehsRes, profsRes] = await Promise.all([
      client
        .from('work_order_items')
        .select('id, work_order_id, item_type, service_id, product_id, description, quantity, unit_price_cents, line_total_cents, stock_deducted')
        .eq('business_id', businessId)
        .in('work_order_id', woIds),
      client
        .from('customers')
        .select('id, full_name')
        .eq('business_id', businessId)
        .in('id', [...new Set(orders.map((o) => o.customer_id))]),
      client
        .from('customer_vehicles')
        .select('id, brand, model, year, plate')
        .eq('business_id', businessId)
        .in('id', [...new Set(orders.map((o) => o.vehicle_id))]),
      profIds.length > 0
        ? client.from('professionals').select('id, name').eq('business_id', businessId).in('id', profIds)
        : Promise.resolve({ data: [] as Array<{ id: string; name: string }>, error: null }),
    ]);

    if (itemsRes.error) {
      const n = normalizeAppError(itemsRes.error, 'Não foi possível carregar os itens das ordens de serviço.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    if (custsRes.error) {
      const n = normalizeAppError(custsRes.error, 'Não foi possível carregar os clientes vinculados às ordens de serviço.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    if (vehsRes.error) {
      const n = normalizeAppError(vehsRes.error, 'Não foi possível carregar os veículos vinculados às ordens de serviço.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    if (profsRes.error) {
      const n = normalizeAppError(profsRes.error, 'Não foi possível carregar os profissionais vinculados às ordens de serviço.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }

    const itemsByWo = new Map<string, WorkOrderItemRecord[]>();
    for (const it of itemsRes.data ?? []) {
      const list = itemsByWo.get(it.work_order_id) ?? [];
      list.push({
        id: it.id,
        itemType: it.item_type === 'part' ? 'part' : 'service',
        serviceId: it.service_id,
        productId: it.product_id,
        description: it.description,
        quantity: Number(it.quantity),
        unitPriceCents: it.unit_price_cents,
        lineTotalCents: it.line_total_cents,
        stockDeducted: it.stock_deducted,
      });
      itemsByWo.set(it.work_order_id, list);
    }

    const custMap = new Map((custsRes.data ?? []).map((c) => [c.id, c.full_name]));
    const vehMap = new Map(
      (vehsRes.data ?? []).map((v) => [
        v.id,
        `${v.brand} ${v.model}${v.year ? ` ${v.year}` : ''}${v.plate ? ` (${v.plate})` : ''}`,
      ])
    );
    const profMap = new Map((profsRes.data ?? []).map((p) => [p.id, p.name]));

    return {
      ok: true,
      data: orders.map((o) => ({
        id: o.id,
        businessId: o.business_id,
        orderNumber: o.order_number,
        customerId: o.customer_id,
        customerName: custMap.get(o.customer_id) ?? 'Cliente',
        vehicleId: o.vehicle_id,
        vehicleLabel: vehMap.get(o.vehicle_id) ?? 'Veículo',
        professionalId: o.professional_id,
        professionalName: o.professional_id ? profMap.get(o.professional_id) ?? null : null,
        status: o.status,
        reportedIssue: o.reported_issue,
        diagnosisNotes: o.diagnosis_notes,
        estimatedDeliveryAt: o.estimated_delivery_at,
        servicesTotalCents: o.services_total_cents,
        partsTotalCents: o.parts_total_cents,
        discountCents: o.discount_cents,
        totalCents: o.total_cents,
        paymentMethod: o.payment_method,
        canceledReason: o.canceled_reason,
        items: itemsByWo.get(o.id) ?? [],
        createdAt: o.created_at,
      })),
    };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível carregar as ordens de serviço.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function createWorkOrder(params: {
  businessId: string;
  customerId: string;
  vehicleId: string;
  professionalId?: string | null;
  reportedIssue: string;
  estimatedDeliveryAt?: string | null;
}): Promise<ServiceResult<string>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  if (!isValidUuid(params.customerId) || !isValidUuid(params.vehicleId) || params.reportedIssue.trim().length < 3) {
    return { ok: false, code: 'validation_error', error: 'Selecione cliente, veículo e descreva o problema informado.', retryable: false };
  }

  try {
    const { data, error } = await client.rpc('create_work_order_atomic', {
      p_business_id: params.businessId,
      p_customer_id: params.customerId,
      p_vehicle_id: params.vehicleId,
      p_professional_id: params.professionalId || null,
      p_reported_issue: params.reportedIssue.trim(),
      p_estimated_delivery_at: params.estimatedDeliveryAt || null,
      p_discount_cents: 0,
      p_idempotency_key: generateIdempotencyKey('wo'),
    });
    if (error) {
      const n = normalizeAppError(error, 'Não foi possível abrir a ordem de serviço.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: String(data) };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível abrir a ordem de serviço.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function addWorkOrderItem(params: {
  businessId: string;
  workOrderId: string;
  itemType: 'service' | 'part';
  serviceId?: string | null;
  productId?: string | null;
  quantity: number;
}): Promise<ServiceResult<string>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { data, error } = await client.rpc('add_work_order_item_atomic', {
      p_business_id: params.businessId,
      p_work_order_id: params.workOrderId,
      p_item_type: params.itemType,
      p_service_id: params.itemType === 'service' ? params.serviceId || null : null,
      p_product_id: params.itemType === 'part' ? params.productId || null : null,
      p_quantity: params.quantity,
      p_description: null,
    });
    if (error) {
      const n = normalizeAppError(error, 'Não foi possível adicionar o item à ordem.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: String(data) };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível adicionar o item à ordem.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function removeWorkOrderItem(params: {
  businessId: string;
  workOrderId: string;
  itemId: string;
}): Promise<ServiceResult<void>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { error } = await client.rpc('remove_work_order_item_atomic', {
      p_business_id: params.businessId,
      p_work_order_id: params.workOrderId,
      p_item_id: params.itemId,
    });
    if (error) {
      const n = normalizeAppError(error, 'Não foi possível remover o item da ordem.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: undefined };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível remover o item da ordem.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function changeWorkOrderStatus(params: {
  businessId: string;
  workOrderId: string;
  newStatus: WorkOrderStatus;
  reason?: string;
  paymentMethod?: PaymentMethod;
  diagnosisNotes?: string;
}): Promise<ServiceResult<void>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { error } = await client.rpc('change_work_order_status', {
      p_business_id: params.businessId,
      p_work_order_id: params.workOrderId,
      p_new_status: params.newStatus,
      p_reason: params.reason?.trim() || null,
      p_payment_method: params.paymentMethod ?? null,
      p_diagnosis_notes: params.diagnosisNotes?.trim() || null,
    });
    if (error) {
      const n = normalizeAppError(error, 'Não foi possível atualizar o status da ordem.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: undefined };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível atualizar o status da ordem.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}
