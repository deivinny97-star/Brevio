import { formatCentsToBrl, formatQuantityBr } from '@/src/lib/catalogValidation';
import { formatDateTimeBr } from '@/src/lib/operationsValidation';
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ENTITY_LABELS,
  PAYMENT_METHOD_LABELS,
  STATUS_LABELS,
  SUMMARY_METRIC_LABELS,
  type ReportDefinition,
} from '@/src/lib/reportCatalog';
import type { ReportPayload, ReportRow } from '@/src/types/domain';

const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

/**
 * Neutraliza vetores de CSV/Formula Injection (CWE-1236) e escapa aspas/quebras.
 */
export function sanitizeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const raw = String(value).replace(/\r\n|\r|\n/g, ' ').trim();
  const safe = FORMULA_PREFIX_REGEX.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildReportFilename(reportKey: string, startDate: string, endDate: string): string {
  const safeKey = reportKey.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'relatorio';
  const safeStart = /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : 'inicio';
  const safeEnd = /^\d{4}-\d{2}-\d{2}$/.test(endDate) ? endDate : 'fim';
  return `brevio-${safeKey}-${safeStart}-a-${safeEnd}.csv`;
}

function formatRowName(report: ReportPayload, row: ReportRow): string {
  if (report.reportKey === 'activities') {
    return AUDIT_ACTION_LABELS[row.name] ?? row.name;
  }
  return row.name;
}

function formatRowDetail(report: ReportPayload, row: ReportRow): string {
  if (!row.detail) return '';
  if (report.reportKey === 'activities') {
    return AUDIT_ENTITY_LABELS[row.detail] ?? row.detail;
  }
  return row.detail;
}

function formatSummaryMetricValue(
  value: number,
  format: 'currency' | 'number' | 'decimal' | 'hours' | 'minutes'
): string {
  switch (format) {
    case 'currency':
      return formatCentsToBrl(value);
    case 'decimal':
      return formatQuantityBr(value);
    case 'hours':
      return `${String(value).replace('.', ',')} h`;
    case 'minutes':
      return `${String(value).replace('.', ',')} min`;
    default:
      return String(Math.round(value));
  }
}

export function buildReportCsv(report: ReportPayload, definition: ReportDefinition): string {
  const lines: string[] = [];

  const summaryEntries = report.summary
    ? Object.entries(report.summary).filter(([key, value]) => {
        if (!Object.prototype.hasOwnProperty.call(SUMMARY_METRIC_LABELS, key)) return false;
        return typeof value === 'number' && Number.isFinite(value);
      })
    : [];

  if (summaryEntries.length > 0) {
    lines.push([sanitizeCsvCell('Indicador'), sanitizeCsvCell('Valor')].join(';'));
    for (const [key, value] of summaryEntries) {
      const meta = SUMMARY_METRIC_LABELS[key];
      lines.push(
        [
          sanitizeCsvCell(meta.label),
          sanitizeCsvCell(formatSummaryMetricValue(value as number, meta.format)),
        ].join(';')
      );
    }
  }

  if (report.rows.length > 0 || summaryEntries.length === 0) {
    if (lines.length > 0) {
      lines.push('');
    }

    const cols = definition.columns;
    const headers: string[] = ['Nome'];
    if (cols.detail) headers.push(cols.detail);
    if (cols.category) headers.push('Categoria');
    if (cols.status) headers.push('Status');
    if (cols.paymentMethod) headers.push('Pagamento');
    if (cols.actorName) headers.push('Responsável');
    if (cols.operationsCount) headers.push('Operações');
    if (cols.quantity) headers.push(cols.quantity);
    if (cols.minQuantity) headers.push(cols.minQuantity);
    if (cols.outQty) headers.push('Saídas no período');
    if (cols.valueCents) headers.push(cols.valueCents);
    if (cols.date) headers.push('Data');

    lines.push(headers.map((h) => sanitizeCsvCell(h)).join(';'));

    for (const row of report.rows) {
      const cells: string[] = [sanitizeCsvCell(formatRowName(report, row))];
      if (cols.detail) cells.push(sanitizeCsvCell(formatRowDetail(report, row)));
      if (cols.category) cells.push(sanitizeCsvCell(row.category ?? ''));
      if (cols.status) {
        cells.push(sanitizeCsvCell(row.status ? (STATUS_LABELS[row.status] ?? row.status) : ''));
      }
      if (cols.paymentMethod) {
        cells.push(
          sanitizeCsvCell(
            row.paymentMethod ? (PAYMENT_METHOD_LABELS[row.paymentMethod] ?? row.paymentMethod) : ''
          )
        );
      }
      if (cols.actorName) cells.push(sanitizeCsvCell(row.actorName ?? ''));
      if (cols.operationsCount) cells.push(sanitizeCsvCell(row.operationsCount ?? 0));
      if (cols.quantity) {
        cells.push(
          sanitizeCsvCell(row.quantity !== null && row.quantity !== undefined ? formatQuantityBr(row.quantity) : '')
        );
      }
      if (cols.minQuantity) {
        cells.push(
          sanitizeCsvCell(
            row.minQuantity !== null && row.minQuantity !== undefined ? formatQuantityBr(row.minQuantity) : ''
          )
        );
      }
      if (cols.outQty) {
        cells.push(
          sanitizeCsvCell(row.outQty !== null && row.outQty !== undefined ? formatQuantityBr(row.outQty) : '')
        );
      }
      if (cols.valueCents) {
        cells.push(
          sanitizeCsvCell(
            row.valueCents !== null && row.valueCents !== undefined ? formatCentsToBrl(row.valueCents) : ''
          )
        );
      }
      if (cols.date) {
        cells.push(sanitizeCsvCell(row.date ? formatDateTimeBr(row.date) : ''));
      }
      lines.push(cells.join(';'));
    }
  }

  // Prefixo UTF-8 BOM (\uFEFF) garante acentuação correta em Excel pt-BR
  return `\uFEFF${lines.join('\r\n')}`;
}

export function downloadReportCsv(report: ReportPayload, definition: ReportDefinition): string {
  const csvContent = buildReportCsv(report, definition);
  const filename = buildReportFilename(report.reportKey, report.period.startDate, report.period.endDate);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  try {
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return filename;
}

/**
 * Aciona a impressão nativa do navegador (Salvar como PDF sem bibliotecas pesadas
 * e sem abrir popups via window.open).
 */
export function printCurrentReport(): void {
  if (typeof window !== 'undefined' && typeof window.print === 'function') {
    window.print();
  }
}
