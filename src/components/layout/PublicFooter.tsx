import { Link } from 'react-router-dom';
import { APP_ROUTES } from '@/src/types/routes';
import { useConsent } from '@/src/app/providers/ConsentProvider';

export function PublicFooter() {
  const { openPreferencesModal } = useConsent();

  return (
    <footer className="border-t border-[#292E38] bg-[#101114] pb-20 md:pb-0">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-6 py-12 md:flex-row md:items-center md:justify-between">
        <div>
          <span className="font-display text-base font-bold tracking-[0.06em] text-[#F4F4F5]">
            BREVIO
          </span>
          <p className="mt-2 text-xs text-[#8E95A2]">
            Plataforma de gestão empresarial multissegmento · © {new Date().getFullYear()} BREVIO
          </p>
        </div>

        <nav
          aria-label="Links do rodapé"
          className="flex flex-wrap items-center gap-x-6 gap-y-3 text-xs text-[#B5BAC4]"
        >
          <Link to={APP_ROUTES.plans} className="hover:text-[#F4F4F5] transition-colors">
            Planos
          </Link>
          <Link to={APP_ROUTES.contact} className="hover:text-[#F4F4F5] transition-colors">
            Contato
          </Link>
          <Link to={APP_ROUTES.privacy} className="hover:text-[#F4F4F5] transition-colors">
            Privacidade
          </Link>
          <Link to={APP_ROUTES.cookies} className="hover:text-[#F4F4F5] transition-colors">
            Cookies
          </Link>
          <button
            type="button"
            onClick={openPreferencesModal}
            className="hover:text-[#F4F4F5] transition-colors cursor-pointer"
          >
            Preferências de cookies
          </button>
          <Link to={APP_ROUTES.designSystem} className="hover:text-[#F4F4F5] transition-colors">
            Design System
          </Link>
        </nav>
      </div>
    </footer>
  );
}
