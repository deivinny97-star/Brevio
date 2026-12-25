import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/src/app/providers/AuthProvider';
import { ProtectedRoute } from './ProtectedRoute';
import { LoginPage } from '@/src/modules/auth/LoginPage';
import { useAuth } from '@/src/hooks/useAuth';
import { APP_ROUTES } from '@/src/types/routes';

const mockGetSession = vi.fn();
const mockOnAuthStateChange = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockSignOut = vi.fn();
const mockUnsubscribe = vi.fn();

const mockClient = {
  auth: {
    getSession: mockGetSession,
    onAuthStateChange: mockOnAuthStateChange,
    signInWithPassword: mockSignInWithPassword,
    signUp: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    updateUser: vi.fn(),
    signOut: mockSignOut,
  },
};

vi.mock('@/src/services/supabase/client', () => ({
  getSupabaseClient: () => mockClient,
  isSupabaseConfigured: () => true,
}));

vi.mock('@/src/services/supabase/env', () => ({
  getSupabaseEnvStatus: () => ({ configured: true, missing: [], url: 'https://test.supabase.co' }),
}));

function buildValidSession(email = 'gestor@brevio.app'): Session {
  return {
    access_token: 'mock-access-token',
    refresh_token: 'mock-refresh-token',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: 'bearer',
    user: {
      id: '00000000-0000-0000-0000-000000000001',
      aud: 'authenticated',
      role: 'authenticated',
      email,
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
    },
  } as Session;
}

function LocationProbe() {
  const location = useLocation();
  const state = (location.state as { from?: string } | null) ?? null;
  return (
    <div data-testid="location-probe">
      {location.pathname}
      {location.search}|{state?.from ?? ''}
    </div>
  );
}

function PrivateFixture({ label }: { label: string }) {
  const { signOut } = useAuth();
  return (
    <div>
      <h1>{label}</h1>
      <button type="button" onClick={() => void signOut()}>
        Encerrar sessão teste
      </button>
    </div>
  );
}

function renderTestApp(initialEntries: Array<string | { pathname: string; search?: string; state?: unknown }>) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route path={APP_ROUTES.home} element={<div>Início público</div>} />
          <Route
            path={APP_ROUTES.login}
            element={
              <>
                <LocationProbe />
                <LoginPage />
              </>
            }
          />
          <Route
            path={APP_ROUTES.dashboard}
            element={
              <ProtectedRoute>
                <PrivateFixture label="Painel privado" />
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.settings}
            element={
              <ProtectedRoute>
                <PrivateFixture label="Configurações privadas" />
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.onboardingSegment}
            element={
              <ProtectedRoute>
                <PrivateFixture label="Seleção de segmento privada" />
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.onboardingBusiness}
            element={
              <ProtectedRoute>
                <PrivateFixture label="Estabelecimento privado" />
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('ProtectedRoute (testes unitários com Supabase simulado)', () => {
  beforeEach(() => {
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: mockUnsubscribe } },
    });
  });

  it.each([
    [APP_ROUTES.dashboard, 'Painel privado'],
    [APP_ROUTES.settings, 'Configurações privadas'],
    [APP_ROUTES.onboardingSegment, 'Seleção de segmento privada'],
    [APP_ROUTES.onboardingBusiness, 'Estabelecimento privado'],
  ])('redireciona usuário não autenticado de %s para /entrar preservando destino', async (route, privateHeading) => {
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });

    renderTestApp([route]);

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent(`${APP_ROUTES.login}|${route}`);
    });
    expect(screen.queryByText(privateHeading)).not.toBeInTheDocument();
  });

  it('exibe carregamento sem renderizar conteúdo protegido enquanto a sessão é verificada', async () => {
    let resolveSession!: (val: { data: { session: Session | null }; error: null }) => void;
    mockGetSession.mockReturnValue(
      new Promise((resolve) => {
        resolveSession = resolve;
      })
    );

    renderTestApp([APP_ROUTES.dashboard]);

    expect(screen.getByText('Verificando sessão segura...')).toBeInTheDocument();
    expect(screen.queryByText('Painel privado')).not.toBeInTheDocument();

    resolveSession({ data: { session: buildValidSession() }, error: null });

    await waitFor(() => {
      expect(screen.getByText('Painel privado')).toBeInTheDocument();
    });
  });

  it('mantém usuário autenticado ao recarregar rota privada diretamente com sessão persistida', async () => {
    mockGetSession.mockResolvedValue({ data: { session: buildValidSession() }, error: null });

    renderTestApp([APP_ROUTES.settings]);

    await waitFor(() => {
      expect(screen.getByText('Configurações privadas')).toBeInTheDocument();
    });
  });

  it('redireciona após login de volta à rota privada solicitada', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    mockSignInWithPassword.mockResolvedValue({
      data: { session: buildValidSession() },
      error: null,
    });

    renderTestApp([APP_ROUTES.settings]);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/E-mail/i), {
      target: { value: 'gestor@brevio.app' },
    });
    fireEvent.change(screen.getByLabelText(/Senha/i), {
      target: { value: 'senha-segura-123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() => {
      expect(screen.getByText('Configurações privadas')).toBeInTheDocument();
    });
  });

  it('ignora tentativa de open redirect em state.from após login', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    mockSignInWithPassword.mockResolvedValue({
      data: { session: buildValidSession() },
      error: null,
    });

    renderTestApp([{ pathname: APP_ROUTES.login, state: { from: 'https://evil.example/steal' } }]);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/E-mail/i), {
      target: { value: 'gestor@brevio.app' },
    });
    fireEvent.change(screen.getByLabelText(/Senha/i), {
      target: { value: 'senha-segura-123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() => {
      expect(screen.getByText('Painel privado')).toBeInTheDocument();
    });
  });

  it('bloqueia acesso à rota privada imediatamente após logout', async () => {
    mockGetSession.mockResolvedValue({ data: { session: buildValidSession() }, error: null });
    mockSignOut.mockResolvedValue({ error: null });

    renderTestApp([APP_ROUTES.dashboard]);

    await waitFor(() => {
      expect(screen.getByText('Painel privado')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Encerrar sessão teste' }));

    await waitFor(() => {
      expect(mockSignOut).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('location-probe')).toHaveTextContent(APP_ROUTES.login);
    });
    expect(screen.queryByText('Painel privado')).not.toBeInTheDocument();
  });
});
