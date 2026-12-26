import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/src/app/providers/AuthProvider';
import { ConsentProvider } from '@/src/app/providers/ConsentProvider';
import { ProtectedRoute } from '@/src/app/routes/ProtectedRoute';
import { useAuth } from '@/src/hooks/useAuth';
import { LoginPage } from './LoginPage';
import {
  enrollTotpFactor,
  getMfaStatus,
  isValidTotpCode,
  sanitizeTotpQrCodeSrc,
  unenrollMfaFactor,
  verifyTotpFactor,
} from '@/src/services/auth/mfaService';
import { APP_ROUTES } from '@/src/types/routes';

const mockGetSession = vi.fn();
const mockOnAuthStateChange = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockSignOut = vi.fn();
const mockGetAal = vi.fn();
const mockListFactors = vi.fn();
const mockEnroll = vi.fn();
const mockChallenge = vi.fn();
const mockVerify = vi.fn();
const mockUnenroll = vi.fn();

const mockClient = {
  auth: {
    getSession: mockGetSession,
    onAuthStateChange: mockOnAuthStateChange,
    signInWithPassword: mockSignInWithPassword,
    signOut: mockSignOut,
    mfa: {
      getAuthenticatorAssuranceLevel: mockGetAal,
      listFactors: mockListFactors,
      enroll: mockEnroll,
      challenge: mockChallenge,
      verify: mockVerify,
      unenroll: mockUnenroll,
    },
  },
};

vi.mock('@/src/services/supabase/client', () => ({
  getSupabaseClient: () => mockClient,
  isSupabaseConfigured: () => true,
}));

vi.mock('@/src/services/supabase/env', () => ({
  getSupabaseEnvStatus: () => ({ configured: true, missing: [], url: 'https://test.supabase.co' }),
}));

function buildSession(): Session {
  return {
    access_token: 'mock-access-token',
    refresh_token: 'mock-refresh-token',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: 'bearer',
    user: {
      id: '00000000-0000-0000-0000-000000000009',
      aud: 'authenticated',
      role: 'authenticated',
      email: 'admin@brevio.app',
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
    },
  } as Session;
}

describe('MFA (TOTP) e segurança de sessão (Etapa H3 — mocks locais)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
    mockSignOut.mockResolvedValue({ error: null });
  });

  it('valida estritamente código TOTP de 6 dígitos numéricos', () => {
    expect(isValidTotpCode('123456')).toBe(true);
    expect(isValidTotpCode(' 009911 ')).toBe(true);
    expect(isValidTotpCode('12345')).toBe(false);
    expect(isValidTotpCode('1234567')).toBe(false);
    expect(isValidTotpCode('12ab56')).toBe(false);
  });

  it('permite apenas data URI SVG para o QR code TOTP e bloqueia esquemas perigosos', () => {
    expect(sanitizeTotpQrCodeSrc('data:image/svg+xml;utf-8,<svg/>')).toBe(
      'data:image/svg+xml;utf-8,<svg/>'
    );
    expect(sanitizeTotpQrCodeSrc('javascript:alert(1)')).toBeNull();
    expect(sanitizeTotpQrCodeSrc('https://evil.example/qr.svg')).toBeNull();
    expect(sanitizeTotpQrCodeSrc('<svg onload=alert(1)>')).toBeNull();
  });

  it('rejeita código TOTP malformado antes de chamar desafio no Supabase', async () => {
    const res = await verifyTotpFactor('factor-1', '12ab');
    expect(res.ok).toBe(false);
    expect(mockChallenge).not.toHaveBeenCalled();
    expect(mockVerify).not.toHaveBeenCalled();
  });

  it('executa fluxo real challenge -> verify, enroll, listFactors e unenroll no Supabase Auth', async () => {
    mockEnroll.mockResolvedValue({
      data: {
        id: 'factor-new',
        totp: {
          qr_code: 'data:image/svg+xml;utf-8,<svg></svg>',
          secret: 'BASE32SECRET',
          uri: 'otpauth://totp/BREVIO:admin@brevio.app',
        },
      },
      error: null,
    });
    mockChallenge.mockResolvedValue({ data: { id: 'challenge-1' }, error: null });
    mockVerify.mockResolvedValue({ data: {}, error: null });
    mockGetAal.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal2' }, error: null });
    mockListFactors.mockResolvedValue({
      data: {
        all: [
          {
            id: 'factor-new',
            friendly_name: 'Celular',
            factor_type: 'totp',
            status: 'verified',
            created_at: new Date().toISOString(),
          },
        ],
      },
      error: null,
    });
    mockUnenroll.mockResolvedValue({ data: { id: 'factor-new' }, error: null });

    const enrollRes = await enrollTotpFactor('Celular');
    expect(enrollRes.ok).toBe(true);
    expect(enrollRes.data?.secret).toBe('BASE32SECRET');

    const statusRes = await getMfaStatus();
    expect(statusRes.ok).toBe(true);
    expect(statusRes.data?.requiresChallenge).toBe(true);
    expect(statusRes.data?.verifiedFactors).toHaveLength(1);

    const verifyRes = await verifyTotpFactor('factor-new', '654321');
    expect(verifyRes.ok).toBe(true);
    expect(mockChallenge).toHaveBeenCalledWith({ factorId: 'factor-new' });
    expect(mockVerify).toHaveBeenCalledWith({
      factorId: 'factor-new',
      challengeId: 'challenge-1',
      code: '654321',
    });

    const unenrollRes = await unenrollMfaFactor('factor-new');
    expect(unenrollRes.ok).toBe(true);
  });

  it('bloqueia acesso a rotas privadas (fail closed) quando sessão está em aal1 mas exige aal2', async () => {
    const session = buildSession();
    mockGetSession.mockResolvedValue({ data: { session }, error: null });
    mockGetAal.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal2' }, error: null });
    mockListFactors.mockResolvedValue({
      data: {
        all: [
          {
            id: 'factor-1',
            friendly_name: 'Autenticador',
            factor_type: 'totp',
            status: 'verified',
            created_at: new Date().toISOString(),
          },
        ],
      },
      error: null,
    });

    render(
      <MemoryRouter initialEntries={[APP_ROUTES.dashboard]}>
        <ConsentProvider>
          <AuthProvider>
            <Routes>
              <Route path={APP_ROUTES.login} element={<LoginPage />} />
              <Route
                path={APP_ROUTES.dashboard}
                element={
                  <ProtectedRoute>
                    <div>Área Privada</div>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </AuthProvider>
        </ConsentProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Verificação em duas etapas')).toBeTruthy();
    });
    expect(screen.queryByText('Área Privada')).toBeNull();

    // Conclui desafio MFA real (mock retornando aal2 após verificação)
    mockChallenge.mockResolvedValue({ data: { id: 'ch-1' }, error: null });
    mockVerify.mockResolvedValue({ data: {}, error: null });
    mockGetAal.mockResolvedValue({ data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null });

    const codeInput = screen.getByLabelText(/Código do autenticador/i);
    fireEvent.change(codeInput, { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirmar código/i }));

    await waitFor(() => {
      expect(screen.getByText('Área Privada')).toBeTruthy();
    });
  });

  it('não chama getAuthenticatorAssuranceLevel sincronamente dentro de onAuthStateChange', async () => {
    let listenerCb!: (event: AuthChangeEvent, session: Session | null) => void;
    mockOnAuthStateChange.mockImplementation((cb) => {
      listenerCb = cb;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    mockGetAal.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal2' }, error: null });

    function Inspector() {
      const { loading, mfaRequired, mfaAssuranceLevel, user } = useAuth();
      return (
        <div data-testid="auth-state">
          {String(loading)}|{user?.email ?? 'none'}|{String(mfaRequired)}|{mfaAssuranceLevel ?? 'null'}
        </div>
      );
    }

    render(
      <ConsentProvider>
        <AuthProvider>
          <Inspector />
        </AuthProvider>
      </ConsentProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-state').textContent).toBe('false|none|false|null');
    });

    mockGetAal.mockClear();
    act(() => {
      listenerCb('SIGNED_IN', buildSession());
    });
    // Dentro do callback síncrono não pode haver chamada à API MFA do Supabase.
    expect(mockGetAal).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(mockGetAal).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('auth-state').textContent).toBe('false|admin@brevio.app|true|aal1');
    });
  });

  it('descarta resposta MFA obsoleta entre eventos consecutivos e preserva PASSWORD_RECOVERY/SIGNED_OUT', async () => {
    let listenerCb!: (event: AuthChangeEvent, session: Session | null) => void;
    mockOnAuthStateChange.mockImplementation((cb) => {
      listenerCb = cb;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    mockGetSession.mockReturnValue(new Promise(() => undefined));

    const resolvers: Array<(v: { data: { currentLevel: 'aal1' | 'aal2'; nextLevel: 'aal2' }; error: null }) => void> = [];
    mockGetAal.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvers.push(resolve);
        })
    );

    function Inspector() {
      const { loading, mfaRequired, mfaAssuranceLevel, isPasswordRecovery, user } = useAuth();
      return (
        <div data-testid="auth-state">
          {String(loading)}|{user?.email ?? 'none'}|{String(mfaRequired)}|{mfaAssuranceLevel ?? 'null'}|{String(isPasswordRecovery)}
        </div>
      );
    }

    render(
      <ConsentProvider>
        <AuthProvider>
          <Inspector />
        </AuthProvider>
      </ConsentProvider>
    );

    act(() => {
      listenerCb('SIGNED_IN', buildSession());
    });
    // Aguarda primeiro setTimeout(0) disparar primeira consulta MFA (lenta)
    await waitFor(() => {
      expect(resolvers.length).toBe(1);
    });

    // Evento mais recente TOKEN_REFRESHED dispara nova consulta MFA
    act(() => {
      listenerCb('TOKEN_REFRESHED', buildSession());
    });
    await waitFor(() => {
      expect(resolvers.length).toBe(2);
    });

    // Evento mais recente resolve como aal2; depois o antigo resolve como aal1 (deve ser descartado!)
    act(() => {
      resolvers[1]({ data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null });
    });
    await waitFor(() => {
      expect(screen.getByTestId('auth-state').textContent).toBe('false|admin@brevio.app|false|aal2|false');
    });
    act(() => {
      resolvers[0]({ data: { currentLevel: 'aal1', nextLevel: 'aal2' }, error: null });
    });
    await waitFor(() => {
      expect(screen.getByTestId('auth-state').textContent).toBe('false|admin@brevio.app|false|aal2|false');
    });

    // PASSWORD_RECOVERY marca flag e SIGNED_OUT limpa tudo (inclusive loading=false)
    act(() => {
      listenerCb('PASSWORD_RECOVERY', buildSession());
    });
    expect(screen.getByTestId('auth-state').textContent).toContain('|true');

    act(() => {
      listenerCb('SIGNED_OUT', null);
    });
    expect(screen.getByTestId('auth-state').textContent).toBe('false|none|false|null|false');
  });

  it('trata rejeição de getAuthenticatorAssuranceLevel e desmonta com timer pendente sem atualizar estado', async () => {
    let listenerCb!: (event: AuthChangeEvent, session: Session | null) => void;
    mockOnAuthStateChange.mockImplementation((cb) => {
      listenerCb = cb;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    mockGetAal.mockRejectedValueOnce(new Error('network failure'));

    function Inspector() {
      const { loading, user, mfaRequired } = useAuth();
      return (
        <div data-testid="auth-state">
          {String(loading)}|{user?.email ?? 'none'}|{String(mfaRequired)}
        </div>
      );
    }

    const { unmount } = render(
      <ConsentProvider>
        <AuthProvider>
          <Inspector />
        </AuthProvider>
      </ConsentProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-state').textContent).toBe('false|none|false');
    });

    act(() => {
      listenerCb('SIGNED_IN', buildSession());
    });
    await waitFor(() => {
      expect(mockGetAal).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('auth-state').textContent).toBe('false|admin@brevio.app|false');
    });

    // Dispara novo evento e desmonta antes do timer executar
    mockGetAal.mockClear();
    act(() => {
      listenerCb('TOKEN_REFRESHED', buildSession());
    });
    unmount();

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(mockGetAal).not.toHaveBeenCalled();
  });
});
