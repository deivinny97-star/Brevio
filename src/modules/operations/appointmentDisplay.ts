import type { AppointmentStatus } from '@/src/types/domain';

export const APPOINTMENT_STATUS_CHIP_CLASSES: Record<AppointmentStatus, string> = {
  scheduled: 'border-[#363C49] bg-[#262A33] text-[#F4F4F5]',
  confirmed: 'border-[#9DB38F]/45 bg-[#9DB38F]/15 text-[#C7D7BC]',
  in_progress: 'border-[#38BDF8]/45 bg-[#38BDF8]/15 text-[#BAE6FD]',
  completed: 'border-[#34D399]/45 bg-[#34D399]/15 text-[#A7F3D0]',
  canceled: 'border-[#F87171]/45 bg-[#F87171]/15 text-[#FECACA]',
  no_show: 'border-[#FBBF24]/45 bg-[#FBBF24]/15 text-[#FDE68A]',
};

export function formatTimeBr(isoDate: string | null | undefined, timeZone?: string): string {
  if (!isoDate) return '—';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      ...(timeZone ? { timeZone } : {}),
    }).format(new Date(isoDate));
  } catch {
    return '—';
  }
}
