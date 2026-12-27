import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { APP_ROUTES } from '@/src/types/routes';

export function AuthLayout({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="brevio-public relative flex min-h-screen flex-col bg-[#0B0C0F] text-[#F4F4F5]">
      <div className="pub-grid-backdrop pointer-events-none fixed inset-0" aria-hidden="true" />
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-[360px] bg-[radial-gradient(ellipse_55%_50%_at_50%_0%,rgba(244,244,245,0.08),transparent_72%)]"
        aria-hidden="true"
      />

      <header className="relative z-10 w-full px-4 pt-3 sm:px-6">
        <div className="pub-glass mx-auto flex h-14 max-w-[1160px] items-center justify-between rounded-2xl px-4 sm:h-15 sm:px-5 shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
          <Link
            to={APP_ROUTES.home}
            className="text-base font-semibold tracking-[0.08em] text-[#F4F4F5] whitespace-nowrap shrink-0"
          >
            BREVIO
          </Link>
          <Link
            to={APP_ROUTES.home}
            className="inline-flex min-h-11 items-center text-sm font-medium text-[#B5BAC4] hover:text-[#F4F4F5] transition-colors whitespace-nowrap"
          >
            Voltar ao início
          </Link>
        </div>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-5 py-12 sm:px-6 sm:py-16">
        <div className="w-full max-w-[460px]">
          <div className="mb-8 text-center">
            <h1 className="pub-title-gradient text-[clamp(1.75rem,4vw,2.25rem)] font-semibold leading-[1.12] tracking-[-0.03em]">
              {title}
            </h1>
            <p className="mt-2.5 text-base leading-relaxed text-[#B5BAC4]">{description}</p>
          </div>

          <div className="pub-glass brevio-auth-form rounded-2xl p-6 sm:p-8 shadow-[0_24px_70px_rgba(0,0,0,0.55)]">
            {children}
          </div>

          {footer && (
            <div className="mt-6 text-center text-sm text-[#B5BAC4]">{footer}</div>
          )}
        </div>
      </main>
    </div>
  );
}
