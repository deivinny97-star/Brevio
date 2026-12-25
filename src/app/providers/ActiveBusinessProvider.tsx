import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuthContext } from './AuthProvider';
import { listUserBusinesses } from '@/src/services/businesses/businessesService';
import { getSegmentBySlug } from '@/src/segments/registry';
import { getBusinessPermissions, type BusinessPermissions } from '@/src/lib/permissions';
import type { BusinessRecord, BusinessRole, SegmentDefinition } from '@/src/types/domain';

const ACTIVE_BUSINESS_STORAGE_PREFIX = 'brevio_active_business_v1:';

function readStoredBusinessId(userId: string): string | null {
  try {
    return window.sessionStorage.getItem(`${ACTIVE_BUSINESS_STORAGE_PREFIX}${userId}`);
  } catch {
    return null;
  }
}

function writeStoredBusinessId(userId: string, businessId: string | null): void {
  try {
    const key = `${ACTIVE_BUSINESS_STORAGE_PREFIX}${userId}`;
    if (businessId) {
      window.sessionStorage.setItem(key, businessId);
    } else {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}

function clearAllStoredBusinessIds(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const key = window.sessionStorage.key(i);
      if (key && key.startsWith(ACTIVE_BUSINESS_STORAGE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

function pickInitialBusinessId(
  items: BusinessRecord[],
  preferredId: string | null
): string | null {
  if (items.length === 0) return null;
  if (preferredId && items.some((item) => item.id === preferredId)) {
    return preferredId;
  }
  const firstActive = items.find((item) => item.isActive);
  return (firstActive ?? items[0]).id;
}

export interface ActiveBusinessContextValue {
  businesses: BusinessRecord[];
  activeBusiness: BusinessRecord | null;
  activeSegment: SegmentDefinition | null;
  activeRole: BusinessRole | null;
  permissions: BusinessPermissions;
  loading: boolean;
  error: string | null;
  hasLoaded: boolean;
  isEmpty: boolean;
  switchVersion: number;
  refreshBusinesses: () => Promise<void>;
  switchBusiness: (businessId: string) => boolean;
  applyBusinessUpdate: (record: BusinessRecord, options?: { setActive?: boolean }) => void;
}

const ActiveBusinessContext = createContext<ActiveBusinessContextValue | null>(null);

export function ActiveBusinessProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading, supabaseStatus } = useAuthContext();
  const userId = user?.id ?? null;

  const [businesses, setBusinesses] = useState<BusinessRecord[]>([]);
  const [activeBusinessId, setActiveBusinessId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [hasLoaded, setHasLoaded] = useState<boolean>(false);
  const [switchVersion, setSwitchVersion] = useState<number>(0);

  const requestSeqRef = useRef(0);
  const previousUserIdRef = useRef<string | null>(null);

  const loadForUser = useCallback(
    async (targetUserId: string) => {
      const requestId = ++requestSeqRef.current;

      if (!supabaseStatus.configured) {
        setBusinesses([]);
        setActiveBusinessId(null);
        setLoading(false);
        setError(null);
        setHasLoaded(true);
        return;
      }

      setLoading(true);
      setError(null);

      const result = await listUserBusinesses(targetUserId);

      // Descarta resposta obsoleta se o usuário mudou ou houve nova requisição
      if (requestId !== requestSeqRef.current) {
        return;
      }

      if (!result.ok || !result.data) {
        setBusinesses([]);
        setActiveBusinessId(null);
        setError(result.error ?? 'Não foi possível carregar seus estabelecimentos.');
        setLoading(false);
        setHasLoaded(true);
        return;
      }

      const items = result.data;
      const storedId = readStoredBusinessId(targetUserId);
      const nextId = pickInitialBusinessId(items, storedId);

      setBusinesses(items);
      setActiveBusinessId((prevId) => {
        if (prevId !== nextId) {
          setSwitchVersion((v) => v + 1);
        }
        return nextId;
      });
      writeStoredBusinessId(targetUserId, nextId);
      setError(null);
      setLoading(false);
      setHasLoaded(true);
    },
    [supabaseStatus.configured]
  );

  useEffect(() => {
    if (authLoading) {
      return;
    }

    if (!userId) {
      requestSeqRef.current += 1;
      clearAllStoredBusinessIds();
      setBusinesses([]);
      setActiveBusinessId(null);
      setError(null);
      setLoading(false);
      setHasLoaded(false);
      setSwitchVersion((v) => v + 1);
      previousUserIdRef.current = null;
      return;
    }

    // Troca de usuário limpa imediatamente qualquer dado residual do usuário anterior
    if (previousUserIdRef.current && previousUserIdRef.current !== userId) {
      clearAllStoredBusinessIds();
      setBusinesses([]);
      setActiveBusinessId(null);
      setSwitchVersion((v) => v + 1);
    }
    previousUserIdRef.current = userId;

    void loadForUser(userId);
  }, [authLoading, userId, loadForUser]);

  const refreshBusinesses = useCallback(async () => {
    if (!userId) {
      setBusinesses([]);
      setActiveBusinessId(null);
      setHasLoaded(false);
      return;
    }
    await loadForUser(userId);
  }, [userId, loadForUser]);

  /**
   * Seleciona um estabelecimento APENAS se ele estiver na lista autorizada do usuário.
   * ATENÇÃO: esta seleção é apenas contexto de navegação — toda operação no servidor
   * continua validando autorização via RLS.
   */
  const switchBusiness = useCallback(
    (businessId: string): boolean => {
      if (!userId) return false;
      const authorized = businesses.find((item) => item.id === businessId);
      if (!authorized) {
        return false;
      }
      if (activeBusinessId !== authorized.id) {
        setActiveBusinessId(authorized.id);
        writeStoredBusinessId(userId, authorized.id);
        setSwitchVersion((v) => v + 1);
      }
      return true;
    },
    [userId, businesses, activeBusinessId]
  );

  const applyBusinessUpdate = useCallback(
    (record: BusinessRecord, options?: { setActive?: boolean }) => {
      setBusinesses((prev) => {
        const exists = prev.some((item) => item.id === record.id);
        const next = exists
          ? prev.map((item) => (item.id === record.id ? record : item))
          : [...prev, record];
        return next.sort((a, b) => {
          if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
          return a.name.localeCompare(b.name, 'pt-BR');
        });
      });

      if (options?.setActive && userId) {
        setActiveBusinessId(record.id);
        writeStoredBusinessId(userId, record.id);
        setSwitchVersion((v) => v + 1);
      }
    },
    [userId]
  );

  const activeBusiness = useMemo(
    () => (activeBusinessId ? (businesses.find((item) => item.id === activeBusinessId) ?? null) : null),
    [businesses, activeBusinessId]
  );

  const activeSegment = useMemo(
    () => (activeBusiness ? (getSegmentBySlug(activeBusiness.segmentSlug) ?? null) : null),
    [activeBusiness]
  );

  const activeRole = activeBusiness?.role ?? null;
  const permissions = useMemo(() => getBusinessPermissions(activeRole), [activeRole]);
  const isEmpty = hasLoaded && !loading && !error && businesses.length === 0;

  const value = useMemo<ActiveBusinessContextValue>(
    () => ({
      businesses,
      activeBusiness,
      activeSegment,
      activeRole,
      permissions,
      loading,
      error,
      hasLoaded,
      isEmpty,
      switchVersion,
      refreshBusinesses,
      switchBusiness,
      applyBusinessUpdate,
    }),
    [
      businesses,
      activeBusiness,
      activeSegment,
      activeRole,
      permissions,
      loading,
      error,
      hasLoaded,
      isEmpty,
      switchVersion,
      refreshBusinesses,
      switchBusiness,
      applyBusinessUpdate,
    ]
  );

  return (
    <ActiveBusinessContext.Provider value={value}>{children}</ActiveBusinessContext.Provider>
  );
}

export function useActiveBusinessContext(): ActiveBusinessContextValue {
  const ctx = useContext(ActiveBusinessContext);
  if (!ctx) {
    throw new Error('useActiveBusinessContext deve ser usado dentro de ActiveBusinessProvider.');
  }
  return ctx;
}
