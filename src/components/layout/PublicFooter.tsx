import { Link } from 'react-router-dom';
import { APP_ROUTES } from '@/src/types/routes';
import { useConsent } from '@/src/app/providers/ConsentProvider';

export function PublicFooter() {
  const { openPreferencesModal } = useConsent();

  return (
    <footer className="relative overflow-hidden border-t border-[#262A33] bg-[#0B0C0F] pb-20 md:pb-0">
      <div className="mx-auto max-w-[1200px] px-5 pt-10 sm:px-6 sm:pt-14">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div>
            <span className="text-base font-semibold tracking-[0.08em] text-[#F4F4F5]">
              BREVIO
            </span>
            <p className="mt-2.5 max-w-xs text-sm leading-relaxed text-[#B5BAC4]">
              Agenda, estoque e vendas em um só lugar para pequenos negócios.
            </p>
            <p className="mt-4 text-xs text-[#B5BAC4]">
              © {new Date().getFullYear()} BREVIO
            </p>
          </div>

          <nav
            aria-label="Links do rodapé"
            className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#B5BAC4]"
          >
            <Link
              to={APP_ROUTES.plans}
              className="inline-flex min-h-11 items-center hover:text-[#F4F4F5] transition-colors"
            >
              Planos
            </Link>
            <Link
              to={APP_ROUTES.contact}
              className="inline-flex min-h-11 items-center hover:text-[#F4F4F5] transition-colors"
            >
              Contato
            </Link>
            <Link
              to={APP_ROUTES.privacy}
              className="inline-flex min-h-11 items-center hover:text-[#F4F4F5] transition-colors"
            >
              Privacidade
            </Link>
            <Link
              to={APP_ROUTES.cookies}
              className="inline-flex min-h-11 items-center hover:text-[#F4F4F5] transition-colors"
            >
              Cookies
            </Link>
            <button
              type="button"
              onClick={openPreferencesModal}
              className="inline-flex min-h-11 items-center hover:text-[#F4F4F5] transition-colors cursor-pointer"
            >
              Preferências de cookies
            </button>
          </nav>
        </div>
      </div>

      {/* Palavra gigante BREVIO com contorno vazado e degradê, cortada na base */}
      <div
        className="pointer-events-none mt-8 w-full overflow-hidden select-none sm:mt-10"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 1200 225"
          fill="none"
          preserveAspectRatio="xMidYMax meet"
          className="block w-full h-auto translate-y-[22%]"
        >
          <defs>
            <linearGradient id="brevio-footer-stroke" x1="600" y1="0" x2="600" y2="235" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F4F4F5" stopOpacity="0.48" />
              <stop offset="55%" stopColor="#B5BAC4" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#262A33" stopOpacity="0.06" />
            </linearGradient>
          </defs>
          <text
            x="600"
            y="218"
            textAnchor="middle"
            fontFamily="Geist, system-ui, -apple-system, sans-serif"
            fontWeight="600"
            fontSize="265"
            letterSpacing="-10"
            fill="none"
            stroke="url(#brevio-footer-stroke)"
            strokeWidth="2"
          >
            BREVIO
          </text>
        </svg>
      </div>
    </footer>
  );
}
