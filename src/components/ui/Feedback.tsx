import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/src/lib/cn';

export function Spinner({ label = 'Carregando...', className }: { label?: string; className?: string }) {
  return (
    <div className={cn('inline-flex items-center gap-2 text-sm text-[#B5BAC4]', className)} role="status">
      <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-[10px] bg-[#191C22]', className)} aria-hidden="true" />;
}

export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-[#262A33] bg-[#14161B] px-6 py-10 text-center',
        className
      )}
    >
      <h3 className="text-base font-semibold text-[#F4F4F5]">{title}</h3>
      <p className="mt-2 max-w-md text-sm text-[#B5BAC4] leading-relaxed">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export interface TabItem<T extends string> {
  value: T;
  label: string;
}

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  className,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn('inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-[10px] bg-[#0B0C0F] p-1 border border-[#262A33]', className)}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              'min-h-[44px] h-11 sm:min-h-[34px] sm:h-[34px] rounded-[8px] px-3.5 text-sm sm:text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer',
              active
                ? 'bg-[#191C22] text-[#F4F4F5] border border-[#262A33]'
                : 'text-[#B5BAC4] hover:text-[#F4F4F5] border border-transparent'
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
