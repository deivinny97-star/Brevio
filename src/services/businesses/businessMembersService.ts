import { getSupabaseClient } from '@/src/services/supabase/client';
import { normalizeAppError } from '@/src/lib/errors';
import type { BusinessMemberRecord, BusinessRole } from '@/src/types/domain';
import type { ServiceResult } from './businessesService';

const SUPABASE_UNCONFIGURED_RESULT = {
  ok: false as const,
  code: 'supabase_unconfigured',
  error:
    'Banco de dados Supabase ainda não conectado neste ambiente. Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para gerenciar membros reais.',
  retryable: false,
};

interface RpcMemberRow {
  membership_id: string;
  business_id: string;
  user_id: string;
  role: BusinessRole;
  is_active: boolean;
  full_name: string;
  email: string | null;
  created_at: string;
  updated_at: string;
}

function mapMemberRow(row: RpcMemberRow): BusinessMemberRecord {
  return {
    membershipId: row.membership_id,
    businessId: row.business_id,
    userId: row.user_id,
    role: row.role,
    isActive: row.is_active,
    fullName: row.full_name,
    email: row.email,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Lista membros autorizados de um estabelecimento usando a RPC controlada
 * get_business_members, que valida pertinência e oculta e-mails de terceiros para staff.
 */
export async function listBusinessMembers(
  businessId: string
): Promise<ServiceResult<BusinessMemberRecord[]>> {
  const client = getSupabaseClient();
  if (!client) {
    return SUPABASE_UNCONFIGURED_RESULT;
  }

  try {
    const { data, error } = await client.rpc('get_business_members', {
      target_business_id: businessId,
    });

    if (error) {
      const normalized = normalizeAppError(
        error,
        'Não foi possível carregar os membros deste estabelecimento.'
      );
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    const rows = (data ?? []) as RpcMemberRow[];
    return { ok: true, data: rows.map(mapMemberRow) };
  } catch (error) {
    const normalized = normalizeAppError(
      error,
      'Não foi possível carregar os membros deste estabelecimento.'
    );
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

/**
 * Altera o papel de um membro (owner, manager ou staff).
 * Imposto no banco pela policy business_members_update_owner e pela trigger
 * protect_last_business_owner (lock pessimista FOR UPDATE).
 */
export async function updateMemberRole(params: {
  businessId: string;
  membershipId: string;
  nextRole: BusinessRole;
  actorRole: BusinessRole;
}): Promise<ServiceResult<void>> {
  if (params.actorRole !== 'owner') {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Apenas o proprietário pode alterar papéis de membros.',
      retryable: false,
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return SUPABASE_UNCONFIGURED_RESULT;
  }

  try {
    const { error } = await client
      .from('business_members')
      .update({ role: params.nextRole })
      .eq('id', params.membershipId)
      .eq('business_id', params.businessId);

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível atualizar o papel do membro.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    return { ok: true };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível atualizar o papel do membro.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

/**
 * Ativa ou desativa o acesso de um membro ao estabelecimento.
 * Protegido no banco pela regra de manutenção de pelo menos um proprietário ativo.
 */
export async function setMemberActiveStatus(params: {
  businessId: string;
  membershipId: string;
  isActive: boolean;
  actorRole: BusinessRole;
}): Promise<ServiceResult<void>> {
  if (params.actorRole !== 'owner') {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Apenas o proprietário pode ativar ou desativar membros.',
      retryable: false,
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return SUPABASE_UNCONFIGURED_RESULT;
  }

  try {
    const { error } = await client
      .from('business_members')
      .update({ is_active: params.isActive })
      .eq('id', params.membershipId)
      .eq('business_id', params.businessId);

    if (error) {
      const normalized = normalizeAppError(
        error,
        params.isActive
          ? 'Não foi possível reativar o membro.'
          : 'Não foi possível desativar o membro.'
      );
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    return { ok: true };
  } catch (error) {
    const normalized = normalizeAppError(
      error,
      params.isActive
        ? 'Não foi possível reativar o membro.'
        : 'Não foi possível desativar o membro.'
    );
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

/**
 * Remove o vínculo de um membro com o estabelecimento.
 * Protegido no banco pela policy business_members_delete_owner e pela trigger
 * protect_last_business_owner.
 */
export async function removeBusinessMember(params: {
  businessId: string;
  membershipId: string;
  actorRole: BusinessRole;
}): Promise<ServiceResult<void>> {
  if (params.actorRole !== 'owner') {
    return {
      ok: false,
      code: 'permission_denied',
      error: 'Apenas o proprietário pode remover membros do estabelecimento.',
      retryable: false,
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return SUPABASE_UNCONFIGURED_RESULT;
  }

  try {
    const { error } = await client
      .from('business_members')
      .delete()
      .eq('id', params.membershipId)
      .eq('business_id', params.businessId);

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível remover o membro.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    return { ok: true };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível remover o membro.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}
