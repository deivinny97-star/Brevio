import { getSupabaseClient } from '@/src/services/supabase/client';
import { normalizeAppError } from '@/src/lib/errors';
import { getBusinessPermissions } from '@/src/lib/permissions';
import { isValidUuid } from '@/src/lib/validation';
import { generateIdempotencyKey, validateProductForm } from '@/src/lib/catalogValidation';
import type { ServiceResult } from '@/src/services/businesses/businessesService';
import type {
  BusinessRole,
  CatalogStatusFilter,
  ProductFormInput,
  ProductListResult,
  ProductRecord,
  StockFilter,
} from '@/src/types/domain';

const SUPABASE_UNCONFIGURED_RESULT = {
  ok: false as const,
  code: 'supabase_unconfigured',
  error:
    'Banco de dados Supabase ainda não conectado neste ambiente. Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para gerenciar produtos reais.',
  retryable: false,
};

interface ProductRow {
  id: string;
  business_id: string;
  category_id: string | null;
  category_name?: string | null;
  sku: string | null;
  barcode: string | null;
  name: string;
  description: string | null;
  price_cents: number;
  cost_cents: number | null;
  track_inventory: boolean;
  stock_quantity: number | string;
  min_stock_quantity: number | string;
  is_active: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

interface SearchProductRow extends ProductRow {
  category_name: string | null;
  total_count: number | string;
}

const PRODUCT_SELECT_COLUMNS =
  'id, business_id, category_id, sku, barcode, name, description, price_cents, cost_cents, track_inventory, stock_quantity, min_stock_quantity, is_active, archived_at, created_at, updated_at';

function mapProductRow(row: ProductRow): ProductRecord {
  return {
    id: row.id,
    businessId: row.business_id,
    categoryId: row.category_id,
    categoryName: row.category_name ?? null,
    sku: row.sku,
    barcode: row.barcode,
    name: row.name,
    description: row.description,
    priceCents: row.price_cents,
    costCents: row.cost_cents,
    trackInventory: row.track_inventory,
    stockQuantity: Number(row.stock_quantity ?? 0),
    minStockQuantity: Number(row.min_stock_quantity ?? 0),
    isActive: row.is_active,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listBusinessProducts(params: {
  businessId: string;
  search?: string;
  categoryId?: string | null;
  status?: CatalogStatusFilter;
  stockFilter?: StockFilter;
  page?: number;
  pageSize?: number;
}): Promise<ServiceResult<ProductListResult>> {
  const {
    businessId,
    search = '',
    categoryId = null,
    status = 'active',
    stockFilter = 'all',
    page = 1,
    pageSize = 20,
  } = params;

  if (!isValidUuid(businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }

  const safePage = Math.max(1, Math.floor(page));
  const safePageSize = Math.min(50, Math.max(1, Math.floor(pageSize)));
  const safeCategoryId = categoryId && isValidUuid(categoryId) ? categoryId : null;

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  try {
    const { data, error } = await client.rpc('search_business_products', {
      p_business_id: businessId,
      p_search: search.trim() || null,
      p_category_id: safeCategoryId,
      p_status: status,
      p_stock_filter: stockFilter,
      p_page: safePage,
      p_page_size: safePageSize,
    });

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível carregar os produtos.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    const rows = (data ?? []) as SearchProductRow[];
    const totalCount = rows.length > 0 ? Number(rows[0].total_count ?? rows.length) : 0;

    return {
      ok: true,
      data: {
        items: rows.map(mapProductRow),
        totalCount: Number.isFinite(totalCount) ? totalCount : rows.length,
        page: safePage,
        pageSize: safePageSize,
      },
    };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível carregar os produtos.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

/**
 * Cadastra um produto de forma atômica via RPC create_product_with_initial_stock,
 * garantindo que o saldo inicial (quando informado) seja registrado como movimentação
 * de entrada dentro da mesma transação no PostgreSQL.
 */
export async function createProduct(params: {
  businessId: string;
  role: BusinessRole;
  input: ProductFormInput;
  idempotencyKey?: string;
}): Promise<ServiceResult<ProductRecord>> {
  const { businessId, role, input, idempotencyKey } = params;

  if (!getBusinessPermissions(role).canManageCatalog) {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Apenas proprietários e gerentes podem cadastrar produtos.',
      retryable: false,
    };
  }

  if (!isValidUuid(businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }

  const validation = validateProductForm(input, { mode: 'create' });
  if (!validation.valid) {
    return {
      ok: false,
      code: 'validation_error',
      error: validation.error ?? 'Verifique os dados do produto.',
      retryable: false,
    };
  }

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  try {
    const { data, error } = await client.rpc('create_product_with_initial_stock', {
      p_business_id: businessId,
      p_name: validation.normalized.name,
      p_description: validation.normalized.description,
      p_category_id: validation.normalized.categoryId,
      p_sku: validation.normalized.sku,
      p_barcode: validation.normalized.barcode,
      p_price_cents: validation.normalized.priceCents,
      p_cost_cents: validation.normalized.costCents,
      p_track_inventory: validation.normalized.trackInventory,
      p_min_stock_quantity: validation.normalized.minStockQuantity,
      p_initial_stock: validation.normalized.initialStock,
      p_idempotency_key:
        validation.normalized.trackInventory && validation.normalized.initialStock > 0
          ? idempotencyKey || generateIdempotencyKey('init')
          : null,
    });

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível cadastrar o produto.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      return {
        ok: false,
        code: 'empty_response',
        error: 'O servidor não confirmou o cadastro do produto.',
        retryable: false,
      };
    }

    return { ok: true, data: mapProductRow(row as ProductRow) };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível cadastrar o produto.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

/**
 * Atualiza dados cadastrais do produto.
 * Nunca envia id, business_id nem stock_quantity no payload.
 * O saldo de estoque só pode ser alterado por movimentação controlada.
 */
export async function updateProduct(params: {
  businessId: string;
  productId: string;
  role: BusinessRole;
  input: ProductFormInput;
}): Promise<ServiceResult<ProductRecord>> {
  const { businessId, productId, role, input } = params;

  if (!getBusinessPermissions(role).canManageCatalog) {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Apenas proprietários e gerentes podem editar produtos.',
      retryable: false,
    };
  }

  if (!isValidUuid(businessId) || !isValidUuid(productId)) {
    return { ok: false, code: 'not_found', error: 'Produto não encontrado.', retryable: false };
  }

  const validation = validateProductForm(input, { mode: 'edit' });
  if (!validation.valid) {
    return {
      ok: false,
      code: 'validation_error',
      error: validation.error ?? 'Verifique os dados do produto.',
      retryable: false,
    };
  }

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  try {
    const { data, error } = await client
      .from('products')
      .update({
        category_id: validation.normalized.categoryId,
        sku: validation.normalized.sku,
        barcode: validation.normalized.barcode,
        name: validation.normalized.name,
        description: validation.normalized.description,
        price_cents: validation.normalized.priceCents,
        cost_cents: validation.normalized.costCents,
        track_inventory: validation.normalized.trackInventory,
        min_stock_quantity: validation.normalized.minStockQuantity,
      })
      .eq('id', productId)
      .eq('business_id', businessId)
      .select(PRODUCT_SELECT_COLUMNS)
      .maybeSingle();

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível atualizar o produto.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    if (!data) {
      return {
        ok: false,
        code: 'not_found',
        error: 'Produto não encontrado ou sem permissão neste estabelecimento.',
        retryable: false,
      };
    }

    return { ok: true, data: mapProductRow(data as ProductRow) };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível atualizar o produto.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

export async function setProductActiveStatus(params: {
  businessId: string;
  productId: string;
  role: BusinessRole;
  isActive: boolean;
}): Promise<ServiceResult<ProductRecord>> {
  const { businessId, productId, role, isActive } = params;

  if (!getBusinessPermissions(role).canManageCatalog) {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Apenas proprietários e gerentes podem alterar o status de produtos.',
      retryable: false,
    };
  }

  if (!isValidUuid(businessId) || !isValidUuid(productId)) {
    return { ok: false, code: 'not_found', error: 'Produto não encontrado.', retryable: false };
  }

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  try {
    const { data, error } = await client
      .from('products')
      .update({ is_active: isActive })
      .eq('id', productId)
      .eq('business_id', businessId)
      .select(PRODUCT_SELECT_COLUMNS)
      .maybeSingle();

    if (error) {
      const normalized = normalizeAppError(
        error,
        isActive ? 'Não foi possível reativar o produto.' : 'Não foi possível desativar o produto.'
      );
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    if (!data) {
      return {
        ok: false,
        code: 'not_found',
        error: 'Produto não encontrado ou sem permissão neste estabelecimento.',
        retryable: false,
      };
    }

    return { ok: true, data: mapProductRow(data as ProductRow) };
  } catch (error) {
    const normalized = normalizeAppError(
      error,
      isActive ? 'Não foi possível reativar o produto.' : 'Não foi possível desativar o produto.'
    );
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}
