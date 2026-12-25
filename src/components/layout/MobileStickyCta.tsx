import { Link, useLocation } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useConsent } from '@/src/app/providers/ConsentProvider';
import { trackClickCta, trackClickSignup } from '@/src/services/analytics/ga4';
import { APP_ROUTES } from '@/src/types/routes';

/**
 * CTA fixo compacto exibido apenas em dispositivos móveis nas páginas públicas
 * de aquisição. Oculta-se automaticamente quando o banner de cookies está aberto
 * para respeitar o limite máximo de elementos fixos na tela.
 */
export function MobileStickyCta({
  label = 'Criar conta',
  to = APP_ROUTES.register,
}: {
  label?: string;
  to?: string;
}) {
  const { bannerOpen, modalOpen } = useConsent();
  const location = useLocation();

  if (bannerOpen || modalOpen) return null;

  const handleClick = () => {
    if (to === APP_ROUTES.register) {
      trackClickSignup(location.pathname, 'mobile_sticky');
    } else {
      trackClickCta(location.pathname, 'mobile_sticky', to);
    }
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 md:hidden border-t border-[#292E38] bg-[#101114]/95 px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur-md">
      <Link
        to={to}
        onClick={handleClick}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-sm font-medium text-[#101114] transition-colors active:bg-[#E4E4E7]"
      >
        <span>{label}</span>
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  );
}
