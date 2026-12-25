import { getSupabaseClient } from '@/src/services/supabase/client';
import { normalizeAppError } from '@/src/lib/errors';
import { getBusinessPermissions } from '@/src/lib/permissions';
import { isValidUuid } from '@/src/lib/validation';
import { validateCategoryForm } from '@/src/lib/catalogValidation';
import type { ServiceResult } from '@/src/services/businesses/businessesService';
import type {
  BusinessRole,
  CatalogCategoryFormInput,
  CatalogCategoryListResult,
  CatalogCategoryRecord,
  CatalogCategoryScope,
  CatalogStatusFilter,
} from '@/src/types/domain';

const SUPABASE_UNCONFIGURED_RESULT = {
  ok: false as const,
  code: 'supabase_unconfigured',
  error:
    'Banco de dados Supabase ainda não conectado neste ambiente. Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para gerenciar categorias reais.',
  retryable: false,
};

interface CategoryRow {
  id: string;
  business_id: string;
  name: string;
  description: string | null;
  scope: CatalogCategoryScope;
  is_active: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

interface SearchCategoryRow extends CategoryRow {
  total_count: number | string;
}

const CATEGORY_SELECT_COLUMNS =
  'id, business_id, name, description, scope, is_active, archived_at, created_at, updated_at';

function mapCategoryRow(row: CategoryRow): CatalogCategoryRecord {
  return {
    id: row.id,
    businessId: row.business_id,
    name: row.name,
    description: row.description,
    scope: row.scope,
    isActive: row.is_active,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listBusinessCategories(params: {
  businessId: string;
  search?: string;
  scope?: 'all' | CatalogCategoryScope;
  status?: CatalogStatusFilter;
  page?: number;
  pageSize?: number;
}): Promise<ServiceResult<CatalogCategoryListResult>> {
  const { businessId, search = '', scope = 'all', status = 'active', page = 1, pageSize = 20 } = params;

  if (!isValidUuid(businessId)) {
    return {
      ok: false,
      code: 'invalid_business',
      error: 'Estabelecimento inválido.',
      retryable: false,
    };
  }

  const safePage = Math.max(1, Math.floor(page));
  const safePageSize = Math.min(50, Math.max(1, Math.floor(pageSize)));

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  try {
    const { data, error } = await client.rpc('search_business_categories', {
      p_business_id: businessId,
      p_search: search.trim() || null,
      p_scope: scope,
      p_status: status,
      p_page: safePage,
      p_page_size: safePageSize,
    });

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível carregar as categorias.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    const rows = (data ?? []) as SearchCategoryRow[];
    const totalCount = rows.length > 0 ? Number(rows[0].total_count ?? rows.length) : 0;

    return {
      ok: true,
      data: {
        items: rows.map(mapCategoryRow),
        totalCount: Number.isFinite(totalCount) ? totalCount : rows.length,
        page: safePage,
        pageSize: safePageSize,
      },
    };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível carregar as categorias.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

export async function createCategory(params: {
  businessId: string;
  role: BusinessRole;
  input: CatalogCategoryFormInput;
}): Promise<ServiceResult<CatalogCategoryRecord>> {
  const { businessId, role, input } = params;

  if (!getBusinessPermissions(role).canManageCatalog) {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Apenas proprietários e gerentes podem cadastrar categorias.',
      retryable: false,
    };
  }

  if (!isValidUuid(businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }

  const validation = validateCategoryForm(input);
  if (!validation.valid) {
    return {
      ok: false,
      code: 'validation_error',
      error: validation.error ?? 'Verifique os dados da categoria.',
      retryable: false,
    };
  }

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  try {
    const { data, error } = await client
      .from('catalog_categories')
      .insert({
        business_id: businessId,
        name: validation.normalized.name,
        description: validation.normalized.description,
        scope: validation.normalized.scope,
        is_active: true,
      })
      .select(CATEGORY_SELECT_COLUMNS)
      .single();

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível cadastrar a categoria.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    if (!data) {
      return {
        ok: false,
        code: 'empty_response',
        error: 'O servidor não confirmou o cadastro da categoria.',
        retryable: false,
      };
    }

    return { ok: true, data: mapCategoryRow(data as CategoryRow) };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível cadastrar a categoria.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

export async function updateCategory(params: {
  businessId: string;
  categoryId: string;
  role: BusinessRole;
  input: CatalogCategoryFormInput;
}): Promise<ServiceResult<CatalogCategoryRecord>> {
  const { businessId, categoryId, role, input } = params;

  if (!getBusinessPermissions(role).canManageCatalog) {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Apenas proprietários e gerentes podem editar categorias.',
      retryable: false,
    };
  }

  if (!isValidUuid(businessId) || !isValidUuid(categoryId)) {
    return { ok: false, code: 'not_found', error: 'Categoria não encontrada.', retryable: false };
  }

  const validation = validateCategoryForm(input);
  if (!validation.valid) {
    return {
      ok: false,
      code: 'validation_error',
      error: validation.error ?? 'Verifique os dados da categoria.',
      retryable: false,
    };
  }

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  try {
    const { data, error } = await client
      .from('catalog_categories')
      .update({
        name: validation.normalized.name,
        description: validation.normalized.description,
        scope: validation.normalized.scope,
      })
      .eq('id', categoryId)
      .eq('business_id', businessId)
      .select(CATEGORY_SELECT_COLUMNS)
      .maybeSingle();

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível atualizar a categoria.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    if (!data) {
      return {
        ok: false,
        code: 'not_found',
        error: 'Categoria não encontrada ou sem permissão neste estabelecimento.',
        retryable: false,
      };
    }

    return { ok: true, data: mapCategoryRow(data as CategoryRow) };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível atualizar a categoria.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

export async function setCategoryActiveStatus(params: {
  businessId: string;
  categoryId: string;
  role: BusinessRole;
  isActive: boolean;
}): Promise<ServiceResult<CatalogCategoryRecord>> {
  const { businessId, categoryId, role, isActive } = params;

  if (!getBusinessPermissions(role).canManageCatalog) {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Apenas proprietários e gerentes podem alterar o status de categorias.',
      retryable: false,
    };
  }

  if (!isValidUuid(businessId) || !isValidUuid(categoryId)) {
    return { ok: false, code: 'not_found', error: 'Categoria não encontrada.', retryable: false };
  }

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  try {
    const { data, error } = await client
      .from('catalog_categories')
      .update({ is_active: isActive })
      .eq('id', categoryId)
      .eq('business_id', businessId)
      .select(CATEGORY_SELECT_COLUMNS)
      .maybeSingle();

    if (error) {
      const normalized = normalizeAppError(
        error,
        isActive ? 'Não foi possível reativar a categoria.' : 'Não foi possível desativar a categoria.'
      );
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    if (!data) {
      return {
        ok: false,
        code: 'not_found',
        error: 'Categoria não encontrada ou sem permissão neste estabelecimento.',
        retryable: false,
      };
    }

    return { ok: true, data: mapCategoryRow(data as CategoryRow) };
  } catch (error) {
    const normalized = normalizeAppError(
      error,
      isActive ? 'Não foi possível reativar a categoria.' : 'Não foi possível desativar a categoria.'
    );
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}
