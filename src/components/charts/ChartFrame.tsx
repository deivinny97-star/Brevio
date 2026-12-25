import type { ReactNode } from 'react';
import { cn } from '@/src/lib/cn';

/**
 * Container padrão para gráficos futuros (Fase 4+).
 * Não exibe dados simulados — renderiza conteúdo real ou estado vazio honesto.
 */
export function ChartFrame({
  title,
  subtitle,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'flex flex-col rounded-lg border border-[#292E38] bg-[#191C22] p-6',
        className
      )}
    >
      <div className="mb-5">
        <h3 className="text-sm font-semibold text-[#F4F4F5]">{title}</h3>
        {subtitle && <p className="mt-1 text-xs text-[#8E95A2]">{subtitle}</p>}
      </div>
      <div className="flex-1 min-h-[200px]">{children}</div>
    </section>
  );
}
