import { getSupabaseClient } from '@/src/services/supabase/client';
import { normalizeAppError } from '@/src/lib/errors';
import { isValidUuid } from '@/src/lib/validation';
import type { ServiceResult } from '@/src/services/businesses/businessesService';
import type {
  AuditLogEntry,
  AuditLogListResult,
  OperationalAlertsPayload,
  ReportFilterValues,
  ReportKey,
  ReportPayload,
} from '@/src/types/domain';

const SUPABASE_UNCONFIGURED_RESULT = {
  ok: false as const,
  code: 'supabase_unconfigured',
  error:
    'Banco de dados Supabase não conectado neste ambiente. Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para consultar relatórios e auditoria reais.',
  retryable: false,
};

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function parseReportPayload(raw: unknown): ReportPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!obj.reportKey || !obj.period || !obj.summary) return null;
  return raw as ReportPayload;
}

function parseAlertsPayload(raw: unknown): OperationalAlertsPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.alerts)) return null;
  return raw as OperationalAlertsPayload;
}

export async function fetchBusinessReport(params: {
  businessId: string;
  reportKey: ReportKey;
  startDate: string;
  endDate: string;
  timezone: string;
  filters?: ReportFilterValues;
  limit?: number;
  offset?: number;
}): Promise<ServiceResult<ReportPayload>> {
  const { businessId, reportKey, startDate, endDate, timezone, filters, limit = 50, offset = 0 } = params;

  if (!isValidUuid(businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }

  if (!isIsoDate(startDate) || !isIsoDate(endDate) || startDate > endDate) {
    return {
      ok: false,
      code: 'invalid_period',
      error: 'Informe um intervalo de datas válido (início menor ou igual ao fim).',
      retryable: false,
    };
  }

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  try {
    const { data, error } = await client.rpc('get_business_report_data', {
      p_business_id: businessId,
      p_report_key: reportKey,
      p_start_date: startDate,
      p_end_date: endDate,
      p_timezone: timezone || 'America/Sao_Paulo',
      p_status: filters?.status || null,
      p_category_id: filters?.categoryId && isValidUuid(filters.categoryId) ? filters.categoryId : null,
      p_product_id: filters?.productId && isValidUuid(filters.productId) ? filters.productId : null,
      p_service_id: filters?.serviceId && isValidUuid(filters.serviceId) ? filters.serviceId : null,
      p_customer_id: filters?.customerId && isValidUuid(filters.customerId) ? filters.customerId : null,
      p_professional_id:
        filters?.professionalId && isValidUuid(filters.professionalId) ? filters.professionalId : null,
      p_payment_method: filters?.paymentMethod || null,
      p_limit: Math.min(500, Math.max(1, limit)),
      p_offset: Math.max(0, offset),
    });

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível gerar o relatório selecionado.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    const parsed = parseReportPayload(data);
    if (!parsed) {
      return {
        ok: false,
        code: 'empty_response',
        error: 'Resposta inesperada do servidor ao consolidar o relatório.',
        retryable: false,
      };
    }

    return { ok: true, data: parsed };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível gerar o relatório selecionado.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

export async function fetchOperationalAlerts(params: {
  businessId: string;
  timezone: string;
}): Promise<ServiceResult<OperationalAlertsPayload>> {
  if (!isValidUuid(params.businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  try {
    const { data, error } = await client.rpc('get_business_operational_alerts', {
      p_business_id: params.businessId,
      p_timezone: params.timezone || 'America/Sao_Paulo',
    });

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível carregar os alertas operacionais.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    const parsed = parseAlertsPayload(data);
    if (!parsed) {
      return {
        ok: false,
        code: 'empty_response',
        error: 'Resposta inesperada ao consultar alertas operacionais.',
        retryable: false,
      };
    }

    return { ok: true, data: parsed };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível carregar os alertas operacionais.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

export async function fetchBusinessAuditLogs(params: {
  businessId: string;
  action?: string;
  entityType?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}): Promise<ServiceResult<AuditLogListResult>> {
  if (!isValidUuid(params.businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));

  try {
    const { data, error } = await client.rpc('get_business_audit_logs', {
      p_business_id: params.businessId,
      p_action: params.action || null,
      p_entity_type: params.entityType || null,
      p_start_date: params.startDate && isIsoDate(params.startDate) ? params.startDate : null,
      p_end_date: params.endDate && isIsoDate(params.endDate) ? params.endDate : null,
      p_page: page,
      p_page_size: pageSize,
    });

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível carregar o histórico de atividades.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    const rows = Array.isArray(data) ? data : [];
    const totalCount = rows.length > 0 ? Number(rows[0].total_count ?? rows.length) : 0;
    const items: AuditLogEntry[] = rows.map((row) => ({
      id: row.id,
      businessId: row.business_id,
      actorId: row.actor_id,
      actorName: row.actor_name || 'Sistema',
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      metadata:
        row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
          ? (row.metadata as Record<string, unknown>)
          : {},
      createdAt: row.created_at,
    }));

    return { ok: true, data: { items, totalCount, page, pageSize } };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível carregar o histórico de atividades.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}

export async function logReportExport(params: {
  businessId: string;
  reportKey: ReportKey;
  format: 'csv' | 'pdf';
  startDate: string;
  endDate: string;
  rowCount: number;
}): Promise<ServiceResult<void>> {
  if (!isValidUuid(params.businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }

  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED_RESULT;

  try {
    const { error } = await client.rpc('log_report_export_audit', {
      p_business_id: params.businessId,
      p_report_key: params.reportKey,
      p_format: params.format,
      p_start_date: params.startDate,
      p_end_date: params.endDate,
      p_row_count: Math.max(0, Math.floor(params.rowCount)),
    });

    if (error) {
      const normalized = normalizeAppError(error, 'Não foi possível registrar a auditoria da exportação.');
      return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
    }

    return { ok: true, data: undefined };
  } catch (error) {
    const normalized = normalizeAppError(error, 'Não foi possível registrar a auditoria da exportação.');
    return { ok: false, code: normalized.code, error: normalized.message, retryable: normalized.retryable };
  }
}
