import type { CookieConsentPreferences } from '@/src/services/privacy/consent';
import { captureAppError } from '@/src/services/monitoring/errorMonitor';
import {
  getPublicRouteTitle,
  isTrackablePublicRoute,
  normalizePathname,
} from '@/src/types/routes';

type GtagCommand = 'js' | 'config' | 'consent' | 'event';

type AllowedParamKey =
  | 'cta_location'
  | 'cta_target'
  | 'plan_code'
  | 'form_name';

export type PublicEventParams = Partial<Record<AllowedParamKey, string>>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (command: GtagCommand, targetOrMode: unknown, params?: Record<string, unknown>) => void;
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}

const GA_PLACEHOLDER_MARKERS = ['XXXX', 'YOUR_', 'SEU_'];
const ALLOWED_PARAM_KEYS = new Set<string>([
  'cta_location',
  'cta_target',
  'plan_code',
  'form_name',
]);
const EMAIL_SUBSTRING = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const LONG_TOKEN_PATTERN = /^[A-Za-z0-9\-_]{32,}$/;

let gaLoaded = false;
let gaConfigured = false;
let gaScriptFailed = false;
let analyticsConsentGranted = false;
let lastTrackedPath: string | null = null;

export function getGaMeasurementId(): string | null {
  const raw = (import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined)?.trim() ?? '';
  if (!raw || !/^G-[A-Z0-9]{6,15}$/i.test(raw)) return null;
  if (GA_PLACEHOLDER_MARKERS.some((m) => raw.toUpperCase().includes(m))) return null;
  return raw;
}

function setGaKillSwitch(measurementId: string, disabled: boolean): void {
  window[`ga-disable-${measurementId}`] = disabled;
}

function ensureGtagStub(): void {
  window.dataLayer = window.dataLayer ?? [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag() {
      window.dataLayer?.push(arguments);
    };
    window.gtag('consent', 'default', {
      analytics_storage: 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      wait_for_update: 500,
    });
  }
}

/**
 * Higieniza parâmetros de eventos públicos usando allowlist estrita.
 * Bloqueia e-mails, URLs com query/hash e strings longas semelhantes a tokens.
 */
export function sanitizeEventParams(
  params?: Record<string, unknown>
): Record<string, string> | undefined {
  if (!params) return undefined;

  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (!ALLOWED_PARAM_KEYS.has(key) || typeof value !== 'string') {
      continue;
    }
    const trimmed = value.trim();
    if (!trimmed) continue;
    if (EMAIL_SUBSTRING.test(trimmed)) continue;
    if (trimmed.includes('?') || trimmed.includes('#')) continue;
    if (LONG_TOKEN_PATTERN.test(trimmed)) continue;
    clean[key] = trimmed.slice(0, 64);
  }

  return Object.keys(clean).length > 0 ? clean : undefined;
}

/**
 * Aplica Google Consent Mode v2 e o kill-switch oficial `ga-disable-*`.
 * O script externo do GA4 só é carregado quando:
 *   1. Existe um VITE_GA_MEASUREMENT_ID válido;
 *   2. O visitante autorizou explicitamente cookies analíticos;
 *   3. A rota atual pertence à allowlist de páginas públicas.
 */
export function syncAnalyticsConsent(
  preferences: CookieConsentPreferences | null,
  rawPath: string
): void {
  const measurementId = getGaMeasurementId();
  const pathname = normalizePathname(rawPath);
  const publicRoute = isTrackablePublicRoute(pathname);
  const analyticsGranted = Boolean(preferences?.analytics);
  const marketingGranted = Boolean(preferences?.marketing);

  analyticsConsentGranted = analyticsGranted;

  if (!measurementId) {
    return;
  }

  // Bloqueia coleta imediatamente em rotas privadas ou quando consentimento é revogado
  setGaKillSwitch(measurementId, !analyticsGranted || !publicRoute);

  if (!analyticsGranted || !publicRoute) {
    lastTrackedPath = null;
  }

  ensureGtagStub();

  window.gtag?.('consent', 'update', {
    analytics_storage: analyticsGranted ? 'granted' : 'denied',
    ad_storage: marketingGranted ? 'granted' : 'denied',
    ad_user_data: marketingGranted ? 'granted' : 'denied',
    ad_personalization: marketingGranted ? 'granted' : 'denied',
  });

  if (!analyticsGranted || !publicRoute || gaScriptFailed) {
    return;
  }

  if (!gaLoaded) {
    const existingScript = document.querySelector<HTMLScriptElement>('script[data-brevio-ga4="true"]');
    if (!existingScript) {
      const script = document.createElement('script');
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
      script.dataset.brevioGa4 = 'true';
      script.onerror = () => {
        gaScriptFailed = true;
        gaLoaded = false;
        setGaKillSwitch(measurementId, true);
        captureAppError(new Error('Falha ao carregar o script externo do GA4.'), {
          source: 'analytics_script',
        });
      };
      document.head.appendChild(script);
    }
    gaLoaded = true;
  }

  if (!gaConfigured) {
    window.gtag?.('js', new Date());
    // send_page_view: false evita disparo duplicado; o AnalyticsTracker controla SPAs
    window.gtag?.('config', measurementId, {
      send_page_view: false,
      anonymize_ip: true,
    });
    gaConfigured = true;
  }
}

/**
 * Registra uma única visualização `page_view` em rotas públicas autorizadas.
 * Nunca envia query strings, fragmentos hash, e-mails ou títulos de páginas privadas.
 */
export function trackPageView(rawPath: string): boolean {
  const measurementId = getGaMeasurementId();
  if (!measurementId || !analyticsConsentGranted || !gaConfigured || gaScriptFailed) {
    return false;
  }

  const pathname = normalizePathname(rawPath);
  if (!isTrackablePublicRoute(pathname)) {
    setGaKillSwitch(measurementId, true);
    lastTrackedPath = null;
    return false;
  }

  if (lastTrackedPath === pathname) {
    return false;
  }

  setGaKillSwitch(measurementId, false);
  const publicTitle = getPublicRouteTitle(pathname) ?? 'BREVIO';
  const configuredOrigin = (import.meta.env.VITE_SITE_URL as string | undefined)?.trim();
  const origin =
    configuredOrigin && /^https?:\/\//i.test(configuredOrigin)
      ? configuredOrigin.replace(/\/+$/, '')
      : window.location.origin;

  window.gtag?.('event', 'page_view', {
    page_path: pathname,
    page_location: `${origin}${pathname}`,
    page_title: publicTitle,
  });

  lastTrackedPath = pathname;
  return true;
}

/**
 * Envia evento público não-pessoal apenas quando GA4 está configurado,
 * consentimento analítico está ativo e a rota pertence à allowlist pública.
 */
export function trackPublicEvent(
  eventName: 'click_cta' | 'view_plans' | 'click_signup' | 'form_submit_success',
  rawPath: string,
  params?: Record<string, unknown>
): boolean {
  const measurementId = getGaMeasurementId();
  if (!measurementId || !analyticsConsentGranted || !gaConfigured || gaScriptFailed) {
    return false;
  }

  const pathname = normalizePathname(rawPath);
  if (!isTrackablePublicRoute(pathname)) {
    return false;
  }

  const cleanParams = sanitizeEventParams(params);
  window.gtag?.('event', eventName, cleanParams);
  return true;
}

export function trackClickSignup(rawPath: string, ctaLocation: string): boolean {
  return trackPublicEvent('click_signup', rawPath, {
    cta_location: ctaLocation,
    cta_target: '/criar-conta',
  });
}

export function trackClickCta(rawPath: string, ctaLocation: string, ctaTarget: string): boolean {
  return trackPublicEvent('click_cta', rawPath, {
    cta_location: ctaLocation,
    cta_target: normalizePathname(ctaTarget),
  });
}

export function trackViewPlans(rawPath: string): boolean {
  return trackPublicEvent('view_plans', rawPath, {
    cta_location: 'plans_page',
  });
}

export function trackFormSubmitSuccess(rawPath: string, formName: string): boolean {
  return trackPublicEvent('form_submit_success', rawPath, {
    form_name: formName,
  });
}

/** Uso exclusivo em testes automatizados para isolar estado entre casos. */
export function resetAnalyticsStateForTests(): void {
  gaLoaded = false;
  gaConfigured = false;
  gaScriptFailed = false;
  analyticsConsentGranted = false;
  lastTrackedPath = null;
}
