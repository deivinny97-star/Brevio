import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsPage } from './SettingsPage';

const mockUpdateUser = vi.fn();
const mockFrom = vi.fn();
const mockGetMfaStatus = vi.fn();

vi.mock('@/src/components/layout/AppShell', () => ({
  AppShell: ({ title, children }: { title: string; children: ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
}));

vi.mock('@/src/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: '00000000-0000-0000-0000-000000000009', email: 'atual@brevio.app' },
    session: { expires_at: Math.floor(Date.now() / 1000) + 3600 },
    mfaAssuranceLevel: 'aal1',
    supabaseStatus: { configured: true, missing: [], reason: null },
    refreshMfaState: vi.fn(),
    signOut: vi.fn().mockResolvedValue({ ok: true }),
    signOutOtherSessions: vi.fn().mockResolvedValue({ ok: true }),
  }),
}));

vi.mock('@/src/hooks/useActiveBusiness', () => ({
  useActiveBusiness: () => ({
    activeBusiness: null,
    businesses: [],
  }),
}));

vi.mock('@/src/services/auth/mfaService', () => ({
  enrollTotpFactor: vi.fn(),
  getMfaStatus: () => mockGetMfaStatus(),
  isValidTotpCode: (code: string) => /^\d{6}$/.test(code.trim()),
  unenrollMfaFactor: vi.fn(),
  verifyTotpFactor: vi.fn(),
}));

vi.mock('@/src/services/supabase/client', () => ({
  getSupabaseClient: () => ({
    auth: {
      updateUser: mockUpdateUser,
    },
    from: mockFrom,
  }),
}));

function renderSettings() {
  return render(
    <MemoryRouter>
      <SettingsPage />
    </MemoryRouter>
  );
}

describe('SettingsPage — troca de e-mail via Supabase Auth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetMfaStatus.mockResolvedValue({
      ok: true,
      data: {
        currentLevel: 'aal1',
        nextLevel: 'aal1',
        requiresChallenge: false,
        verifiedFactors: [],
      },
    });
  });

  it('valida e-mail inválido e igual ao atual sem chamar auth.updateUser nem profiles', async () => {
    renderSettings();

    expect(
      screen.getByText(/só entra em vigor após a confirmação pelo link enviado por e-mail/i)
    ).toBeTruthy();

    const input = screen.getByLabelText('Novo e-mail') as HTMLInputElement;
    const submit = screen.getByRole('button', { name: 'Solicitar troca de e-mail' });

    fireEvent.change(input, { target: { value: 'invalido' } });
    fireEvent.click(submit);

    await waitFor(() => {
      expect(screen.getByText('Informe um endereço de e-mail válido.')).toBeTruthy();
    });
    expect(mockUpdateUser).not.toHaveBeenCalled();
    expect(mockFrom).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'ATUAL@BREVIO.APP' } });
    fireEvent.click(submit);

    await waitFor(() => {
      expect(screen.getByText('O novo e-mail deve ser diferente do e-mail atual.')).toBeTruthy();
    });
    expect(mockUpdateUser).not.toHaveBeenCalled();
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('chama supabase.auth.updateUser({ email }), não atualiza profiles e exibe aviso de confirmação', async () => {
    mockUpdateUser.mockResolvedValue({ data: { user: null }, error: null });

    renderSettings();

    const input = screen.getByLabelText('Novo e-mail') as HTMLInputElement;
    const submit = screen.getByRole('button', { name: 'Solicitar troca de e-mail' });

    fireEvent.change(input, { target: { value: '  Novo@Brevio.app  ' } });
    fireEvent.click(submit);

    await waitFor(() => {
      expect(mockUpdateUser).toHaveBeenCalledTimes(1);
    });

    expect(mockUpdateUser).toHaveBeenCalledWith({ email: 'novo@brevio.app' });
    expect(mockFrom).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(
        screen.getByText(/confirmar pelo link enviado para o e-mail informado/i)
      ).toBeTruthy();
    });
    expect(input.value).toBe('');
  });
});
