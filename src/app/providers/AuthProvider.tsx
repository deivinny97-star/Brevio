import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured } from '@/src/services/supabase/client';
import { getSupabaseEnvStatus, type SupabaseEnvStatus } from '@/src/services/supabase/env';
import { normalizeAppError } from '@/src/lib/errors';
import { readStoredConsent } from '@/src/services/privacy/consent';
import { APP_ROUTES } from '@/src/types/routes';
import type { SegmentSlug } from '@/src/types/domain';

export interface AuthResult {
  ok: boolean;
  error?: string;
  message?: string;
  requiresEmailConfirmation?: boolean;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  loading: boolean;
  authError: string | null;
  isPasswordRecovery: boolean;
  supabaseStatus: SupabaseEnvStatus;
  selectedSegmentSlug: SegmentSlug | null;
  setSelectedSegmentSlug: (slug: SegmentSlug) => void;
  clearAuthError: () => void;
  clearPasswordRecovery: () => void;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (fullName: string, email: string, password: string) => Promise<AuthResult>;
  sendPasswordReset: (email: string) => Promise<AuthResult>;
  updatePassword: (newPassword: string) => Promise<AuthResult>;
  signOut: () => Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const SEGMENT_DRAFT_KEY = 'brevio_selected_segment_draft';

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

export function AuthProvider({ children }: { children: ReactNode }) {
  const supabaseStatus = useMemo(() => getSupabaseEnvStatus(), []);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(() => isSupabaseConfigured());
  const [authError, setAuthError] = useState<string | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);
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

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      setSession(null);
      setLoading(false);
      return;
    }

    let mounted = true;
    let authEventReceived = false;

    const { data: listener } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      authEventReceived = true;

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      } else if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
      }

      if (isSessionValid(nextSession)) {
        setSession(nextSession);
        setAuthError(null);
      } else {
        setSession(null);
      }
      setLoading(false);
    });

    client.auth
      .getSession()
      .then(({ data, error }) => {
        if (!mounted || authEventReceived) {
          if (mounted) setLoading(false);
          return;
        }

        if (error) {
          setSession(null);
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
          setAuthError('Sua sessão expirou. Faça login novamente para continuar.');
          setLoading(false);
          return;
        }

        setSession(currentSession);
        setAuthError(null);
        setLoading(false);
      })
      .catch((error) => {
        if (!mounted || authEventReceived) {
          if (mounted) setLoading(false);
          return;
        }
        setSession(null);
        setAuthError(
          normalizeAppError(error, 'Não foi possível verificar sua sessão agora.').message
        );
        setLoading(false);
      });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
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

      setSession(data.session);
      setAuthError(null);
      return { ok: true };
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

      try {
        const emailRedirectTo = `${window.location.origin}${APP_ROUTES.login}`;
        const { data, error } = await client.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo,
            data: {
              full_name: fullName.trim(),
            },
          },
        });
        if (error) {
          return { ok: false, error: normalizeAppError(error).message };
        }

        // Com proteção contra enumeração, o Supabase retorna identities vazio quando o e-mail já existe
        if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          return {
            ok: false,
            error: 'Este e-mail já está cadastrado. Tente entrar ou recuperar sua senha.',
          };
        }

        if (isSessionValid(data?.session)) {
          setSession(data.session);
          setAuthError(null);
          return {
            ok: true,
            requiresEmailConfirmation: false,
            message: 'Conta criada e autenticada com sucesso.',
          };
        }

        return {
          ok: true,
          requiresEmailConfirmation: true,
          message: 'Conta criada. Verifique seu e-mail para confirmar o cadastro antes de entrar.',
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
      setSession(null);
      setIsPasswordRecovery(false);
      setAuthError(null);
      return { ok: true };
    }

    try {
      const { error } = await client.auth.signOut();
      // Sempre encerra o estado local para impedir permanência visual em áreas privadas
      setSession(null);
      setIsPasswordRecovery(false);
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
      setSession(null);
      setIsPasswordRecovery(false);
      const message = normalizeAppError(
        error,
        'Sua sessão local foi encerrada, mas houve falha ao confirmar o logout no servidor.'
      ).message;
      setAuthError(message);
      return { ok: false, error: message };
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      loading,
      authError,
      isPasswordRecovery,
      supabaseStatus,
      selectedSegmentSlug,
      setSelectedSegmentSlug,
      clearAuthError,
      clearPasswordRecovery,
      signIn,
      signUp,
      sendPasswordReset,
      updatePassword,
      signOut,
    }),
    [
      session,
      loading,
      authError,
      isPasswordRecovery,
      supabaseStatus,
      selectedSegmentSlug,
      setSelectedSegmentSlug,
      clearAuthError,
      clearPasswordRecovery,
      signIn,
      signUp,
      sendPasswordReset,
      updatePassword,
      signOut,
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
