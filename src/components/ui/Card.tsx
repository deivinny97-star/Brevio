import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/src/lib/cn';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
  interactive?: boolean;
}

export function Card({
  className,
  padded = true,
  interactive = false,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        'rounded-lg bg-[#191C22] border border-[#292E38]',
        padded && 'p-6',
        interactive && 'transition-colors duration-150 hover:border-[#3A414E] hover:bg-[#1D2027]',
        className
      )}
      {...props}
    />
  );
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-start justify-between gap-4', className)}>
      <div className="min-w-0">
        <h3 className="text-base font-semibold text-[#F4F4F5] tracking-tight">{title}</h3>
        {description && <p className="mt-1 text-sm text-[#B5BAC4] leading-relaxed">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
