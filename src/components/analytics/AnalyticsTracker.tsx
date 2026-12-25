import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useConsent } from '@/src/app/providers/ConsentProvider';
import { syncAnalyticsConsent, trackPageView } from '@/src/services/analytics/ga4';

/**
 * Sincroniza Consent Mode v2 e envia `page_view` em navegações SPA válidas.
 * Rotas privadas, de autenticação ou desconhecidas bloqueiam o rastreamento automaticamente.
 */
export function AnalyticsTracker() {
  const location = useLocation();
  const { preferences } = useConsent();

  useEffect(() => {
    syncAnalyticsConsent(preferences, location.pathname);
    if (preferences?.analytics) {
      trackPageView(location.pathname);
    }
  }, [preferences, location.pathname]);

  return null;
}
