import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/src/app/providers/AuthProvider';
import { ConsentProvider } from '@/src/app/providers/ConsentProvider';
import { ProtectedRoute } from '@/src/app/routes/ProtectedRoute';
import { LoginPage } from './LoginPage';
import { RegisterPage } from './RegisterPage';
import { ForgotPasswordPage } from './ForgotPasswordPage';
import { ResetPasswordPage } from './ResetPasswordPage';
import { ConfirmationPage } from '@/src/modules/legal/ConfirmationPage';
import { APP_ROUTES } from '@/src/types/routes';

const mockGetSession = vi.fn();
const mockOnAuthStateChange = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockSignUp = vi.fn();
const mockResetPasswordForEmail = vi.fn();
const mockUpdateUser = vi.fn();
const mockSignOut = vi.fn();

const mockClient = {
  auth: {
    getSession: mockGetSession,
    onAuthStateChange: mockOnAuthStateChange,
    signInWithPassword: mockSignInWithPassword,
    signUp: mockSignUp,
    resetPasswordForEmail: mockResetPasswordForEmail,
    updateUser: mockUpdateUser,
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

function buildSession(expiresOffsetSeconds = 3600): Session {
  return {
    access_token: 'mock-access-token',
    refresh_token: 'mock-refresh-token',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + expiresOffsetSeconds,
    token_type: 'bearer',
    user: {
      id: '00000000-0000-0000-0000-000000000002',
      aud: 'authenticated',
      role: 'authenticated',
      email: 'cliente@brevio.app',
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
    },
  } as Session;
}

function UrlInspector() {
  const location = useLocation();
  return (
    <div data-testid="url-inspector">
      {location.pathname}
      {location.search}
    </div>
  );
}

function renderAuthApp(initialEntry: string) {
  return render(
    <ConsentProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
        <UrlInspector />
        <Routes>
          <Route path={APP_ROUTES.login} element={<LoginPage />} />
          <Route path={APP_ROUTES.register} element={<RegisterPage />} />
          <Route path={APP_ROUTES.forgotPassword} element={<ForgotPasswordPage />} />
          <Route path={APP_ROUTES.resetPassword} element={<ResetPasswordPage />} />
          <Route path={APP_ROUTES.confirmation} element={<ConfirmationPage />} />
          <Route
            path={APP_ROUTES.onboardingSegment}
            element={
              <ProtectedRoute>
                <div>Onboarding segmento</div>
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.dashboard}
            element={
              <ProtectedRoute>
                <div>Painel principal</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  </ConsentProvider>
  );
}

describe('Fluxos de autenticação (testes unitários/componente com Supabase simulado)', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/');
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
  });

  it('falha fechado quando a sessão recuperada está expirada', async () => {
    mockGetSession.mockResolvedValue({
      data: { session: buildSession(-60) },
      error: null,
    });

    renderAuthApp(APP_ROUTES.dashboard);

    await waitFor(() => {
      expect(screen.getByTestId('url-inspector')).toHaveTextContent(APP_ROUTES.login);
    });
    expect(screen.getByText(/Sua sessão expirou/i)).toBeInTheDocument();
    expect(screen.queryByText('Painel principal')).not.toBeInTheDocument();
  });

  it('falha fechado quando getSession retorna erro de rede', async () => {
    mockGetSession.mockRejectedValue(new Error('Failed to fetch'));

    renderAuthApp(APP_ROUTES.dashboard);

    await waitFor(() => {
      expect(screen.getByTestId('url-inspector')).toHaveTextContent(APP_ROUTES.login);
    });
    expect(screen.getByText(/Falha de conexão com o servidor/i)).toBeInTheDocument();
  });

  it('evita race condition quando onAuthStateChange atualiza sessão antes de getSession resolver', async () => {
    let listenerCb!: (event: AuthChangeEvent, session: Session | null) => void;
    mockOnAuthStateChange.mockImplementation((cb) => {
      listenerCb = cb;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });

    let resolveGetSession!: (value: { data: { session: Session | null }; error: null }) => void;
    mockGetSession.mockReturnValue(
      new Promise((resolve) => {
        resolveGetSession = resolve;
      })
    );

    renderAuthApp(APP_ROUTES.dashboard);

    listenerCb('SIGNED_IN', buildSession(3600));

    await waitFor(() => {
      expect(screen.getByText('Painel principal')).toBeInTheDocument();
    });

    // Resposta atrasada e antiga (null) não pode derrubar a sessão já confirmada pelo evento
    resolveGetSession({ data: { session: null }, error: null });

    await waitFor(() => {
      expect(screen.getByText('Painel principal')).toBeInTheDocument();
    });
  });

  it('previne envio duplicado no login e exibe erro amigável para credenciais inválidas', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    let resolveLogin!: (val: { data: { session: null }; error: { message: string } }) => void;
    mockSignInWithPassword.mockReturnValue(
      new Promise((resolve) => {
        resolveLogin = resolve;
      })
    );

    renderAuthApp(APP_ROUTES.login);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled();
    });

    fireEvent.change(screen.getByLabelText(/E-mail/i), {
      target: { value: 'cliente@brevio.app' },
    });
    fireEvent.change(screen.getByLabelText(/Senha/i), {
      target: { value: 'errada-123' },
    });

    const form = screen.getByRole('button', { name: 'Entrar' }).closest('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);

    expect(mockSignInWithPassword).toHaveBeenCalledTimes(1);

    resolveLogin({ data: { session: null }, error: { message: 'Invalid login credentials' } });

    await waitFor(() => {
      expect(screen.getByText(/E-mail ou senha incorretos/i)).toBeInTheDocument();
    });
  });

  it('respeita confirmação de e-mail ativada no cadastro e envia para /confirmacao sem PII na URL', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    mockSignUp.mockResolvedValue({
      data: { user: { id: 'u1', identities: [{ id: 'i1' }] }, session: null },
      error: null,
    });

    renderAuthApp(APP_ROUTES.register);

    fireEvent.change(screen.getByLabelText(/Nome completo/i), {
      target: { value: 'Ana Souza' },
    });
    fireEvent.change(screen.getByLabelText(/E-mail profissional/i), {
      target: { value: 'ana.privada@empresa.com' },
    });
    fireEvent.change(screen.getByLabelText(/^Senha$/i), {
      target: { value: 'SenhaForte123' },
    });
    fireEvent.change(screen.getByLabelText(/Confirmar senha/i), {
      target: { value: 'SenhaForte123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    await waitFor(() => {
      expect(screen.getByText('Verifique seu e-mail')).toBeInTheDocument();
    });
    const urlText = screen.getByTestId('url-inspector').textContent ?? '';
    expect(urlText).toBe(APP_ROUTES.confirmation);
    expect(urlText).not.toContain('ana.privada');
  });

  it('não revela se e-mail já existe quando Supabase retorna identities vazio (H1.2)', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    mockSignUp.mockResolvedValue({
      data: { user: { id: 'u-existing', identities: [] }, session: null },
      error: null,
    });

    renderAuthApp(APP_ROUTES.register);

    fireEvent.change(screen.getByLabelText(/Nome completo/i), {
      target: { value: 'Ana Souza' },
    });
    fireEvent.change(screen.getByLabelText(/E-mail profissional/i), {
      target: { value: 'existente@empresa.com' },
    });
    fireEvent.change(screen.getByLabelText(/^Senha$/i), {
      target: { value: 'SenhaForte123' },
    });
    fireEvent.change(screen.getByLabelText(/Confirmar senha/i), {
      target: { value: 'SenhaForte123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    await waitFor(() => {
      expect(screen.getByText('Verifique seu e-mail')).toBeInTheDocument();
    });
    expect(screen.queryByText(/já está cadastrado/i)).not.toBeInTheDocument();
    expect(
      screen.getByText(/Se este e-mail puder ser cadastrado, enviaremos um link de confirmação/i)
    ).toBeInTheDocument();
  });

  it('neutraliza erro explícito de conta duplicada vindo do provedor (H1.2)', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    mockSignUp.mockResolvedValue({
      data: { user: null, session: null },
      error: { code: 'user_already_exists', message: 'User already registered' },
    });

    renderAuthApp(APP_ROUTES.register);

    fireEvent.change(screen.getByLabelText(/Nome completo/i), {
      target: { value: 'Ana Souza' },
    });
    fireEvent.change(screen.getByLabelText(/E-mail profissional/i), {
      target: { value: 'existente@empresa.com' },
    });
    fireEvent.change(screen.getByLabelText(/^Senha$/i), {
      target: { value: 'SenhaForte123' },
    });
    fireEvent.change(screen.getByLabelText(/Confirmar senha/i), {
      target: { value: 'SenhaForte123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    await waitFor(() => {
      expect(screen.getByText('Verifique seu e-mail')).toBeInTheDocument();
    });
    expect(screen.queryByText(/já está cadastrado/i)).not.toBeInTheDocument();
  });

  it('rejeita e-mail inválido e exibe erro seguro em falha real do provedor (H1.2)', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    mockSignUp.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Failed to fetch' },
    });

    renderAuthApp(APP_ROUTES.register);

    fireEvent.change(screen.getByLabelText(/Nome completo/i), {
      target: { value: 'Ana Souza' },
    });
    fireEvent.change(screen.getByLabelText(/E-mail profissional/i), {
      target: { value: 'email-invalido' },
    });
    fireEvent.change(screen.getByLabelText(/^Senha$/i), {
      target: { value: 'SenhaForte123' },
    });
    fireEvent.change(screen.getByLabelText(/Confirmar senha/i), {
      target: { value: 'SenhaForte123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    await waitFor(() => {
      expect(screen.getByText(/Informe um endereço de e-mail válido/i)).toBeInTheDocument();
    });
    expect(mockSignUp).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/E-mail profissional/i), {
      target: { value: 'nova@empresa.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    await waitFor(() => {
      expect(screen.getByText(/Falha de conexão com o servidor/i)).toBeInTheDocument();
    });
  });

  it('redireciona cadastro automaticamente para onboarding quando confirmação de e-mail está desativada', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    mockSignUp.mockResolvedValue({
      data: {
        user: { id: 'u2', identities: [{ id: 'i2' }] },
        session: buildSession(3600),
      },
      error: null,
    });

    renderAuthApp(APP_ROUTES.register);

    fireEvent.change(screen.getByLabelText(/Nome completo/i), {
      target: { value: 'Carlos Lima' },
    });
    fireEvent.change(screen.getByLabelText(/E-mail profissional/i), {
      target: { value: 'carlos@empresa.com' },
    });
    fireEvent.change(screen.getByLabelText(/^Senha$/i), {
      target: { value: 'SenhaForte123' },
    });
    fireEvent.change(screen.getByLabelText(/Confirmar senha/i), {
      target: { value: 'SenhaForte123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    await waitFor(() => {
      expect(screen.getByText('Onboarding segmento')).toBeInTheDocument();
    });
  });

  it('envia redirectTo para /redefinir-senha na recuperação de senha', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    mockResetPasswordForEmail.mockResolvedValue({ error: null });

    renderAuthApp(APP_ROUTES.forgotPassword);

    fireEvent.change(screen.getByLabelText(/E-mail cadastrado/i), {
      target: { value: 'cliente@brevio.app' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar link de recuperação' }));

    await waitFor(() => {
      expect(mockResetPasswordForEmail).toHaveBeenCalledWith('cliente@brevio.app', {
        redirectTo: `${window.location.origin}${APP_ROUTES.resetPassword}`,
      });
    });
  });

  it('trata link de recuperação expirado e remove fragmento da URL', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState');
    window.history.replaceState({}, '', '/redefinir-senha#error=access_denied&error_code=otp_expired');
    replaceStateSpy.mockClear();

    renderAuthApp('/redefinir-senha#error=access_denied&error_code=otp_expired');

    await waitFor(() => {
      expect(screen.getByText('Link inválido ou expirado')).toBeInTheDocument();
    });
    expect(screen.getByText(/O link de recuperação expirou/i)).toBeInTheDocument();
    expect(replaceStateSpy).toHaveBeenCalledWith({}, document.title, '/redefinir-senha');
    expect(screen.queryByLabelText(/Nova senha/i)).not.toBeInTheDocument();
  });

  it('permite atualizar senha em sessão de recuperação válida e remove tokens da URL', async () => {
    mockGetSession.mockResolvedValue({ data: { session: buildSession(3600) }, error: null });
    mockUpdateUser.mockResolvedValue({ error: null });
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState');
    window.history.replaceState({}, '', '/redefinir-senha#access_token=secret&type=recovery');
    replaceStateSpy.mockClear();

    renderAuthApp('/redefinir-senha#access_token=secret&type=recovery');

    await waitFor(() => {
      expect(screen.getByLabelText(/^Nova senha$/i)).toBeInTheDocument();
    });
    expect(replaceStateSpy).toHaveBeenCalledWith({}, document.title, '/redefinir-senha');

    fireEvent.change(screen.getByLabelText(/^Nova senha$/i), {
      target: { value: 'NovaSenha123' },
    });
    fireEvent.change(screen.getByLabelText(/Confirmar nova senha/i), {
      target: { value: 'NovaSenha123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }));

    await waitFor(() => {
      expect(mockUpdateUser).toHaveBeenCalledWith({ password: 'NovaSenha123' });
      expect(screen.getByText('Senha redefinida')).toBeInTheDocument();
    });
  });
});
