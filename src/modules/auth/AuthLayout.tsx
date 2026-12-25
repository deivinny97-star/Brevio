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
    <div className="flex min-h-screen flex-col bg-[#101114] text-[#F4F4F5]">
      <header className="flex h-16 items-center justify-between border-b border-[#292E38]/80 px-6">
        <Link
          to={APP_ROUTES.home}
          className="font-display text-lg font-bold tracking-[0.06em] text-[#F4F4F5]"
        >
          BREVIO
        </Link>
        <Link
          to={APP_ROUTES.home}
          className="text-sm font-medium text-[#B5BAC4] hover:text-[#F4F4F5] transition-colors whitespace-nowrap"
        >
          Voltar ao início
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 py-14">
        <div className="w-full max-w-[440px]">
          <div className="mb-8">
            <h1 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#F4F4F5]">
              {title}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#B5BAC4]">{description}</p>
          </div>

          <div className="rounded-lg border border-[#292E38] bg-[#191C22] p-7">{children}</div>

          {footer && <div className="mt-6 text-center text-sm text-[#B5BAC4]">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
