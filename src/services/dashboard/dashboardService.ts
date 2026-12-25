import { getSupabaseClient } from '@/src/services/supabase/client';
import { normalizeAppError } from '@/src/lib/errors';
import { isValidUuid } from '@/src/lib/validation';
import type { ServiceResult } from '@/src/services/businesses/businessesService';
import type { DashboardSummary } from '@/src/types/domain';

const SUPABASE_UNCONFIGURED_RESULT = {
  ok: false as const,
  code: 'supabase_unconfigured',
  error:
    'Banco de dados Supabase não conectado neste ambiente. Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para carregar indicadores reais.',
  retryable: false,
};

function parseDashboardSummary(raw: unknown): DashboardSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!obj.counts || !obj.financial || !obj.period) return null;
  return raw as DashboardSummary;
}

export async function fetchBusinessDashboardSummary(params: {
  businessId: string;
  startDate: string;
  endDate: string;
  timezone: string;
}): Promise<ServiceResult<DashboardSummary>> {
  const { businessId, startDate, endDate, timezone } = params;

  if (!isValidUuid(businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return { ok: false, code: 'invalid_period', error: 'Selecione um período de datas válido.', retryable: false };
  }

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  try {
    const { data, error } = await client.rpc('get_business_dashboard_summary', {
      p_business_id: businessId,
      p_start_date: startDate,
      p_end_date: endDate,
      p_timezone: timezone || 'America/Sao_Paulo',
    });

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível carregar os indicadores do painel.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    const parsed = parseDashboardSummary(data);
    if (!parsed) {
      return {
        ok: false,
        code: 'empty_response',
        error: 'Resposta inesperada do servidor ao calcular os indicadores.',
        retryable: false,
      };
    }

    return { ok: true, data: parsed };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível carregar os indicadores do painel.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}
