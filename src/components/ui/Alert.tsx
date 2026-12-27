import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { cn } from '@/src/lib/cn';

export type AlertTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

const TONE_STYLES: Record<AlertTone, { wrapper: string; icon: typeof Info; iconColor: string }> = {
  neutral: {
    wrapper: 'bg-[#14161B] border-[#262A33] text-[#B5BAC4]',
    icon: Info,
    iconColor: 'text-[#B5BAC4]',
  },
  info: {
    wrapper: 'bg-[#14161B] border-[#363C49] text-[#F4F4F5]',
    icon: Info,
    iconColor: 'text-[#9DB38F]',
  },
  success: {
    wrapper: 'bg-[#9DB38F]/10 border-[#9DB38F]/30 text-[#F4F4F5]',
    icon: CheckCircle2,
    iconColor: 'text-[#9DB38F]',
  },
  warning: {
    wrapper: 'bg-[#FBBF24]/10 border-[#FBBF24]/30 text-[#F4F4F5]',
    icon: AlertTriangle,
    iconColor: 'text-[#FBBF24]',
  },
  danger: {
    wrapper: 'bg-[#F87171]/10 border-[#F87171]/35 text-[#F4F4F5]',
    icon: AlertCircle,
    iconColor: 'text-[#F87171]',
  },
};

export interface AlertProps {
  tone?: AlertTone;
  title?: string;
  children: ReactNode;
  className?: string;
}

export function Alert({ tone = 'neutral', title, children, className }: AlertProps) {
  const config = TONE_STYLES[tone];
  const Icon = config.icon;

  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-xl border px-4 py-3.5 text-sm', config.wrapper, className)}
    >
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', config.iconColor)} aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-1">
        {title && <p className="font-semibold text-[#F4F4F5]">{title}</p>}
        <div className="text-[#B5BAC4] leading-relaxed">{children}</div>
      </div>
    </div>
  );
}
