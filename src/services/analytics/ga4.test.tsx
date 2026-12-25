import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { ConsentProvider, useConsent } from '@/src/app/providers/ConsentProvider';
import { AnalyticsTracker } from '@/src/components/analytics/AnalyticsTracker';
import {
  getGaMeasurementId,
  resetAnalyticsStateForTests,
  sanitizeEventParams,
  syncAnalyticsConsent,
  trackClickSignup,
  trackPageView,
  trackPublicEvent,
} from './ga4';
import {
  CONSENT_STORAGE_KEY,
  createConsentPreferences,
} from '@/src/services/privacy/consent';
import { registerErrorMonitorTransport } from '@/src/services/monitoring/errorMonitor';
import { APP_ROUTES } from '@/src/types/routes';

const TEST_MEASUREMENT_ID = ['G', 'TEST123456'].join('-');

function getDataLayerEvents(): Array<unknown[]> {
  return (window.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>));
}

function getPageViews(): Array<Record<string, unknown>> {
  return getDataLayerEvents()
    .filter((args) => args[0] === 'event' && args[1] === 'page_view')
    .map((args) => (args[2] as Record<string, unknown>) ?? {});
}

function ConsentControls() {
  const { acceptAll, rejectNonEssential, saveCustomPreferences } = useConsent();
  const navigate = useNavigate();

  return (
    <div>
      <button type="button" onClick={acceptAll}>
        Aceitar tudo
      </button>
      <button type="button" onClick={rejectNonEssential}>
        Rejeitar tudo
      </button>
      <button
        type="button"
        onClick={() =>
          saveCustomPreferences({ functional: true, analytics: false, marketing: false })
        }
      >
        Apenas funcionais
      </button>
      <button
        type="button"
        onClick={() =>
          saveCustomPreferences({ functional: false, analytics: true, marketing: false })
        }
      >
        Apenas analíticos
      </button>
      <Link to={APP_ROUTES.plans}>Ir planos</Link>
      <Link to={APP_ROUTES.contact}>Ir contato</Link>
      <button type="button" onClick={() => navigate(APP_ROUTES.dashboard)}>
        Ir painel
      </button>
      <button type="button" onClick={() => navigate(APP_ROUTES.settings)}>
        Ir configuracoes
      </button>
      <button type="button" onClick={() => navigate(APP_ROUTES.onboardingSegment)}>
        Ir segmento
      </button>
      <button type="button" onClick={() => navigate(APP_ROUTES.onboardingBusiness)}>
        Ir estabelecimento
      </button>
      <Link to={APP_ROUTES.home}>Ir inicio</Link>
    </div>
  );
}

function renderTrackerApp(initialEntry = '/') {
  return render(
    <ConsentProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AnalyticsTracker />
        <ConsentControls />
        <Routes>
          <Route path="*" element={<div>Página</div>} />
        </Routes>
      </MemoryRouter>
    </ConsentProvider>
  );
}

describe('GA4, Consent Mode v2 e bloqueio de rotas privadas (testes com ID simulado)', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_GA_MEASUREMENT_ID', TEST_MEASUREMENT_ID);
    window.localStorage.clear();
    document.querySelectorAll('script[data-brevio-ga4="true"]').forEach((el) => el.remove());
    delete window.dataLayer;
    delete window.gtag;
    delete window[`ga-disable-${TEST_MEASUREMENT_ID}`];
    resetAnalyticsStateForTests();
    registerErrorMonitorTransport(null);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    registerErrorMonitorTransport(null);
  });

  it('8. desativa Analytics quando VITE_GA_MEASUREMENT_ID está ausente, inválida ou placeholder', () => {
    vi.stubEnv('VITE_GA_MEASUREMENT_ID', '');
    expect(getGaMeasurementId()).toBeNull();
    syncAnalyticsConsent(
      createConsentPreferences({ functional: true, analytics: true, marketing: true }),
      APP_ROUTES.home
    );
    expect(document.querySelector('script[data-brevio-ga4="true"]')).toBeNull();
    expect(trackPageView(APP_ROUTES.home)).toBe(false);

    vi.stubEnv('VITE_GA_MEASUREMENT_ID', ['G', 'X'.repeat(10)].join('-'));
    expect(getGaMeasurementId()).toBeNull();

    vi.stubEnv('VITE_GA_MEASUREMENT_ID', 'INVALID-123');
    expect(getGaMeasurementId()).toBeNull();
  });

  it('5. usuário rejeitando cookies não carrega script GA4 e mantém Consent Mode negado', async () => {
    renderTrackerApp(APP_ROUTES.home);
    fireEvent.click(screen.getByRole('button', { name: 'Rejeitar tudo' }));

    await waitFor(() => {
      expect(document.querySelector('script[data-brevio-ga4="true"]')).toBeNull();
    });
    expect(window[`ga-disable-${TEST_MEASUREMENT_ID}`]).toBe(true);
    expect(getPageViews()).toHaveLength(0);
    expect(trackClickSignup(APP_ROUTES.home, 'hero')).toBe(false);
  });

  it('1, 2, 3, 6, 9. aceita cookies, registra acesso direto, navegação interna e evita duplicação', async () => {
    renderTrackerApp(APP_ROUTES.home);
    fireEvent.click(screen.getByRole('button', { name: 'Aceitar tudo' }));

    await waitFor(() => {
      expect(document.querySelector('script[data-brevio-ga4="true"]')).not.toBeNull();
    });

    const configCall = getDataLayerEvents().find((args) => args[0] === 'config');
    expect(configCall?.[2]).toEqual({ send_page_view: false, anonymize_ip: true });

    // 1. Acesso direto registrado uma única vez
    expect(getPageViews().map((e) => e.page_path)).toEqual(['/']);

    // 9. Repetir o mesmo path não duplica
    expect(trackPageView('/')).toBe(false);
    expect(getPageViews()).toHaveLength(1);

    // 2 e 3. Navegação entre páginas públicas via links internos
    fireEvent.click(screen.getByRole('link', { name: 'Ir planos' }));
    await waitFor(() => {
      expect(getPageViews().map((e) => e.page_path)).toEqual(['/', '/planos']);
    });

    fireEvent.click(screen.getByRole('link', { name: 'Ir contato' }));
    await waitFor(() => {
      expect(getPageViews().map((e) => e.page_path)).toEqual(['/', '/planos', '/contato']);
    });
  });

  it('4. atualização da página com consentimento salvo dispara apenas 1 page_view', async () => {
    window.localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify(
        createConsentPreferences({ functional: true, analytics: true, marketing: false })
      )
    );

    renderTrackerApp(APP_ROUTES.plans);

    await waitFor(() => {
      expect(getPageViews().map((e) => e.page_path)).toEqual(['/planos']);
    });
  });

  it('7. respeita personalização por categoria (funcionais sem analíticos / analíticos sem publicitários)', async () => {
    renderTrackerApp(APP_ROUTES.home);

    fireEvent.click(screen.getByRole('button', { name: 'Apenas funcionais' }));
    expect(document.querySelector('script[data-brevio-ga4="true"]')).toBeNull();
    expect(getPageViews()).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Apenas analíticos' }));
    await waitFor(() => {
      expect(document.querySelector('script[data-brevio-ga4="true"]')).not.toBeNull();
    });

    const updates = getDataLayerEvents().filter(
      (args) => args[0] === 'consent' && args[1] === 'update'
    );
    const lastUpdate = updates[updates.length - 1]?.[2] as Record<string, string>;
    expect(lastUpdate).toEqual({
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
  });

  it.each([
    APP_ROUTES.dashboard,
    APP_ROUTES.settings,
    APP_ROUTES.onboardingSegment,
    APP_ROUTES.onboardingBusiness,
  ])('10, 11, 12. nunca carrega GA4 nem envia eventos em rota privada %s', async (privateRoute) => {
    window.localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify(
        createConsentPreferences({ functional: true, analytics: true, marketing: true })
      )
    );

    renderTrackerApp(privateRoute);

    await waitFor(() => {
      expect(window[`ga-disable-${TEST_MEASUREMENT_ID}`]).toBe(true);
    });
    expect(document.querySelector('script[data-brevio-ga4="true"]')).toBeNull();
    expect(getPageViews()).toHaveLength(0);
    expect(trackPublicEvent('click_cta', privateRoute, { cta_location: 'x' })).toBe(false);
  });

  it('13 e 14. pública -> privada ativa kill-switch; privada -> pública retoma rastreamento sem vazar rota privada', async () => {
    window.localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify(
        createConsentPreferences({ functional: true, analytics: true, marketing: true })
      )
    );

    renderTrackerApp(APP_ROUTES.home);
    await waitFor(() => {
      expect(getPageViews().map((e) => e.page_path)).toEqual(['/']);
    });

    // Pública -> privada
    fireEvent.click(screen.getByRole('button', { name: 'Ir painel' }));
    await waitFor(() => {
      expect(window[`ga-disable-${TEST_MEASUREMENT_ID}`]).toBe(true);
    });
    expect(getPageViews().map((e) => e.page_path)).toEqual(['/']);

    // Privada -> pública
    fireEvent.click(screen.getByRole('link', { name: 'Ir inicio' }));
    await waitFor(() => {
      expect(window[`ga-disable-${TEST_MEASUREMENT_ID}`]).toBe(false);
      expect(getPageViews().map((e) => e.page_path)).toEqual(['/', '/']);
    });
  });

  it('15. bloqueia dados pessoais, e-mails, query strings, hashes e tokens em parâmetros e page_view', async () => {
    window.localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify(
        createConsentPreferences({ functional: true, analytics: true, marketing: false })
      )
    );

    expect(
      sanitizeEventParams({
        cta_location: 'hero',
        email: 'pessoa@empresa.com',
        phone: '11999999999',
        user_id: 'abc-123',
        business_id: 'biz-456',
        cta_target: 'mailto:segredo@empresa.com',
        plan_code: 'plan?token=secret',
        form_name: 'a'.repeat(40),
      })
    ).toEqual({ cta_location: 'hero' });

    renderTrackerApp('/planos?email=sigilo@empresa.com#access_token=abc123');
    await waitFor(() => {
      const views = getPageViews();
      expect(views).toHaveLength(1);
      expect(views[0].page_path).toBe('/planos');
      expect(String(views[0].page_location)).not.toContain('sigilo');
      expect(String(views[0].page_location)).not.toContain('access_token');
    });
  });

  it('16. falha no carregamento do script GA4 ativa kill-switch e reporta erro sanitizado', async () => {
    const reported: unknown[] = [];
    registerErrorMonitorTransport((report) => reported.push(report));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    syncAnalyticsConsent(
      createConsentPreferences({ functional: true, analytics: true, marketing: false }),
      APP_ROUTES.home
    );

    const script = document.querySelector<HTMLScriptElement>('script[data-brevio-ga4="true"]')!;
    expect(script).not.toBeNull();
    script.onerror?.(new Event('error'));

    expect(window[`ga-disable-${TEST_MEASUREMENT_ID}`]).toBe(true);
    expect(trackPageView(APP_ROUTES.plans)).toBe(false);
    expect(reported).toHaveLength(1);
  });

  it('17. mudança e revogação de consentimento durante a navegação interrompe eventos imediatamente', async () => {
    renderTrackerApp(APP_ROUTES.home);

    // Aceita e navega
    fireEvent.click(screen.getByRole('button', { name: 'Aceitar tudo' }));
    await waitFor(() => {
      expect(getPageViews()).toHaveLength(1);
    });

    // Revoga durante a sessão
    fireEvent.click(screen.getByRole('button', { name: 'Rejeitar tudo' }));
    await waitFor(() => {
      expect(window[`ga-disable-${TEST_MEASUREMENT_ID}`]).toBe(true);
    });

    // Navegar após revogar não pode gerar novo page_view nem evento
    fireEvent.click(screen.getByRole('link', { name: 'Ir planos' }));
    expect(getPageViews()).toHaveLength(1);
    expect(trackClickSignup(APP_ROUTES.plans, 'modal')).toBe(false);
  });
});
