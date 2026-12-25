import type { DashboardPeriodPreset } from '@/src/types/domain';

function formatDateInTimezone(date: Date, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function addDaysToIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function getTodayIsoDate(timeZone = 'America/Sao_Paulo'): string {
  return formatDateInTimezone(new Date(), timeZone);
}

export function resolveDashboardDateRange(
  preset: DashboardPeriodPreset,
  timeZone = 'America/Sao_Paulo',
  customStart?: string,
  customEnd?: string
): { startDate: string; endDate: string; label: string } {
  const today = getTodayIsoDate(timeZone);
  const [year, month] = today.split('-').map(Number);

  switch (preset) {
    case 'today':
      return { startDate: today, endDate: today, label: 'Hoje' };
    case 'last7':
      return {
        startDate: addDaysToIsoDate(today, -6),
        endDate: today,
        label: 'Últimos 7 dias',
      };
    case 'last30':
      return {
        startDate: addDaysToIsoDate(today, -29),
        endDate: today,
        label: 'Últimos 30 dias',
      };
    case 'thisMonth': {
      const start = `${year}-${String(month).padStart(2, '0')}-01`;
      return { startDate: start, endDate: today, label: 'Este mês' };
    }
    case 'prevMonth': {
      const prevYear = month === 1 ? year - 1 : year;
      const prevMonth = month === 1 ? 12 : month - 1;
      const lastDay = new Date(Date.UTC(year, month - 1, 0)).getUTCDate();
      const start = `${prevYear}-${String(prevMonth).padStart(2, '0')}-01`;
      const end = `${prevYear}-${String(prevMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      return { startDate: start, endDate: end, label: 'Mês anterior' };
    }
    case 'custom': {
      const start = customStart && /^\d{4}-\d{2}-\d{2}$/.test(customStart) ? customStart : today;
      const end = customEnd && /^\d{4}-\d{2}-\d{2}$/.test(customEnd) ? customEnd : start;
      const safeStart = start <= end ? start : end;
      const safeEnd = start <= end ? end : start;
      return {
        startDate: safeStart,
        endDate: safeEnd,
        label: `${formatIsoDateBr(safeStart)} a ${formatIsoDateBr(safeEnd)}`,
      };
    }
    default:
      return { startDate: today, endDate: today, label: 'Hoje' };
  }
}

export function formatIsoDateBr(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return '—';
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export function formatDateTimeBr(isoDate: string | null | undefined, timeZone?: string): string {
  if (!isoDate) return '—';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
      ...(timeZone ? { timeZone } : {}),
    }).format(new Date(isoDate));
  } catch {
    return '—';
  }
}

export function formatElapsedMinutes(isoDate: string | null | undefined, nowMs = Date.now()): string {
  if (!isoDate) return '0 min';
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(isoDate).getTime()) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${mins} min`;
}

export function formatPlate(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10);
}

export function getSegmentOperationalModule(segmentSlug: string | null | undefined):
  | 'appointments'
  | 'sales'
  | 'workOrders'
  | 'foodOrders' {
  switch (segmentSlug) {
    case 'clothing-store':
    case 'shoe-store':
    case 'mini-market':
      return 'sales';
    case 'workshop':
      return 'workOrders';
    case 'restaurant':
    case 'pizzeria':
    case 'snack-bar':
      return 'foodOrders';
    default:
      return 'appointments';
  }
}
