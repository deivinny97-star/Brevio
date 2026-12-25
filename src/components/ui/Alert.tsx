import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { cn } from '@/src/lib/cn';

export type AlertTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

const TONE_STYLES: Record<AlertTone, { wrapper: string; icon: typeof Info; iconColor: string }> = {
  neutral: {
    wrapper: 'bg-[#191C22] border-[#292E38] text-[#B5BAC4]',
    icon: Info,
    iconColor: 'text-[#B5BAC4]',
  },
  info: {
    wrapper: 'bg-[#191C22] border-[#3A414E] text-[#F4F4F5]',
    icon: Info,
    iconColor: 'text-[#B5BAC4]',
  },
  success: {
    wrapper: 'bg-[#4ADE80]/8 border-[#4ADE80]/25 text-[#F4F4F5]',
    icon: CheckCircle2,
    iconColor: 'text-[#4ADE80]',
  },
  warning: {
    wrapper: 'bg-[#FBBF24]/8 border-[#FBBF24]/25 text-[#F4F4F5]',
    icon: AlertTriangle,
    iconColor: 'text-[#FBBF24]',
  },
  danger: {
    wrapper: 'bg-[#F87171]/8 border-[#F87171]/25 text-[#F4F4F5]',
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
      className={cn('flex items-start gap-3 rounded-lg border px-4 py-3.5 text-sm', config.wrapper, className)}
    >
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', config.iconColor)} aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-1">
        {title && <p className="font-medium text-[#F4F4F5]">{title}</p>}
        <div className="text-[#B5BAC4] leading-relaxed">{children}</div>
      </div>
    </div>
  );
}
