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
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured } from '@/src/services/supabase/client';
import { getSupabaseEnvStatus, type SupabaseEnvStatus } from '@/src/services/supabase/env';
import { normalizeAppError } from '@/src/lib/errors';
import { isValidEmail } from '@/src/lib/validation';
import { readStoredConsent } from '@/src/services/privacy/consent';
import { APP_ROUTES } from '@/src/types/routes';
import type { SegmentSlug } from '@/src/types/domain';

export interface AuthResult {
  ok: boolean;
  error?: string;
  message?: string;
  requiresEmailConfirmation?: boolean;
  requiresMfa?: boolean;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  loading: boolean;
  authError: string | null;
  isPasswordRecovery: boolean;
  mfaRequired: boolean;
  mfaAssuranceLevel: 'aal1' | 'aal2' | null;
  supabaseStatus: SupabaseEnvStatus;
  selectedSegmentSlug: SegmentSlug | null;
  setSelectedSegmentSlug: (slug: SegmentSlug) => void;
  clearAuthError: () => void;
  clearPasswordRecovery: () => void;
  refreshMfaState: () => Promise<boolean>;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (fullName: string, email: string, password: string) => Promise<AuthResult>;
  sendPasswordReset: (email: string) => Promise<AuthResult>;
  updatePassword: (newPassword: string) => Promise<AuthResult>;
  signOut: () => Promise<AuthResult>;
  signOutOtherSessions: () => Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const SEGMENT_DRAFT_KEY = 'brevio_selected_segment_draft';

const GENERIC_SIGNUP_CONFIRMATION_MESSAGE =
  'Se este e-mail puder ser cadastrado, enviaremos um link de confirmação. Caso já possua conta, acesse a opção de entrar ou recuperar senha.';

function isExistingAccountSignUpError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error && typeof error.code === 'string' ? error.code.toLowerCase() : '';
  const message =
    'message' in error && typeof error.message === 'string' ? error.message.toLowerCase() : '';
  return (
    code === 'user_already_exists' ||
    code === 'email_exists' ||
    message.includes('already registered') ||
    message.includes('already been registered')
  );
}

function isSessionValid(candidate: Session | null | undefined): candidate is Session {
  if (!candidate || !candidate.user) {
    return false;
  }
  if (typeof candidate.expires_at === 'number') {
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (candidate.expires_at <= nowSeconds) {
      return false;
    }
  }
  return true;
}

async function resolveMfaRequirement(
  client: ReturnType<typeof getSupabaseClient>
): Promise<{ requiresMfa: boolean; currentLevel: 'aal1' | 'aal2' | null }> {
  if (!client || !client.auth.mfa || typeof client.auth.mfa.getAuthenticatorAssuranceLevel !== 'function') {
    return { requiresMfa: false, currentLevel: null };
  }
  try {
    const { data, error } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !data) {
      return { requiresMfa: false, currentLevel: null };
    }
    const currentLevel = (data.currentLevel ?? null) as 'aal1' | 'aal2' | null;
    const nextLevel = (data.nextLevel ?? null) as 'aal1' | 'aal2' | null;
    return {
      requiresMfa: nextLevel === 'aal2' && currentLevel !== 'aal2',
      currentLevel,
    };
  } catch {
    return { requiresMfa: false, currentLevel: null };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const supabaseStatus = useMemo(() => getSupabaseEnvStatus(), []);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(() => isSupabaseConfigured());
  const [authError, setAuthError] = useState<string | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);
  const [mfaRequired, setMfaRequired] = useState<boolean>(false);
  const [mfaAssuranceLevel, setMfaAssuranceLevel] = useState<'aal1' | 'aal2' | null>(null);
  const [selectedSegmentSlug, setSelectedSegmentSlugState] = useState<SegmentSlug | null>(() => {
    try {
      const consent = readStoredConsent();
      if (!consent?.functional) return null;
      const saved = window.localStorage.getItem(SEGMENT_DRAFT_KEY);
      return saved ? (saved as SegmentSlug) : null;
    } catch {
      return null;
    }
  });

  const mountedRef = useRef(true);
  const authSequenceRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    const client = getSupabaseClient();
    if (!client) {
      setSession(null);
      setMfaRequired(false);
      setMfaAssuranceLevel(null);
      setLoading(false);
      return () => {
        mountedRef.current = false;
      };
    }

    let mounted = true;
    let authEventReceived = false;
    let pendingMfaTimer: number | null = null;

    const clearPendingMfaTimer = () => {
      if (pendingMfaTimer !== null) {
        window.clearTimeout(pendingMfaTimer);
        pendingMfaTimer = null;
      }
    };

    const isCurrentRequest = (requestId: number) =>
      mounted && mountedRef.current && requestId === authSequenceRef.current;

    const applySessionMfaState = async (activeSession: Session | null, requestId: number) => {
      if (!activeSession) {
        if (!isCurrentRequest(requestId)) return;
        setMfaRequired(false);
        setMfaAssuranceLevel(null);
        return;
      }
      const mfa = await resolveMfaRequirement(client);
      if (!isCurrentRequest(requestId)) return;
      setMfaRequired(mfa.requiresMfa);
      setMfaAssuranceLevel(mfa.currentLevel);
    };

    // Agenda chamadas à API do Supabase fora do callback síncrono de onAuthStateChange
    // para evitar deadlock com o lock interno do Supabase Auth (GoTrueClient).
    const scheduleMfaCheck = (activeSession: Session, requestId: number) => {
      clearPendingMfaTimer();
      pendingMfaTimer = window.setTimeout(() => {
        pendingMfaTimer = null;
        if (!isCurrentRequest(requestId)) return;
        void applySessionMfaState(activeSession, requestId)
          .catch(() => {
            if (!isCurrentRequest(requestId)) return;
            setMfaRequired(false);
            setMfaAssuranceLevel(null);
          })
          .finally(() => {
            if (isCurrentRequest(requestId)) {
              setLoading(false);
            }
          });
      }, 0);
    };

    const { data: listener } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted || !mountedRef.current) return;
      authEventReceived = true;
      const requestId = ++authSequenceRef.current;
      clearPendingMfaTimer();

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      } else if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
      }

      if (isSessionValid(nextSession)) {
        setSession(nextSession);
        setAuthError(null);
        scheduleMfaCheck(nextSession, requestId);
      } else {
        setSession(null);
        setMfaRequired(false);
        setMfaAssuranceLevel(null);
        setLoading(false);
      }
    });

    // Sincronização explícita entre abas: se outra aba encerrar a sessão
    // ou remover a chave de autenticação do localStorage, revalida imediatamente.
    const handleStorageChange = (event: StorageEvent) => {
      if (!mounted || !mountedRef.current) return;
      if (event.key && !event.key.includes('auth-token') && !event.key.startsWith('sb-')) {
        return;
      }
      const snapshotSeq = authSequenceRef.current;
      void client.auth
        .getSession()
        .then(({ data }) => {
          if (!isCurrentRequest(snapshotSeq)) return;
          const nextRequestId = ++authSequenceRef.current;
          clearPendingMfaTimer();
          const candidate = data?.session ?? null;
          if (isSessionValid(candidate)) {
            setSession(candidate);
            scheduleMfaCheck(candidate, nextRequestId);
          } else {
            setSession(null);
            setMfaRequired(false);
            setMfaAssuranceLevel(null);
            setLoading(false);
          }
        })
        .catch(() => {
          // Mantém o estado atual se a revalidação entre abas falhar por erro transitório.
        });
    };
    window.addEventListener('storage', handleStorageChange);

    const initSnapshotSeq = authSequenceRef.current;
    client.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (!mounted || !mountedRef.current || authEventReceived || initSnapshotSeq !== authSequenceRef.current) {
          if (mounted && mountedRef.current && pendingMfaTimer === null) {
            setLoading(false);
          }
          return;
        }

        const requestId = ++authSequenceRef.current;

        if (error) {
          setSession(null);
          setMfaRequired(false);
          setMfaAssuranceLevel(null);
          setAuthError(
            normalizeAppError(error, 'Não foi possível validar sua sessão. Faça login novamente.')
              .message
          );
          setLoading(false);
          return;
        }

        const currentSession = data?.session ?? null;
        if (currentSession && !isSessionValid(currentSession)) {
          setSession(null);
          setMfaRequired(false);
          setMfaAssuranceLevel(null);
          setAuthError('Sua sessão expirou. Faça login novamente para continuar.');
          setLoading(false);
          return;
        }

        setSession(currentSession);
        setAuthError(null);
        await applySessionMfaState(currentSession, requestId);
        if (isCurrentRequest(requestId)) {
          setLoading(false);
        }
      })
      .catch((error) => {
        if (!mounted || !mountedRef.current || authEventReceived || initSnapshotSeq !== authSequenceRef.current) {
          if (mounted && mountedRef.current && pendingMfaTimer === null) {
            setLoading(false);
          }
          return;
        }
        ++authSequenceRef.current;
        setSession(null);
        setMfaRequired(false);
        setMfaAssuranceLevel(null);
        setAuthError(
          normalizeAppError(error, 'Não foi possível verificar sua sessão agora.').message
        );
        setLoading(false);
      });

    return () => {
      mounted = false;
      mountedRef.current = false;
      clearPendingMfaTimer();
      authSequenceRef.current += 1;
      window.removeEventListener('storage', handleStorageChange);
      listener.subscription.unsubscribe();
    };
  }, []);

  const refreshMfaState = useCallback(async (): Promise<boolean> => {
    const client = getSupabaseClient();
    const requestId = ++authSequenceRef.current;
    if (!client) {
      if (mountedRef.current && requestId === authSequenceRef.current) {
        setMfaRequired(false);
        setMfaAssuranceLevel(null);
      }
      return false;
    }
    const mfa = await resolveMfaRequirement(client);
    if (mountedRef.current && requestId === authSequenceRef.current) {
      setMfaRequired(mfa.requiresMfa);
      setMfaAssuranceLevel(mfa.currentLevel);
    }
    return mfa.requiresMfa;
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const clearPasswordRecovery = useCallback(() => {
    setIsPasswordRecovery(false);
  }, []);

  const setSelectedSegmentSlug = useCallback((slug: SegmentSlug) => {
    setSelectedSegmentSlugState(slug);
    try {
      const consent = readStoredConsent();
      if (consent?.functional) {
        window.localStorage.setItem(SEGMENT_DRAFT_KEY, slug);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    const client = getSupabaseClient();
    if (!client) {
      return {
        ok: false,
        error:
          'Autenticação aguardando configuração das variáveis públicas do Supabase (VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY).',
      };
    }

    const normalizedEmail = email.trim();
    if (!normalizedEmail || !password) {
      return { ok: false, error: 'Informe e-mail e senha para entrar.' };
    }

    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (error) {
        return { ok: false, error: normalizeAppError(error).message };
      }

      if (!isSessionValid(data?.session)) {
        return {
          ok: false,
          error: 'Não foi possível iniciar uma sessão válida. Tente novamente.',
        };
      }

      const requestId = ++authSequenceRef.current;
      const mfa = await resolveMfaRequirement(client);
      if (mountedRef.current && requestId === authSequenceRef.current) {
        setSession(data.session);
        setMfaRequired(mfa.requiresMfa);
        setMfaAssuranceLevel(mfa.currentLevel);
        setAuthError(null);
        setLoading(false);
      }
      return { ok: true, requiresMfa: mfa.requiresMfa };
    } catch (error) {
      return { ok: false, error: normalizeAppError(error).message };
    }
  }, []);

  const signUp = useCallback(
    async (fullName: string, email: string, password: string): Promise<AuthResult> => {
      const client = getSupabaseClient();
      if (!client) {
        return {
          ok: false,
          error:
            'Cadastro aguardando configuração das variáveis públicas do Supabase (VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY).',
        };
      }

      const normalizedEmail = email.trim();
      if (!isValidEmail(normalizedEmail)) {
        return { ok: false, error: 'Informe um endereço de e-mail válido.' };
      }

      try {
        const emailRedirectTo = `${window.location.origin}${APP_ROUTES.login}`;
        const { data, error } = await client.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            emailRedirectTo,
            data: {
              full_name: fullName.trim(),
            },
          },
        });
        if (error) {
          // Resposta indistinguível para evitar enumeração de e-mails já cadastrados
          if (isExistingAccountSignUpError(error)) {
            return {
              ok: true,
              requiresEmailConfirmation: true,
              message: GENERIC_SIGNUP_CONFIRMATION_MESSAGE,
            };
          }
          return { ok: false, error: normalizeAppError(error).message };
        }

        // Com proteção contra enumeração, o Supabase retorna identities vazio quando o e-mail já existe
        if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          return {
            ok: true,
            requiresEmailConfirmation: true,
            message: GENERIC_SIGNUP_CONFIRMATION_MESSAGE,
          };
        }

        if (isSessionValid(data?.session)) {
          ++authSequenceRef.current;
          setSession(data.session);
          setMfaRequired(false);
          setMfaAssuranceLevel('aal1');
          setAuthError(null);
          setLoading(false);
          return {
            ok: true,
            requiresEmailConfirmation: false,
            message: 'Conta criada e autenticada com sucesso.',
          };
        }

        return {
          ok: true,
          requiresEmailConfirmation: true,
          message: GENERIC_SIGNUP_CONFIRMATION_MESSAGE,
        };
      } catch (error) {
        return { ok: false, error: normalizeAppError(error).message };
      }
    },
    []
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<AuthResult> => {
    const client = getSupabaseClient();
    if (!client) {
      return {
        ok: false,
        error:
          'Recuperação de senha aguardando configuração das variáveis públicas do Supabase (VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY).',
      };
    }

    try {
      const redirectTo = `${window.location.origin}${APP_ROUTES.resetPassword}`;
      const { error } = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo });
      if (error) {
        return { ok: false, error: normalizeAppError(error).message };
      }
      return {
        ok: true,
        message: 'Se o e-mail estiver cadastrado, enviaremos um link seguro para redefinir sua senha.',
      };
    } catch (error) {
      return { ok: false, error: normalizeAppError(error).message };
    }
  }, []);

  const updatePassword = useCallback(async (newPassword: string): Promise<AuthResult> => {
    const client = getSupabaseClient();
    if (!client) {
      return {
        ok: false,
        error:
          'Redefinição de senha aguardando configuração das variáveis públicas do Supabase (VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY).',
      };
    }

    try {
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) {
        return {
          ok: false,
          error: normalizeAppError(error, 'Não foi possível atualizar sua senha agora.').message,
        };
      }
      setIsPasswordRecovery(false);
      setAuthError(null);
      return { ok: true, message: 'Sua senha foi atualizada com sucesso.' };
    } catch (error) {
      return {
        ok: false,
        error: normalizeAppError(error, 'Não foi possível atualizar sua senha agora.').message,
      };
    }
  }, []);

  const signOut = useCallback(async (): Promise<AuthResult> => {
    const client = getSupabaseClient();
    if (!client) {
      ++authSequenceRef.current;
      setSession(null);
      setMfaRequired(false);
      setMfaAssuranceLevel(null);
      setIsPasswordRecovery(false);
      setAuthError(null);
      setLoading(false);
      return { ok: true };
    }

    try {
      const { error } = await client.auth.signOut();
      // Sempre encerra o estado local para impedir permanência visual em áreas privadas
      ++authSequenceRef.current;
      setSession(null);
      setMfaRequired(false);
      setMfaAssuranceLevel(null);
      setIsPasswordRecovery(false);
      setLoading(false);
      if (error) {
        const message = normalizeAppError(
          error,
          'Sua sessão local foi encerrada, mas houve falha ao confirmar o logout no servidor.'
        ).message;
        setAuthError(message);
        return { ok: false, error: message };
      }
      setAuthError(null);
      return { ok: true };
    } catch (error) {
      ++authSequenceRef.current;
      setSession(null);
      setMfaRequired(false);
      setMfaAssuranceLevel(null);
      setIsPasswordRecovery(false);
      setLoading(false);
      const message = normalizeAppError(
        error,
        'Sua sessão local foi encerrada, mas houve falha ao confirmar o logout no servidor.'
      ).message;
      setAuthError(message);
      return { ok: false, error: message };
    }
  }, []);

  const signOutOtherSessions = useCallback(async (): Promise<AuthResult> => {
    const client = getSupabaseClient();
    if (!client) {
      return {
        ok: false,
        error: 'Encerramento de outras sessões indisponível sem conexão ativa com o Supabase Auth.',
      };
    }

    try {
      const { error } = await client.auth.signOut({ scope: 'others' });
      if (error) {
        return {
          ok: false,
          error: normalizeAppError(error, 'Não foi possível encerrar as outras sessões agora.').message,
        };
      }
      return {
        ok: true,
        message: 'As outras sessões conectadas à sua conta foram encerradas.',
      };
    } catch (error) {
      return {
        ok: false,
        error: normalizeAppError(error, 'Não foi possível encerrar as outras sessões agora.').message,
      };
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      loading,
      authError,
      isPasswordRecovery,
      mfaRequired,
      mfaAssuranceLevel,
      supabaseStatus,
      selectedSegmentSlug,
      setSelectedSegmentSlug,
      clearAuthError,
      clearPasswordRecovery,
      refreshMfaState,
      signIn,
      signUp,
      sendPasswordReset,
      updatePassword,
      signOut,
      signOutOtherSessions,
    }),
    [
      session,
      loading,
      authError,
      isPasswordRecovery,
      mfaRequired,
      mfaAssuranceLevel,
      supabaseStatus,
      selectedSegmentSlug,
      setSelectedSegmentSlug,
      clearAuthError,
      clearPasswordRecovery,
      refreshMfaState,
      signIn,
      signUp,
      sendPasswordReset,
      updatePassword,
      signOut,
      signOutOtherSessions,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthContext(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuthContext deve ser usado dentro de AuthProvider.');
  }
  return ctx;
}
