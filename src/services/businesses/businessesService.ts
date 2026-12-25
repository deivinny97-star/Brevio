import { getSupabaseClient } from '@/src/services/supabase/client';
import { normalizeAppError } from '@/src/lib/errors';
import { validateBusinessForm } from '@/src/lib/validation';
import { isValidSegmentSlug } from '@/src/segments/registry';
import type {
  BusinessRecord,
  BusinessRole,
  CreateBusinessInput,
  SegmentModuleKey,
  SegmentSlug,
  UpdateBusinessInput,
} from '@/src/types/domain';

export interface ServiceResult<T> {
  ok: boolean;
  data?: T;
  code?: string;
  error?: string;
  retryable?: boolean;
}

const SUPABASE_UNCONFIGURED_RESULT = {
  ok: false as const,
  code: 'supabase_unconfigured',
  error:
    'Banco de dados Supabase ainda não conectado neste ambiente. Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para salvar e gerenciar estabelecimentos reais.',
  retryable: false,
};

interface RpcBusinessRow {
  id: string;
  owner_id: string;
  segment_id: string;
  segment_slug: string;
  segment_name: string;
  module_key: string;
  name: string;
  description: string | null;
  legal_name: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  timezone: string;
  is_active: boolean;
  membership_id: string;
  role: BusinessRole;
  created_at: string;
  updated_at: string;
}

interface JoinedSegmentRow {
  id: string;
  slug: string;
  name: string;
  module_key: string;
}

interface JoinedBusinessRow {
  id: string;
  owner_id: string;
  segment_id: string;
  name: string;
  description: string | null;
  legal_name: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  timezone: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  segments: JoinedSegmentRow | JoinedSegmentRow[] | null;
}

interface MembershipJoinRow {
  id: string;
  role: BusinessRole;
  is_active: boolean;
  businesses: JoinedBusinessRow | JoinedBusinessRow[] | null;
}

function unwrapSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function mapRpcRowToBusinessRecord(row: RpcBusinessRow): BusinessRecord | null {
  if (!isValidSegmentSlug(row.segment_slug)) {
    return null;
  }
  return {
    id: row.id,
    ownerId: row.owner_id,
    segmentId: row.segment_id,
    segmentSlug: row.segment_slug,
    segmentName: row.segment_name,
    moduleKey: row.module_key as SegmentModuleKey,
    name: row.name,
    description: row.description,
    legalName: row.legal_name,
    phone: row.phone,
    email: row.email,
    address: row.address,
    city: row.city,
    state: row.state,
    postalCode: row.postal_code,
    timezone: row.timezone,
    isActive: row.is_active,
    membershipId: row.membership_id,
    role: row.role,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapJoinedRowToBusinessRecord(row: MembershipJoinRow): BusinessRecord | null {
  const business = unwrapSingle(row.businesses);
  if (!business) return null;
  const segment = unwrapSingle(business.segments);
  if (!segment || !isValidSegmentSlug(segment.slug)) return null;

  return {
    id: business.id,
    ownerId: business.owner_id,
    segmentId: business.segment_id,
    segmentSlug: segment.slug as SegmentSlug,
    segmentName: segment.name,
    moduleKey: segment.module_key as SegmentModuleKey,
    name: business.name,
    description: business.description,
    legalName: business.legal_name,
    phone: business.phone,
    email: business.email,
    address: business.address,
    city: business.city,
    state: business.state,
    postalCode: business.postal_code,
    timezone: business.timezone,
    isActive: business.is_active,
    membershipId: row.id,
    role: row.role,
    createdAt: business.created_at,
    updatedAt: business.updated_at,
  };
}

const BUSINESS_SELECT_COLUMNS =
  'id, owner_id, segment_id, name, description, legal_name, phone, email, address, city, state, postal_code, timezone, is_active, created_at, updated_at, segments!inner(id, slug, name, module_key)';

/**
 * Lista exclusivamente os estabelecimentos aos quais o usuário possui vínculo ativo.
 * Seleciona apenas colunas operacionais (nunca document_number ou internal_group).
 */
export async function listUserBusinesses(userId: string): Promise<ServiceResult<BusinessRecord[]>> {
  const client = getSupabaseClient();
  if (!client) {
    return SUPABASE_UNCONFIGURED_RESULT;
  }

  try {
    const { data, error } = await client
      .from('business_members')
      .select(`id, role, is_active, businesses!inner(${BUSINESS_SELECT_COLUMNS})`)
      .eq('user_id', userId)
      .eq('is_active', true);

    if (error) {
      const normalized = normalizeAppError(
        error,
        'Não foi possível carregar seus estabelecimentos agora.'
      );
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    const rows = (data ?? []) as unknown as MembershipJoinRow[];
    const mapped = rows
      .filter((row) => row.is_active)
      .map(mapJoinedRowToBusinessRecord)
      .filter((item): item is BusinessRecord => item !== null)
      .sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return a.name.localeCompare(b.name, 'pt-BR');
      });

    return { ok: true, data: mapped };
  } catch (error) {
    const normalized = normalizeAppError(
      error,
      'Não foi possível carregar seus estabelecimentos agora.'
    );
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

/**
 * Cria um estabelecimento e o vínculo inicial de proprietário atomicamente via RPC
 * transacional no PostgreSQL (create_business_with_owner).
 */
export async function createBusiness(input: CreateBusinessInput): Promise<ServiceResult<BusinessRecord>> {
  const validation = validateBusinessForm(input, { requireSegment: true });
  if (!validation.valid || !validation.normalized.segmentSlug) {
    return {
      ok: false,
      code: 'validation_error',
      error: validation.error ?? 'Verifique os dados informados.',
      retryable: false,
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return SUPABASE_UNCONFIGURED_RESULT;
  }

  try {
    const { data, error } = await client.rpc('create_business_with_owner', {
      p_name: validation.normalized.name,
      p_segment_slug: validation.normalized.segmentSlug,
      p_description: validation.normalized.description,
      p_phone: validation.normalized.phone,
      p_email: validation.normalized.email,
      p_address: validation.normalized.address,
      p_city: validation.normalized.city,
      p_state: validation.normalized.state,
      p_postal_code: validation.normalized.postalCode,
      p_timezone: validation.normalized.timezone,
    });

    if (error) {
      const normalized = normalizeAppError(
        error,
        'Não foi possível cadastrar o estabelecimento agora.'
      );
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    const row = Array.isArray(data) ? (data[0] as RpcBusinessRow | undefined) : undefined;
    if (!row) {
      return {
        ok: false,
        code: 'empty_response',
        error: 'O servidor não confirmou a criação do estabelecimento e do vínculo de proprietário.',
        retryable: false,
      };
    }

    const mapped = mapRpcRowToBusinessRecord(row);
    if (!mapped) {
      return {
        ok: false,
        code: 'invalid_segment_response',
        error: 'Resposta inesperada ao validar o segmento do estabelecimento.',
        retryable: false,
      };
    }

    return { ok: true, data: mapped };
  } catch (error) {
    const normalized = normalizeAppError(
      error,
      'Não foi possível cadastrar o estabelecimento agora.'
    );
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

/**
 * Atualiza dados permitidos do estabelecimento.
 * Restrições de papel são espelhadas aqui para UX e impostas de forma definitiva
 * pelas políticas RLS e pela trigger protect_business_sensitive_fields no banco.
 */
export async function updateBusiness(params: {
  businessId: string;
  membershipId: string;
  role: BusinessRole;
  currentSegmentSlug: SegmentSlug;
  input: UpdateBusinessInput;
}): Promise<ServiceResult<BusinessRecord>> {
  const { businessId, membershipId, role, currentSegmentSlug, input } = params;

  if (role === 'staff') {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Funcionários não têm permissão para editar os dados do estabelecimento.',
      retryable: false,
    };
  }

  const validation = validateBusinessForm(input, { requireSegment: false });
  if (!validation.valid) {
    return {
      ok: false,
      code: 'validation_error',
      error: validation.error ?? 'Verifique os dados informados.',
      retryable: false,
    };
  }

  if (
    role !== 'owner' &&
    validation.normalized.segmentSlug &&
    validation.normalized.segmentSlug !== currentSegmentSlug
  ) {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Apenas o proprietário pode alterar o segmento do estabelecimento.',
      retryable: false,
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return SUPABASE_UNCONFIGURED_RESULT;
  }

  try {
    const updatePayload: {
      name: string;
      description: string | null;
      phone: string | null;
      email: string | null;
      address: string | null;
      city: string | null;
      state: string | null;
      postal_code: string | null;
      timezone: string;
      segment_id?: string;
    } = {
      name: validation.normalized.name,
      description: validation.normalized.description,
      phone: validation.normalized.phone,
      email: validation.normalized.email,
      address: validation.normalized.address,
      city: validation.normalized.city,
      state: validation.normalized.state,
      postal_code: validation.normalized.postalCode,
      timezone: validation.normalized.timezone,
    };

    if (
      role === 'owner' &&
      validation.normalized.segmentSlug &&
      validation.normalized.segmentSlug !== currentSegmentSlug
    ) {
      const { data: segmentRow, error: segError } = await client
        .from('segments')
        .select('id')
        .eq('slug', validation.normalized.segmentSlug)
        .eq('is_active', true)
        .single();

      if (segError || !segmentRow) {
        const normalized = normalizeAppError(segError, 'Segmento selecionado inválido ou inativo.');
        return { ok: false, code: normalized.code, error: normalized.message, retryable: false };
      }

      updatePayload.segment_id = segmentRow.id;
    }

    const { data, error } = await client
      .from('businesses')
      .update(updatePayload)
      .eq('id', businessId)
      .select(BUSINESS_SELECT_COLUMNS)
      .single();

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível atualizar o estabelecimento.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    const mapped = mapJoinedRowToBusinessRecord({
      id: membershipId,
      role,
      is_active: true,
      businesses: data as unknown as JoinedBusinessRow,
    });

    if (!mapped) {
      return {
        ok: false,
        code: 'invalid_response',
        error: 'Não foi possível ler os dados atualizados do estabelecimento.',
        retryable: false,
      };
    }

    return { ok: true, data: mapped };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível atualizar o estabelecimento.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

/**
 * Arquiva (is_active = false) ou reativa (is_active = true) um estabelecimento.
 * Operação restrita ao papel 'owner' no banco de dados.
 */
export async function setBusinessActiveStatus(params: {
  businessId: string;
  membershipId: string;
  role: BusinessRole;
  isActive: boolean;
}): Promise<ServiceResult<BusinessRecord>> {
  const { businessId, membershipId, role, isActive } = params;

  if (role !== 'owner') {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Apenas o proprietário pode arquivar ou reativar o estabelecimento.',
      retryable: false,
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return SUPABASE_UNCONFIGURED_RESULT;
  }

  try {
    const { data, error } = await client
      .from('businesses')
      .update({ is_active: isActive })
      .eq('id', businessId)
      .select(BUSINESS_SELECT_COLUMNS)
      .single();

    if (error) {
      const normalized = normalizeAppError(
        error,
        isActive
          ? 'Não foi possível reativar o estabelecimento.'
          : 'Não foi possível arquivar o estabelecimento.'
      );
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    const mapped = mapJoinedRowToBusinessRecord({
      id: membershipId,
      role,
      is_active: true,
      businesses: data as unknown as JoinedBusinessRow,
    });

    if (!mapped) {
      return {
        ok: false,
        code: 'invalid_response',
        error: 'Não foi possível confirmar o novo status do estabelecimento.',
        retryable: false,
      };
    }

    return { ok: true, data: mapped };
  } catch (error) {
    const normalized = normalizeAppError(
      error,
      isActive
        ? 'Não foi possível reativar o estabelecimento.'
        : 'Não foi possível arquivar o estabelecimento.'
    );
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}
