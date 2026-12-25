import { getSupabaseClient } from '@/src/services/supabase/client';
import { normalizeAppError } from '@/src/lib/errors';

export interface PersonalDataExportPayload {
  schemaVersion: '1.0';
  exportedAt: string;
  notice: string;
  account: {
    userId: string;
    email: string | null;
    profile: {
      fullName: string | null;
      phone: string | null;
      createdAt: string | null;
      updatedAt: string | null;
    } | null;
  };
  memberships: Array<{
    businessId: string;
    businessName: string | null;
    role: string;
    isActive: boolean;
    createdAt: string;
  }>;
}

export interface DataExportResult {
  ok: boolean;
  data?: PersonalDataExportPayload;
  error?: string;
}

/**
 * Coleta exclusivamente os dados do próprio usuário autenticado e de seus
 * vínculos autorizados via RLS. Nunca inclui tokens, senhas, segredos ou
 * dados pessoais de terceiros.
 */
export async function buildPersonalDataExport(user: {
  id: string;
  email?: string | null;
}): Promise<DataExportResult> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      error: 'Exportação indisponível sem conexão ativa com o Supabase.',
    };
  }

  try {
    const [profileRes, membershipsRes] = await Promise.all([
      client
        .from('profiles')
        .select('full_name, phone, created_at, updated_at')
        .eq('id', user.id)
        .maybeSingle(),
      client
        .from('business_members')
        .select('business_id, role, is_active, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true }),
    ]);

    if (profileRes.error) {
      return {
        ok: false,
        error: normalizeAppError(
          profileRes.error,
          'Não foi possível consultar os dados do seu perfil para exportação.'
        ).message,
      };
    }

    if (membershipsRes.error) {
      return {
        ok: false,
        error: normalizeAppError(
          membershipsRes.error,
          'Não foi possível consultar seus vínculos de estabelecimento para exportação.'
        ).message,
      };
    }

    const membershipRows = membershipsRes.data ?? [];
    const businessIds = Array.from(new Set(membershipRows.map((row) => row.business_id)));
    const businessNames = new Map<string, string>();

    if (businessIds.length > 0) {
      const businessesRes = await client
        .from('businesses')
        .select('id, name')
        .in('id', businessIds);

      if (businessesRes.error) {
        return {
          ok: false,
          error: normalizeAppError(
            businessesRes.error,
            'Não foi possível consultar os nomes dos estabelecimentos vinculados.'
          ).message,
        };
      }

      for (const biz of businessesRes.data ?? []) {
        businessNames.set(biz.id, biz.name);
      }
    }

    const memberships = membershipRows.map((row) => ({
      businessId: row.business_id,
      businessName: businessNames.get(row.business_id) ?? null,
      role: row.role,
      isActive: row.is_active,
      createdAt: row.created_at,
    }));

    return {
      ok: true,
      data: {
        schemaVersion: '1.0',
        exportedAt: new Date().toISOString(),
        notice:
          'Exportação parcial referente ao titular autenticado (perfil e vínculos). Dados operacionais completos de estabelecimentos podem ser exportados via Relatórios conforme permissões. Exclusão definitiva e portabilidade integral aguardam política formal de retenção.',
        account: {
          userId: user.id,
          email: user.email ?? null,
          profile: profileRes.data
            ? {
                fullName: profileRes.data.full_name ?? null,
                phone: profileRes.data.phone ?? null,
                createdAt: profileRes.data.created_at ?? null,
                updatedAt: profileRes.data.updated_at ?? null,
              }
            : null,
        },
        memberships,
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: normalizeAppError(error, 'Falha ao gerar arquivo de exportação de dados.').message,
    };
  }
}

export function triggerJsonDownload(payload: PersonalDataExportPayload, filename?: string): void {
  const safeName =
    filename ?? `brevio-meus-dados-${new Date().toISOString().slice(0, 10)}.json`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeName;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
