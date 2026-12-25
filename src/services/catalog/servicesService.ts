import { getSupabaseClient } from '@/src/services/supabase/client';
import { normalizeAppError } from '@/src/lib/errors';
import { getBusinessPermissions } from '@/src/lib/permissions';
import { isValidUuid } from '@/src/lib/validation';
import { validateServiceForm } from '@/src/lib/catalogValidation';
import type { ServiceResult } from '@/src/services/businesses/businessesService';
import type {
  BusinessRole,
  CatalogStatusFilter,
  ServiceFormInput,
  ServiceListResult,
  ServiceRecord,
} from '@/src/types/domain';

const SUPABASE_UNCONFIGURED_RESULT = {
  ok: false as const,
  code: 'supabase_unconfigured',
  error:
    'Banco de dados Supabase ainda não conectado neste ambiente. Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para gerenciar serviços reais.',
  retryable: false,
};

interface ServiceRow {
  id: string;
  business_id: string;
  category_id: string | null;
  category_name?: string | null;
  name: string;
  description: string | null;
  duration_minutes: number | null;
  price_cents: number;
  is_active: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

interface SearchServiceRow extends ServiceRow {
  category_name: string | null;
  total_count: number | string;
}

const SERVICE_SELECT_COLUMNS =
  'id, business_id, category_id, name, description, duration_minutes, price_cents, is_active, archived_at, created_at, updated_at';

function mapServiceRow(row: ServiceRow): ServiceRecord {
  return {
    id: row.id,
    businessId: row.business_id,
    categoryId: row.category_id,
    categoryName: row.category_name ?? null,
    name: row.name,
    description: row.description,
    durationMinutes: row.duration_minutes,
    priceCents: row.price_cents,
    isActive: row.is_active,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listBusinessServices(params: {
  businessId: string;
  search?: string;
  categoryId?: string | null;
  status?: CatalogStatusFilter;
  page?: number;
  pageSize?: number;
}): Promise<ServiceResult<ServiceListResult>> {
  const { businessId, search = '', categoryId = null, status = 'active', page = 1, pageSize = 20 } = params;

  if (!isValidUuid(businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }

  const safePage = Math.max(1, Math.floor(page));
  const safePageSize = Math.min(50, Math.max(1, Math.floor(pageSize)));
  const safeCategoryId = categoryId && isValidUuid(categoryId) ? categoryId : null;

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  try {
    const { data, error } = await client.rpc('search_business_services', {
      p_business_id: businessId,
      p_search: search.trim() || null,
      p_category_id: safeCategoryId,
      p_status: status,
      p_page: safePage,
      p_page_size: safePageSize,
    });

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível carregar os serviços.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    const rows = (data ?? []) as SearchServiceRow[];
    const totalCount = rows.length > 0 ? Number(rows[0].total_count ?? rows.length) : 0;

    return {
      ok: true,
      data: {
        items: rows.map(mapServiceRow),
        totalCount: Number.isFinite(totalCount) ? totalCount : rows.length,
        page: safePage,
        pageSize: safePageSize,
      },
    };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível carregar os serviços.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

export async function createService(params: {
  businessId: string;
  role: BusinessRole;
  input: ServiceFormInput;
}): Promise<ServiceResult<ServiceRecord>> {
  const { businessId, role, input } = params;

  if (!getBusinessPermissions(role).canManageCatalog) {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Apenas proprietários e gerentes podem cadastrar serviços.',
      retryable: false,
    };
  }

  if (!isValidUuid(businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }

  const validation = validateServiceForm(input);
  if (!validation.valid) {
    return {
      ok: false,
      code: 'validation_error',
      error: validation.error ?? 'Verifique os dados do serviço.',
      retryable: false,
    };
  }

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  try {
    const { data, error } = await client
      .from('services')
      .insert({
        business_id: businessId,
        category_id: validation.normalized.categoryId,
        name: validation.normalized.name,
        description: validation.normalized.description,
        price_cents: validation.normalized.priceCents,
        duration_minutes: validation.normalized.durationMinutes,
        is_active: true,
      })
      .select(SERVICE_SELECT_COLUMNS)
      .single();

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível cadastrar o serviço.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    if (!data) {
      return {
        ok: false,
        code: 'empty_response',
        error: 'O servidor não confirmou o cadastro do serviço.',
        retryable: false,
      };
    }

    return { ok: true, data: mapServiceRow(data as ServiceRow) };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível cadastrar o serviço.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

export async function updateService(params: {
  businessId: string;
  serviceId: string;
  role: BusinessRole;
  input: ServiceFormInput;
}): Promise<ServiceResult<ServiceRecord>> {
  const { businessId, serviceId, role, input } = params;

  if (!getBusinessPermissions(role).canManageCatalog) {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Apenas proprietários e gerentes podem editar serviços.',
      retryable: false,
    };
  }

  if (!isValidUuid(businessId) || !isValidUuid(serviceId)) {
    return { ok: false, code: 'not_found', error: 'Serviço não encontrado.', retryable: false };
  }

  const validation = validateServiceForm(input);
  if (!validation.valid) {
    return {
      ok: false,
      code: 'validation_error',
      error: validation.error ?? 'Verifique os dados do serviço.',
      retryable: false,
    };
  }

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  try {
    const { data, error } = await client
      .from('services')
      .update({
        category_id: validation.normalized.categoryId,
        name: validation.normalized.name,
        description: validation.normalized.description,
        price_cents: validation.normalized.priceCents,
        duration_minutes: validation.normalized.durationMinutes,
      })
      .eq('id', serviceId)
      .eq('business_id', businessId)
      .select(SERVICE_SELECT_COLUMNS)
      .maybeSingle();

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível atualizar o serviço.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    if (!data) {
      return {
        ok: false,
        code: 'not_found',
        error: 'Serviço não encontrado ou sem permissão neste estabelecimento.',
        retryable: false,
      };
    }

    return { ok: true, data: mapServiceRow(data as ServiceRow) };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível atualizar o serviço.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

export async function setServiceActiveStatus(params: {
  businessId: string;
  serviceId: string;
  role: BusinessRole;
  isActive: boolean;
}): Promise<ServiceResult<ServiceRecord>> {
  const { businessId, serviceId, role, isActive } = params;

  if (!getBusinessPermissions(role).canManageCatalog) {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Apenas proprietários e gerentes podem alterar o status de serviços.',
      retryable: false,
    };
  }

  if (!isValidUuid(businessId) || !isValidUuid(serviceId)) {
    return { ok: false, code: 'not_found', error: 'Serviço não encontrado.', retryable: false };
  }

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  try {
    const { data, error } = await client
      .from('services')
      .update({ is_active: isActive })
      .eq('id', serviceId)
      .eq('business_id', businessId)
      .select(SERVICE_SELECT_COLUMNS)
      .maybeSingle();

    if (error) {
      const normalized = normalizeAppError(
        error,
        isActive ? 'Não foi possível reativar o serviço.' : 'Não foi possível desativar o serviço.'
      );
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    if (!data) {
      return {
        ok: false,
        code: 'not_found',
        error: 'Serviço não encontrado ou sem permissão neste estabelecimento.',
        retryable: false,
      };
    }

    return { ok: true, data: mapServiceRow(data as ServiceRow) };
  } catch (error) {
    const normalized = normalizeAppError(
      error,
      isActive ? 'Não foi possível reativar o serviço.' : 'Não foi possível desativar o serviço.'
    );
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}
