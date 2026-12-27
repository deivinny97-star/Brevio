import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { APP_ROUTES } from '@/src/types/routes';
import { cn } from '@/src/lib/cn';

const NAV_LINKS = [
  { label: 'Planos', to: APP_ROUTES.plans },
  { label: 'Contato', to: APP_ROUTES.contact },
] as const;

export function PublicHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  return (
    <header className="sticky top-0 z-40 w-full px-4 pt-3 sm:px-6">
      <div className="pub-glass mx-auto flex h-14 max-w-[1160px] items-center justify-between gap-4 rounded-2xl px-4 sm:h-15 sm:px-5 shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
        {/* Marca */}
        <Link
          to={APP_ROUTES.home}
          className="text-base font-semibold tracking-[0.08em] text-[#F4F4F5] whitespace-nowrap shrink-0 sm:text-[17px]"
          onClick={() => setMobileOpen(false)}
        >
          BREVIO
        </Link>

        {/* Links centrais */}
        <nav
          aria-label="Navegação principal"
          className="hidden md:flex items-center gap-8 text-sm font-medium text-[#B5BAC4]"
        >
          {NAV_LINKS.map((item) => {
            const isActive = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'whitespace-nowrap shrink-0 transition-colors hover:text-[#F4F4F5]',
                  isActive && 'text-[#F4F4F5]'
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Ações */}
        <div className="flex items-center gap-2 shrink-0 sm:gap-3">
          <Link
            to={APP_ROUTES.login}
            className="hidden md:inline-flex h-10 items-center justify-center rounded-lg px-3.5 text-sm font-medium text-[#B5BAC4] transition-colors hover:text-[#F4F4F5] whitespace-nowrap shrink-0"
          >
            Entrar
          </Link>
          <Link
            to={APP_ROUTES.register}
            className="hidden md:inline-flex h-10 items-center justify-center rounded-lg bg-[#F4F4F5] px-4 text-sm font-semibold text-[#101114] transition-colors hover:bg-[#E4E4E7] whitespace-nowrap shrink-0"
          >
            Criar conta
          </Link>

          <button
            type="button"
            className="inline-flex md:hidden h-11 w-11 items-center justify-center rounded-lg border border-[#262A33] bg-[#0B0C0F] text-[#F4F4F5] cursor-pointer"
            aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Menu móvel */}
      {mobileOpen && (
        <div className="md:hidden mx-auto mt-2 max-w-[1160px] rounded-2xl border border-[#262A33] bg-[#14161B] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.6)]">
          <nav aria-label="Menu móvel" className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className="flex h-11 items-center rounded-lg px-3 text-base font-medium text-[#B5BAC4] transition-colors hover:bg-[#0B0C0F] hover:text-[#F4F4F5]"
              >
                {item.label}
              </Link>
            ))}
            <Link
              to={APP_ROUTES.login}
              onClick={() => setMobileOpen(false)}
              className="flex h-11 items-center rounded-lg px-3 text-base font-medium text-[#B5BAC4] transition-colors hover:bg-[#0B0C0F] hover:text-[#F4F4F5]"
            >
              Entrar
            </Link>
            <Link
              to={APP_ROUTES.register}
              onClick={() => setMobileOpen(false)}
              className="mt-2 inline-flex h-12 items-center justify-center rounded-lg bg-[#F4F4F5] px-5 text-base font-semibold text-[#101114]"
            >
              Criar conta
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
