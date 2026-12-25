import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  clearOptionalDraftIfDisallowed,
  createConsentPreferences,
  readStoredConsent,
  saveStoredConsent,
  type CookieConsentPreferences,
} from '@/src/services/privacy/consent';
import { syncAnalyticsConsent } from '@/src/services/analytics/ga4';

interface ConsentContextValue {
  preferences: CookieConsentPreferences | null;
  hasDecided: boolean;
  bannerOpen: boolean;
  modalOpen: boolean;
  openPreferencesModal: () => void;
  closePreferencesModal: () => void;
  acceptAll: () => void;
  rejectNonEssential: () => void;
  saveCustomPreferences: (input: {
    functional: boolean;
    analytics: boolean;
    marketing: boolean;
  }) => void;
  canUseFunctionalStorage: boolean;
}

const ConsentContext = createContext<ConsentContextValue | null>(null);

export function ConsentProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<CookieConsentPreferences | null>(() =>
    readStoredConsent()
  );
  const [modalOpen, setModalOpen] = useState(false);

  const applyPreferences = useCallback((next: CookieConsentPreferences) => {
    setPreferences(next);
    saveStoredConsent(next);
    clearOptionalDraftIfDisallowed(next.functional);
    syncAnalyticsConsent(next, window.location.pathname);
    setModalOpen(false);
  }, []);

  const acceptAll = useCallback(() => {
    applyPreferences(
      createConsentPreferences({ functional: true, analytics: true, marketing: true })
    );
  }, [applyPreferences]);

  const rejectNonEssential = useCallback(() => {
    applyPreferences(
      createConsentPreferences({ functional: false, analytics: false, marketing: false })
    );
  }, [applyPreferences]);

  const saveCustomPreferences = useCallback(
    (input: { functional: boolean; analytics: boolean; marketing: boolean }) => {
      applyPreferences(createConsentPreferences(input));
    },
    [applyPreferences]
  );

  const value = useMemo<ConsentContextValue>(
    () => ({
      preferences,
      hasDecided: preferences !== null,
      bannerOpen: preferences === null && !modalOpen,
      modalOpen,
      openPreferencesModal: () => setModalOpen(true),
      closePreferencesModal: () => setModalOpen(false),
      acceptAll,
      rejectNonEssential,
      saveCustomPreferences,
      canUseFunctionalStorage: Boolean(preferences?.functional),
    }),
    [preferences, modalOpen, acceptAll, rejectNonEssential, saveCustomPreferences]
  );

  return <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>;
}

export function useConsent() {
  const ctx = useContext(ConsentContext);
  if (!ctx) {
    throw new Error('useConsent deve ser usado dentro de ConsentProvider.');
  }
  return ctx;
}
