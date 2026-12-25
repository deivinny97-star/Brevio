import { getSupabaseClient } from '@/src/services/supabase/client';
import { normalizeAppError } from '@/src/lib/errors';
import { getBusinessPermissions } from '@/src/lib/permissions';
import { isValidUuid } from '@/src/lib/validation';
import { validateInventoryMovementForm } from '@/src/lib/catalogValidation';
import type { ServiceResult } from '@/src/services/businesses/businessesService';
import type {
  BusinessRole,
  InventoryMovementListResult,
  InventoryMovementRecord,
  RecordInventoryMovementInput,
  StockMovementType,
} from '@/src/types/domain';

const SUPABASE_UNCONFIGURED_RESULT = {
  ok: false as const,
  code: 'supabase_unconfigured',
  error:
    'Banco de dados Supabase ainda não conectado neste ambiente. Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para movimentar o estoque real.',
  retryable: false,
};

interface MovementRow {
  id: string;
  business_id: string;
  product_id: string;
  product_name: string;
  product_sku: string | null;
  movement_type: StockMovementType;
  quantity: number | string;
  previous_balance: number | string;
  new_balance: number | string;
  reason: string;
  created_by: string | null;
  responsible_name: string;
  created_at: string;
  was_duplicate?: boolean;
  total_count?: number | string;
}

function mapMovementRow(row: MovementRow): InventoryMovementRecord {
  return {
    id: row.id,
    businessId: row.business_id,
    productId: row.product_id,
    productName: row.product_name,
    productSku: row.product_sku,
    movementType: row.movement_type,
    quantity: Number(row.quantity ?? 0),
    previousBalance: Number(row.previous_balance ?? 0),
    newBalance: Number(row.new_balance ?? 0),
    reason: row.reason,
    createdBy: row.created_by,
    responsibleName: row.responsible_name,
    createdAt: row.created_at,
    wasDuplicate: row.was_duplicate,
  };
}

export async function listInventoryMovements(params: {
  businessId: string;
  productId?: string | null;
  movementType?: 'all' | StockMovementType;
  page?: number;
  pageSize?: number;
}): Promise<ServiceResult<InventoryMovementListResult>> {
  const { businessId, productId = null, movementType = 'all', page = 1, pageSize = 20 } = params;

  if (!isValidUuid(businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }

  const safePage = Math.max(1, Math.floor(page));
  const safePageSize = Math.min(50, Math.max(1, Math.floor(pageSize)));
  const safeProductId = productId && isValidUuid(productId) ? productId : null;

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  try {
    const { data, error } = await client.rpc('get_business_inventory_movements', {
      p_business_id: businessId,
      p_product_id: safeProductId,
      p_movement_type: movementType,
      p_page: safePage,
      p_page_size: safePageSize,
    });

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível carregar o histórico de estoque.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    const rows = (data ?? []) as MovementRow[];
    const totalCount = rows.length > 0 ? Number(rows[0].total_count ?? rows.length) : 0;

    return {
      ok: true,
      data: {
        items: rows.map(mapMovementRow),
        totalCount: Number.isFinite(totalCount) ? totalCount : rows.length,
        page: safePage,
        pageSize: safePageSize,
      },
    };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível carregar o histórico de estoque.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

/**
 * Registra entrada, saída ou ajuste administrativo via RPC atômica
 * record_inventory_movement (com lock FOR UPDATE e idempotência).
 * Nunca envia saldo anterior ou posterior calculado no navegador.
 */
export async function recordInventoryMovement(params: {
  businessId: string;
  role: BusinessRole;
  input: RecordInventoryMovementInput;
}): Promise<ServiceResult<InventoryMovementRecord>> {
  const { businessId, role, input } = params;

  if (!getBusinessPermissions(role).canMoveInventory) {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Apenas proprietários e gerentes podem registrar movimentações de estoque.',
      retryable: false,
    };
  }

  if (!isValidUuid(businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }

  const validation = validateInventoryMovementForm(input);
  if (!validation.valid) {
    return {
      ok: false,
      code: 'validation_error',
      error: validation.error ?? 'Verifique os dados da movimentação.',
      retryable: false,
    };
  }

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  try {
    const { data, error } = await client.rpc('record_inventory_movement', {
      p_business_id: businessId,
      p_product_id: validation.normalized.productId,
      p_movement_type: validation.normalized.movementType,
      p_quantity: validation.normalized.quantity,
      p_reason: validation.normalized.reason,
      p_idempotency_key: validation.normalized.idempotencyKey,
    });

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível registrar a movimentação de estoque.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      return {
        ok: false,
        code: 'empty_response',
        error: 'O servidor não confirmou o registro da movimentação.',
        retryable: false,
      };
    }

    return { ok: true, data: mapMovementRow(row as MovementRow) };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível registrar a movimentação de estoque.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}
