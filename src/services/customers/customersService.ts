import { getSupabaseClient } from '@/src/services/supabase/client';
import { normalizeAppError } from '@/src/lib/errors';
import { getBusinessPermissions } from '@/src/lib/permissions';
import { isValidUuid, validateCustomerForm } from '@/src/lib/validation';
import type { ServiceResult } from '@/src/services/businesses/businessesService';
import type {
  BusinessRole,
  CustomerFormInput,
  CustomerListResult,
  CustomerRecord,
  CustomerStatusFilter,
} from '@/src/types/domain';

const SUPABASE_UNCONFIGURED_RESULT = {
  ok: false as const,
  code: 'supabase_unconfigured',
  error:
    'Banco de dados Supabase ainda não conectado neste ambiente. Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para gerenciar clientes reais.',
  retryable: false,
};

interface CustomerRow {
  id: string;
  business_id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  is_active: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

interface SearchCustomerRow extends CustomerRow {
  total_count: number | string;
}

const CUSTOMER_SELECT_COLUMNS =
  'id, business_id, full_name, phone, email, notes, is_active, archived_at, created_at, updated_at';

function mapCustomerRow(row: CustomerRow): CustomerRecord {
  return {
    id: row.id,
    businessId: row.business_id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    notes: row.notes,
    isActive: row.is_active,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Pesquisa, filtra e pagina clientes diretamente no PostgreSQL via RPC
 * SECURITY INVOKER (search_business_customers), respeitando RLS integralmente
 * e evitando concatenação de filtros PostgREST.
 */
export async function listBusinessCustomers(params: {
  businessId: string;
  search?: string;
  status?: CustomerStatusFilter;
  page?: number;
  pageSize?: number;
}): Promise<ServiceResult<CustomerListResult>> {
  const { businessId, search = '', status = 'active', page = 1, pageSize = 20 } = params;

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
  if (!client) {
    return SUPABASE_UNCONFIGURED_RESULT;
  }

  try {
    const { data, error } = await client.rpc('search_business_customers', {
      p_business_id: businessId,
      p_search: search.trim() || null,
      p_status: status,
      p_page: safePage,
      p_page_size: safePageSize,
    });

    if (error) {
      const normalized = normalizeAppError(
        error,
        'Não foi possível carregar os clientes deste estabelecimento.'
      );
      return {
        ok: false,
        code: normalized.code,
        error: normalized.message,
        retryable: normalized.retryable,
      };
    }

    const rows = (data ?? []) as SearchCustomerRow[];
    const totalCount = rows.length > 0 ? Number(rows[0].total_count ?? rows.length) : 0;

    return {
      ok: true,
      data: {
        items: rows.map(mapCustomerRow),
        totalCount: Number.isFinite(totalCount) ? totalCount : rows.length,
        page: safePage,
        pageSize: safePageSize,
      },
    };
  } catch (error) {
    const normalized = normalizeAppError(
      error,
      'Não foi possível carregar os clientes deste estabelecimento.'
    );
    return {
      ok: false,
      code: normalized.code,
      error: normalized.message,
      retryable: normalized.retryable,
    };
  }
}

/**
 * Consulta um cliente individual estritamente dentro do estabelecimento ativo.
 * Protege contra acesso direto via URL a registros de outros estabelecimentos.
 */
export async function getBusinessCustomerById(params: {
  businessId: string;
  customerId: string;
}): Promise<ServiceResult<CustomerRecord>> {
  const { businessId, customerId } = params;

  if (!isValidUuid(businessId) || !isValidUuid(customerId)) {
    return {
      ok: false,
      code: 'not_found',
      error: 'Cliente não encontrado ou sem permissão de acesso.',
      retryable: false,
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return SUPABASE_UNCONFIGURED_RESULT;
  }

  try {
    const { data, error } = await client
      .from('customers')
      .select(CUSTOMER_SELECT_COLUMNS)
      .eq('id', customerId)
      .eq('business_id', businessId)
      .maybeSingle();

    if (error) {
      const normalized = normalizeAppError(
        error,
        'Não foi possível carregar os detalhes deste cliente.'
      );
      return {
        ok: false,
        code: normalized.code,
        error: normalized.message,
        retryable: normalized.retryable,
      };
    }

    if (!data) {
      return {
        ok: false,
        code: 'not_found',
        error: 'Cliente não encontrado ou sem permissão de acesso neste estabelecimento.',
        retryable: false,
      };
    }

    return { ok: true, data: mapCustomerRow(data as CustomerRow) };
  } catch (error) {
    const normalized = normalizeAppError(
      error,
      'Não foi possível carregar os detalhes deste cliente.'
    );
    return {
      ok: false,
      code: normalized.code,
      error: normalized.message,
      retryable: normalized.retryable,
    };
  }
}

/**
 * Cadastra um novo cliente vinculado ao estabelecimento ativo.
 * O vínculo é validado no servidor pelas policies RLS (customers_insert_member).
 */
export async function createCustomer(params: {
  businessId: string;
  role: BusinessRole;
  input: CustomerFormInput;
}): Promise<ServiceResult<CustomerRecord>> {
  const { businessId, role, input } = params;

  if (!getBusinessPermissions(role).canCreateCustomers) {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Você não tem permissão para cadastrar clientes neste estabelecimento.',
      retryable: false,
    };
  }

  if (!isValidUuid(businessId)) {
    return {
      ok: false,
      code: 'invalid_business',
      error: 'Selecione um estabelecimento válido antes de cadastrar clientes.',
      retryable: false,
    };
  }

  const validation = validateCustomerForm(input);
  if (!validation.valid) {
    return {
      ok: false,
      code: 'validation_error',
      error: validation.error ?? 'Verifique os dados do cliente.',
      retryable: false,
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return SUPABASE_UNCONFIGURED_RESULT;
  }

  try {
    const { data, error } = await client
      .from('customers')
      .insert({
        business_id: businessId,
        full_name: validation.normalized.fullName,
        phone: validation.normalized.phone,
        email: validation.normalized.email,
        notes: validation.normalized.notes,
        is_active: true,
      })
      .select(CUSTOMER_SELECT_COLUMNS)
      .single();

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível cadastrar o cliente.');
      return {
        ok: false,
        code: normalized.code,
        error: normalized.message,
        retryable: normalized.retryable,
      };
    }

    if (!data) {
      return {
        ok: false,
        code: 'empty_response',
        error: 'O servidor não confirmou o cadastro do cliente.',
        retryable: false,
      };
    }

    return { ok: true, data: mapCustomerRow(data as CustomerRow) };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível cadastrar o cliente.');
    return {
      ok: false,
      code: normalized.code,
      error: normalized.message,
      retryable: normalized.retryable,
    };
  }
}

/**
 * Atualiza um cliente existente dentro do estabelecimento ativo.
 * Nunca envia id ou business_id no payload de atualização.
 * Autorização imposta pela policy RLS customers_update_admin (owner/manager).
 */
export async function updateCustomer(params: {
  businessId: string;
  customerId: string;
  role: BusinessRole;
  input: CustomerFormInput;
}): Promise<ServiceResult<CustomerRecord>> {
  const { businessId, customerId, role, input } = params;

  if (!getBusinessPermissions(role).canEditCustomers) {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Apenas proprietários e gerentes podem editar dados de clientes.',
      retryable: false,
    };
  }

  if (!isValidUuid(businessId) || !isValidUuid(customerId)) {
    return {
      ok: false,
      code: 'not_found',
      error: 'Cliente não encontrado ou sem permissão de acesso.',
      retryable: false,
    };
  }

  const validation = validateCustomerForm(input);
  if (!validation.valid) {
    return {
      ok: false,
      code: 'validation_error',
      error: validation.error ?? 'Verifique os dados do cliente.',
      retryable: false,
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return SUPABASE_UNCONFIGURED_RESULT;
  }

  try {
    const { data, error } = await client
      .from('customers')
      .update({
        full_name: validation.normalized.fullName,
        phone: validation.normalized.phone,
        email: validation.normalized.email,
        notes: validation.normalized.notes,
      })
      .eq('id', customerId)
      .eq('business_id', businessId)
      .select(CUSTOMER_SELECT_COLUMNS)
      .maybeSingle();

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível atualizar o cliente.');
      return {
        ok: false,
        code: normalized.code,
        error: normalized.message,
        retryable: normalized.retryable,
      };
    }

    if (!data) {
      return {
        ok: false,
        code: 'not_found',
        error: 'Cliente não encontrado ou sem permissão de edição neste estabelecimento.',
        retryable: false,
      };
    }

    return { ok: true, data: mapCustomerRow(data as CustomerRow) };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível atualizar o cliente.');
    return {
      ok: false,
      code: normalized.code,
      error: normalized.message,
      retryable: normalized.retryable,
    };
  }
}

/**
 * Arquiva (is_active = false) ou reativa (is_active = true) um cliente,
 * preservando integridade para futuras relações operacionais e financeiras.
 */
export async function setCustomerActiveStatus(params: {
  businessId: string;
  customerId: string;
  role: BusinessRole;
  isActive: boolean;
}): Promise<ServiceResult<CustomerRecord>> {
  const { businessId, customerId, role, isActive } = params;

  if (!getBusinessPermissions(role).canArchiveCustomers) {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Apenas proprietários e gerentes podem arquivar ou reativar clientes.',
      retryable: false,
    };
  }

  if (!isValidUuid(businessId) || !isValidUuid(customerId)) {
    return {
      ok: false,
      code: 'not_found',
      error: 'Cliente não encontrado ou sem permissão de acesso.',
      retryable: false,
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return SUPABASE_UNCONFIGURED_RESULT;
  }

  try {
    const { data, error } = await client
      .from('customers')
      .update({ is_active: isActive })
      .eq('id', customerId)
      .eq('business_id', businessId)
      .select(CUSTOMER_SELECT_COLUMNS)
      .maybeSingle();

    if (error) {
      const normalized = normalizeAppError(
        error,
        isActive
          ? 'Não foi possível reativar o cliente.'
          : 'Não foi possível arquivar o cliente.'
      );
      return {
        ok: false,
        code: normalized.code,
        error: normalized.message,
        retryable: normalized.retryable,
      };
    }

    if (!data) {
      return {
        ok: false,
        code: 'not_found',
        error: 'Cliente não encontrado ou sem permissão neste estabelecimento.',
        retryable: false,
      };
    }

    return { ok: true, data: mapCustomerRow(data as CustomerRow) };
  } catch (error) {
    const normalized = normalizeAppError(
      error,
      isActive
        ? 'Não foi possível reativar o cliente.'
        : 'Não foi possível arquivar o cliente.'
    );
    return {
      ok: false,
      code: normalized.code,
      error: normalized.message,
      retryable: normalized.retryable,
    };
  }
}
