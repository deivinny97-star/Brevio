export interface CookieConsentPreferences {
  version: 1;
  necessary: true;
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
}

export type OptionalConsentCategory = 'functional' | 'analytics' | 'marketing';

export const CONSENT_STORAGE_KEY = 'brevio_cookie_consent_v1';
export const CONSENT_VERSION = 1;

export function createConsentPreferences(input: {
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
}): CookieConsentPreferences {
  return {
    version: CONSENT_VERSION,
    necessary: true,
    functional: Boolean(input.functional),
    analytics: Boolean(input.analytics),
    marketing: Boolean(input.marketing),
    updatedAt: new Date().toISOString(),
  };
}

export function readStoredConsent(): CookieConsentPreferences | null {
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CookieConsentPreferences>;
    if (
      parsed.version !== CONSENT_VERSION ||
      typeof parsed.functional !== 'boolean' ||
      typeof parsed.analytics !== 'boolean' ||
      typeof parsed.marketing !== 'boolean' ||
      typeof parsed.updatedAt !== 'string'
    ) {
      return null;
    }
    return {
      version: CONSENT_VERSION,
      necessary: true,
      functional: parsed.functional,
      analytics: parsed.analytics,
      marketing: parsed.marketing,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return null;
  }
}

export function saveStoredConsent(preferences: CookieConsentPreferences): void {
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function clearOptionalDraftIfDisallowed(functionalAllowed: boolean): void {
  if (functionalAllowed) return;
  try {
    window.localStorage.removeItem('brevio_selected_segment_draft');
  } catch {
    // Ignore storage errors
  }
}
