import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { APP_ROUTES } from '@/src/types/routes';
import { cn } from '@/src/lib/cn';

const NAV_LINKS = [
  { label: 'Segmentos', to: '/#segmentos' },
  { label: 'Planos', to: APP_ROUTES.plans },
  { label: 'Design System', to: APP_ROUTES.designSystem },
  { label: 'Entrar', to: APP_ROUTES.login },
] as const;

export function PublicHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  return (
    <header className="sticky top-0 z-40 h-16 w-full border-b border-[#292E38]/80 bg-[#101114]/92 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-8 px-6">
        {/* Zone 1: Single text element wordmark */}
        <Link
          to={APP_ROUTES.home}
          className="font-display text-lg font-bold tracking-[0.06em] text-[#F4F4F5] whitespace-nowrap shrink-0"
          onClick={() => setMobileOpen(false)}
        >
          BREVIO
        </Link>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav
          aria-label="Navegação principal"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#B5BAC4]"
        >
          {NAV_LINKS.map((item) => {
            const isActive = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'whitespace-nowrap shrink-0 transition-colors hover:text-[#F4F4F5] hover:underline underline-offset-8 decoration-[#3A414E]',
                  isActive && 'text-[#F4F4F5]'
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <Link
            to={APP_ROUTES.register}
            className="hidden md:inline-flex h-10 items-center justify-center rounded-md bg-[#F4F4F5] px-5 text-sm font-medium text-[#101114] whitespace-nowrap shrink-0 transition-colors hover:bg-[#E4E4E7]"
          >
            Criar conta
          </Link>

          <button
            type="button"
            className="inline-flex md:hidden h-10 w-10 items-center justify-center rounded-md border border-[#292E38] bg-[#191C22] text-[#F4F4F5] cursor-pointer"
            aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="md:hidden border-b border-[#292E38] bg-[#101114] px-6 py-5">
          <nav aria-label="Menu móvel" className="flex flex-col gap-4">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className="text-sm font-medium text-[#B5BAC4] hover:text-[#F4F4F5] py-1"
              >
                {item.label}
              </Link>
            ))}
            <Link
              to={APP_ROUTES.register}
              onClick={() => setMobileOpen(false)}
              className="mt-2 inline-flex h-11 items-center justify-center rounded-md bg-[#F4F4F5] px-5 text-sm font-medium text-[#101114]"
            >
              Criar conta
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
