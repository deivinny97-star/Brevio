import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConsentProvider } from '@/src/app/providers/ConsentProvider';
import { AuthProvider } from '@/src/app/providers/AuthProvider';
import { ActiveBusinessProvider } from '@/src/app/providers/ActiveBusinessProvider';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import { BusinessSetupPage } from './BusinessSetupPage';
import { BusinessesPage } from './BusinessesPage';
import { BusinessMembersPage } from './BusinessMembersPage';
import { DashboardPage } from '@/src/modules/dashboard/DashboardPage';
import {
  createBusiness,
  updateBusiness,
  setBusinessActiveStatus,
} from '@/src/services/businesses/businessesService';
import {
  removeBusinessMember,
  setMemberActiveStatus,
  updateMemberRole,
} from '@/src/services/businesses/businessMembersService';
import { APP_ROUTES } from '@/src/types/routes';

const mockGetSession = vi.fn();
const mockOnAuthStateChange = vi.fn();
const mockFrom = vi.fn();
const mockRpc = vi.fn();

const mockClient = {
  auth: {
    getSession: mockGetSession,
    onAuthStateChange: mockOnAuthStateChange,
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    updateUser: vi.fn(),
    signOut: vi.fn(),
  },
  from: mockFrom,
  rpc: mockRpc,
};

vi.mock('@/src/services/supabase/client', () => ({
  getSupabaseClient: () => mockClient,
  isSupabaseConfigured: () => true,
}));

vi.mock('@/src/services/supabase/env', () => ({
  getSupabaseEnvStatus: () => ({
    configured: true,
    url: 'https://test.supabase.co',
    anonKeyPresent: true,
  }),
}));

const USER_A = '00000000-0000-0000-0000-0000000000a1';
const USER_B = '00000000-0000-0000-0000-0000000000b2';
const BIZ_A = '10000000-0000-0000-0000-0000000000a1';
const BIZ_A2 = '10000000-0000-0000-0000-0000000000a2';
const BIZ_B = '20000000-0000-0000-0000-0000000000b1';
const MEM_A1 = '30000000-0000-0000-0000-0000000000a1';
const MEM_A2 = '30000000-0000-0000-0000-0000000000a2';
const MEM_B1 = '40000000-0000-0000-0000-0000000000b1';

function buildSession(userId: string, email: string): Session {
  return {
    access_token: 'mock-access-token',
    refresh_token: 'mock-refresh-token',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: 'bearer',
    user: {
      id: userId,
      aud: 'authenticated',
      role: 'authenticated',
      email,
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
    },
  } as Session;
}

function makeMembershipRow(overrides: {
  id: string;
  businessId: string;
  ownerId?: string;
  name: string;
  segmentSlug: string;
  segmentName: string;
  moduleKey: string;
  role: 'owner' | 'manager' | 'staff';
  isActive?: boolean;
  memberActive?: boolean;
  city?: string;
  state?: string;
}) {
  return {
    id: overrides.id,
    role: overrides.role,
    is_active: overrides.memberActive ?? true,
    businesses: {
      id: overrides.businessId,
      owner_id: overrides.ownerId ?? USER_A,
      segment_id: `seg-${overrides.segmentSlug}`,
      name: overrides.name,
      description: `Unidade ${overrides.name}`,
      legal_name: null,
      phone: '(11) 99999-0000',
      email: 'contato@empresa.invalid',
      address: 'Rua Exemplo, 100',
      city: overrides.city ?? 'São Paulo',
      state: overrides.state ?? 'SP',
      postal_code: '01001000',
      timezone: 'America/Sao_Paulo',
      is_active: overrides.isActive ?? true,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      segments: {
        id: `seg-${overrides.segmentSlug}`,
        slug: overrides.segmentSlug,
        name: overrides.segmentName,
        module_key: overrides.moduleKey,
      },
    },
  };
}

function mockMembershipQuery(result: { data: unknown; error: unknown }) {
  const eqIsActive = vi.fn().mockResolvedValue(result);
  const eqUserId = vi.fn().mockReturnValue({ eq: eqIsActive });
  const select = vi.fn().mockReturnValue({ eq: eqUserId });
  mockFrom.mockImplementation((table: string) => {
    if (table === 'business_members') {
      return { select };
    }
    return {
      select: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    };
  });
  return { select, eqUserId, eqIsActive };
}

function ContextProbe() {
  const { activeBusiness, activeSegment, businesses, switchBusiness, switchVersion } =
    useActiveBusiness();
  return (
    <div>
      <div data-testid="active-name">{activeBusiness?.name ?? 'NONE'}</div>
      <div data-testid="active-segment">{activeSegment?.name ?? 'NONE'}</div>
      <div data-testid="active-role">{activeBusiness?.role ?? 'NONE'}</div>
      <div data-testid="switch-version">{switchVersion}</div>
      <div data-testid="biz-count">{businesses.length}</div>
      <button type="button" onClick={() => switchBusiness(BIZ_B)}>
        Tentar não autorizado
      </button>
      <button type="button" onClick={() => switchBusiness(BIZ_A2)}>
        Trocar para A2
      </button>
    </div>
  );
}

function renderWithProviders(initialEntry: string) {
  return render(
    <ConsentProvider>
      <AuthProvider>
        <ActiveBusinessProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            <Routes>
              <Route path={APP_ROUTES.dashboard} element={<DashboardPage />} />
              <Route path={APP_ROUTES.businesses} element={<BusinessesPage />} />
              <Route path={APP_ROUTES.team} element={<BusinessMembersPage />} />
              <Route path={APP_ROUTES.onboardingBusiness} element={<BusinessSetupPage />} />
              <Route path="/probe" element={<ContextProbe />} />
            </Routes>
          </MemoryRouter>
        </ActiveBusinessProvider>
      </AuthProvider>
    </ConsentProvider>
  );
}

describe('Etapa F1 — Núcleo operacional e estabelecimentos (Supabase simulado — NÃO valida RLS real)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    window.localStorage.clear();
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
  });

  // Cenário 1: Usuário autenticado sem estabelecimento
  it('1. exibe estado vazio honesto quando usuário autenticado não possui estabelecimentos', async () => {
    mockGetSession.mockResolvedValue({ data: { session: buildSession(USER_A, 'a@brevio.app') }, error: null });
    mockMembershipQuery({ data: [], error: null });

    renderWithProviders(APP_ROUTES.dashboard);

    await waitFor(() => {
      expect(screen.getByText('Sua conta ainda não possui estabelecimentos')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Cadastrar estabelecimento/i })).toBeInTheDocument();
  });

  // Cenário 2 e 11: Criação atômica via RPC + prevenção de envio duplicado + falha no vínculo
  it('2. cria estabelecimento via RPC atômica create_business_with_owner e impede envio duplicado', async () => {
    mockGetSession.mockResolvedValue({ data: { session: buildSession(USER_A, 'a@brevio.app') }, error: null });
    mockMembershipQuery({ data: [], error: null });

    let resolveRpc!: (val: { data: unknown; error: null }) => void;
    mockRpc.mockReturnValue(
      new Promise((resolve) => {
        resolveRpc = resolve;
      })
    );

    renderWithProviders(APP_ROUTES.onboardingBusiness);

    await waitFor(() => {
      expect(screen.getByLabelText(/Nome do estabelecimento/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Nome do estabelecimento/i), {
      target: { value: 'Barbearia Central' },
    });
    fireEvent.change(screen.getByLabelText(/^Segmento/i), {
      target: { value: 'barbershop' },
    });
    fireEvent.change(screen.getByLabelText(/CEP/i), {
      target: { value: '01001-000' },
    });

    const form = screen.getByRole('button', { name: 'Criar estabelecimento' }).closest('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);

    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith(
      'create_business_with_owner',
      expect.objectContaining({
        p_name: 'Barbearia Central',
        p_segment_slug: 'barbershop',
        p_postal_code: '01001000',
      })
    );

    resolveRpc({
      data: [
        {
          id: BIZ_A,
          owner_id: USER_A,
          segment_id: 'seg-barbershop',
          segment_slug: 'barbershop',
          segment_name: 'Barbearias',
          module_key: 'barbershop',
          name: 'Barbearia Central',
          description: null,
          legal_name: null,
          phone: null,
          email: null,
          address: null,
          city: null,
          state: null,
          postal_code: '01001000',
          timezone: 'America/Sao_Paulo',
          is_active: true,
          membership_id: 'm1',
          role: 'owner',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
      error: null,
    });

    await waitFor(() => {
      expect(screen.getByText('Estabelecimento criado')).toBeInTheDocument();
    });
  });

  it('11. falha com segurança quando a criação atômica não retorna vínculo de proprietário', async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });

    const res = await createBusiness({
      name: 'Negócio Sem Vínculo',
      segmentSlug: 'barbershop',
    });

    expect(res.ok).toBe(false);
    expect(res.code).toBe('empty_response');
  });

  // Cenários 3, 7, 8, 10, 13: Listagem, múltiplos segmentos, troca segura e bloqueio de ID não autorizado
  it('3/7/8/10/13. lista autorizados de segmentos diferentes, alterna contexto e rejeita estabelecimento não autorizado', async () => {
    mockGetSession.mockResolvedValue({ data: { session: buildSession(USER_A, 'a@brevio.app') }, error: null });
    mockMembershipQuery({
      data: [
        makeMembershipRow({
          id: 'm-a1',
          businessId: BIZ_A,
          name: 'Barbearia Alfa',
          segmentSlug: 'barbershop',
          segmentName: 'Barbearias',
          moduleKey: 'barbershop',
          role: 'owner',
        }),
        makeMembershipRow({
          id: 'm-a2',
          businessId: BIZ_A2,
          name: 'Pizzaria Beta',
          segmentSlug: 'pizzeria',
          segmentName: 'Pizzarias',
          moduleKey: 'food',
          role: 'manager',
        }),
        // Vínculo inativo deve ser ignorado na lista
        makeMembershipRow({
          id: 'm-inactive',
          businessId: BIZ_B,
          ownerId: USER_B,
          name: 'Oficina Removida',
          segmentSlug: 'workshop',
          segmentName: 'Oficinas mecânicas',
          moduleKey: 'workshop',
          role: 'staff',
          memberActive: false,
        }),
      ],
      error: null,
    });

    renderWithProviders('/probe');

    await waitFor(() => {
      expect(screen.getByTestId('active-name')).toHaveTextContent('Barbearia Alfa');
    });
    expect(screen.getByTestId('biz-count')).toHaveTextContent('2');
    expect(screen.getByTestId('active-segment')).toHaveTextContent('Barbearias');
    expect(screen.getByTestId('active-role')).toHaveTextContent('owner');

    const initialVersion = Number(screen.getByTestId('switch-version').textContent);

    // Tentativa de selecionar negócio não autorizado (BIZ_B) não altera contexto
    fireEvent.click(screen.getByRole('button', { name: 'Tentar não autorizado' }));
    expect(screen.getByTestId('active-name')).toHaveTextContent('Barbearia Alfa');
    expect(Number(screen.getByTestId('switch-version').textContent)).toBe(initialVersion);

    // Alternância autorizada para segmento diferente atualiza nome, segmento, papel e versão
    fireEvent.click(screen.getByRole('button', { name: 'Trocar para A2' }));
    await waitFor(() => {
      expect(screen.getByTestId('active-name')).toHaveTextContent('Pizzaria Beta');
    });
    expect(screen.getByTestId('active-segment')).toHaveTextContent('Pizzarias');
    expect(screen.getByTestId('active-role')).toHaveTextContent('manager');
    expect(Number(screen.getByTestId('switch-version').textContent)).toBeGreaterThan(initialVersion);
  });

  // Cenário 4: Edição permitida pelo proprietário
  it('4. permite ao proprietário atualizar dados operacionais e segmento', async () => {
    const single = vi.fn().mockResolvedValue({
      data: makeMembershipRow({
        id: 'm1',
        businessId: BIZ_A,
        name: 'Barbearia Editada',
        segmentSlug: 'beauty-salon',
        segmentName: 'Salões de beleza',
        moduleKey: 'beauty-salon',
        role: 'owner',
      }).businesses,
      error: null,
    });
    const select = vi.fn().mockReturnValue({ single });
    const eq = vi.fn().mockReturnValue({ select });
    const update = vi.fn().mockReturnValue({ eq });

    const segSingle = vi.fn().mockResolvedValue({ data: { id: 'seg-beauty-salon' }, error: null });
    const segEqActive = vi.fn().mockReturnValue({ single: segSingle });
    const segEqSlug = vi.fn().mockReturnValue({ eq: segEqActive });
    const segSelect = vi.fn().mockReturnValue({ eq: segEqSlug });

    mockFrom.mockImplementation((table: string) => {
      if (table === 'segments') return { select: segSelect };
      return { update };
    });

    const res = await updateBusiness({
      businessId: BIZ_A,
      membershipId: 'm1',
      role: 'owner',
      currentSegmentSlug: 'barbershop',
      input: { name: 'Barbearia Editada', segmentSlug: 'beauty-salon' },
    });

    expect(res.ok).toBe(true);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Barbearia Editada', segment_id: 'seg-beauty-salon' })
    );
  });

  // Cenário 5: Tentativa de edição não autorizada por funcionário
  it('5. bloqueia edição por funcionário (service e UI somente leitura)', async () => {
    const res = await updateBusiness({
      businessId: BIZ_A,
      membershipId: 'm-staff',
      role: 'staff',
      currentSegmentSlug: 'barbershop',
      input: { name: 'Tentativa Staff' },
    });

    expect(res.ok).toBe(false);
    expect(res.code).toBe('permission_denied');
    expect(mockFrom).not.toHaveBeenCalled();

    // Na interface, staff vê "Detalhes" em vez de "Editar"
    mockGetSession.mockResolvedValue({ data: { session: buildSession(USER_A, 'staff@brevio.app') }, error: null });
    mockMembershipQuery({
      data: [
        makeMembershipRow({
          id: 'm-staff',
          businessId: BIZ_A,
          name: 'Barbearia Staff',
          segmentSlug: 'barbershop',
          segmentName: 'Barbearias',
          moduleKey: 'barbershop',
          role: 'staff',
        }),
      ],
      error: null,
    });

    renderWithProviders(APP_ROUTES.businesses);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Detalhes' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Arquivar' })).not.toBeInTheDocument();
  });

  // Cenário 6: Gerente não pode alterar segmento nem arquivar/proprietário
  it('6. impede gerente de alterar segmento ou arquivar estabelecimento', async () => {
    const segAttempt = await updateBusiness({
      businessId: BIZ_A,
      membershipId: 'm-mgr',
      role: 'manager',
      currentSegmentSlug: 'barbershop',
      input: { name: 'Nome OK', segmentSlug: 'pizzeria' },
    });
    expect(segAttempt.ok).toBe(false);
    expect(segAttempt.code).toBe('permission_denied');

    const archiveAttempt = await setBusinessActiveStatus({
      businessId: BIZ_A,
      membershipId: 'm-mgr',
      role: 'manager',
      isActive: false,
    });
    expect(archiveAttempt.ok).toBe(false);
    expect(archiveAttempt.code).toBe('permission_denied');
    expect(mockFrom).not.toHaveBeenCalled();
  });

  // Cenário 9: Isolamento de dados ao trocar de usuário e ao alternar estabelecimento (membros)
  it('9. limpa dados do usuário anterior na troca de conta e recarrega equipe ao alternar estabelecimento', async () => {
    let listenerCb!: (event: AuthChangeEvent, session: Session | null) => void;
    mockOnAuthStateChange.mockImplementation((cb) => {
      listenerCb = cb;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });

    mockGetSession.mockResolvedValue({ data: { session: buildSession(USER_A, 'a@brevio.app') }, error: null });
    mockMembershipQuery({
      data: [
        makeMembershipRow({
          id: 'm-a1',
          businessId: BIZ_A,
          name: 'Barbearia Alfa',
          segmentSlug: 'barbershop',
          segmentName: 'Barbearias',
          moduleKey: 'barbershop',
          role: 'owner',
        }),
      ],
      error: null,
    });

    renderWithProviders('/probe');
    await waitFor(() => {
      expect(screen.getByTestId('active-name')).toHaveTextContent('Barbearia Alfa');
    });

    // Troca para Usuário B com outro estabelecimento isolado
    mockMembershipQuery({
      data: [
        makeMembershipRow({
          id: 'm-b1',
          businessId: BIZ_B,
          ownerId: USER_B,
          name: 'Oficina Isolada B',
          segmentSlug: 'workshop',
          segmentName: 'Oficinas mecânicas',
          moduleKey: 'workshop',
          role: 'owner',
        }),
      ],
      error: null,
    });

    listenerCb('SIGNED_IN', buildSession(USER_B, 'b@brevio.app'));

    await waitFor(() => {
      expect(screen.getByTestId('active-name')).toHaveTextContent('Oficina Isolada B');
    });
    expect(screen.queryByText('Barbearia Alfa')).not.toBeInTheDocument();
  });

  // Cenário 12: Proteção do último proprietário (UI e erro 23514 do banco)
  it('12. protege o último proprietário ativo na interface e trata violação 23514 do banco', async () => {
    mockGetSession.mockResolvedValue({ data: { session: buildSession(USER_A, 'a@brevio.app') }, error: null });
    mockMembershipQuery({
      data: [
        makeMembershipRow({
          id: 'm-a1',
          businessId: BIZ_A,
          name: 'Barbearia Única',
          segmentSlug: 'barbershop',
          segmentName: 'Barbearias',
          moduleKey: 'barbershop',
          role: 'owner',
        }),
      ],
      error: null,
    });
    mockRpc.mockResolvedValue({
      data: [
        {
          membership_id: 'm-a1',
          business_id: BIZ_A,
          user_id: USER_A,
          role: 'owner',
          is_active: true,
          full_name: 'Proprietária Única',
          email: 'a@brevio.app',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
      error: null,
    });

    renderWithProviders(APP_ROUTES.team);

    await waitFor(() => {
      expect(screen.getByText(/Último proprietário ativo/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Remover Proprietária Única/i })).toBeDisabled();

    // Se ocorrer concorrência no banco, erro 23514 é traduzido com segurança
    const selectId = vi.fn().mockResolvedValue({
      data: null,
      error: { code: '23514', message: 'O estabelecimento precisa manter pelo menos um proprietário ativo.' },
    });
    const eqBiz = vi.fn().mockReturnValue({ select: selectId });
    const eqId = vi.fn().mockReturnValue({ eq: eqBiz });
    mockFrom.mockReturnValue({
      update: vi.fn().mockReturnValue({ eq: eqId }),
      delete: vi.fn().mockReturnValue({ eq: eqId }),
    });

    const roleErr = await updateMemberRole({
      businessId: BIZ_A,
      membershipId: MEM_A1,
      nextRole: 'manager',
      actorRole: 'owner',
    });
    expect(roleErr.ok).toBe(false);
    expect(roleErr.code).toBe('last_owner_protected');

    const delErr = await removeBusinessMember({
      businessId: BIZ_A,
      membershipId: MEM_A1,
      actorRole: 'owner',
    });
    expect(delErr.ok).toBe(false);
    expect(delErr.code).toBe('last_owner_protected');
  });

  it('H1.4 confirma registro afetado ao atualizar, desativar e remover membros e rejeita 0 linhas ou acesso indevido', async () => {
    // 1. Atualização de membro existente (1 linha retornada) -> sucesso
    const makeChain = (result: { data: Array<{ id: string }> | null; error: unknown }) => {
      const selectId = vi.fn().mockResolvedValue(result);
      const eqBiz = vi.fn().mockReturnValue({ select: selectId });
      const eqId = vi.fn().mockReturnValue({ eq: eqBiz });
      mockFrom.mockReturnValue({
        update: vi.fn().mockReturnValue({ eq: eqId }),
        delete: vi.fn().mockReturnValue({ eq: eqId }),
      });
      return { selectId, eqBiz, eqId };
    };

    makeChain({ data: [{ id: MEM_A2 }], error: null });
    const okUpdate = await updateMemberRole({
      businessId: BIZ_A,
      membershipId: MEM_A2,
      nextRole: 'manager',
      actorRole: 'owner',
    });
    expect(okUpdate.ok).toBe(true);

    // 2. Membro inexistente ou de outro estabelecimento (0 linhas retornadas) -> erro
    makeChain({ data: [], error: null });
    const missingUpdate = await updateMemberRole({
      businessId: BIZ_A,
      membershipId: MEM_B1,
      nextRole: 'staff',
      actorRole: 'owner',
    });
    expect(missingUpdate.ok).toBe(false);
    expect(missingUpdate.code).toBe('not_found_or_denied');

    const missingToggle = await setMemberActiveStatus({
      businessId: BIZ_A,
      membershipId: MEM_B1,
      isActive: false,
      actorRole: 'owner',
    });
    expect(missingToggle.ok).toBe(false);
    expect(missingToggle.code).toBe('not_found_or_denied');

    const missingDelete = await removeBusinessMember({
      businessId: BIZ_A,
      membershipId: MEM_B1,
      actorRole: 'owner',
    });
    expect(missingDelete.ok).toBe(false);
    expect(missingDelete.code).toBe('not_found_or_denied');

    // 3. Manager tentando se autopromover -> bloqueado
    mockFrom.mockClear();
    const mgrPromote = await updateMemberRole({
      businessId: BIZ_A,
      membershipId: MEM_A2,
      nextRole: 'owner',
      actorRole: 'manager',
    });
    expect(mgrPromote.ok).toBe(false);
    expect(mgrPromote.code).toBe('permission_denied');
    expect(mockFrom).not.toHaveBeenCalled();

    // 4. Staff tentando remover membro -> bloqueado
    const staffRemove = await removeBusinessMember({
      businessId: BIZ_A,
      membershipId: MEM_A2,
      actorRole: 'staff',
    });
    expect(staffRemove.ok).toBe(false);
    expect(staffRemove.code).toBe('permission_denied');
    expect(mockFrom).not.toHaveBeenCalled();

    // 5. Remoção de membro existente (1 linha retornada) -> sucesso
    makeChain({ data: [{ id: MEM_A2 }], error: null });
    const okRemove = await removeBusinessMember({
      businessId: BIZ_A,
      membershipId: MEM_A2,
      actorRole: 'owner',
    });
    expect(okRemove.ok).toBe(true);
  });

  // Cenário 14: Persistência segura na atualização de página (ignora ID adulterado)
  it('14. restaura estabelecimento ativo autorizado da sessionStorage e ignora ID adulterado', async () => {
    mockGetSession.mockResolvedValue({ data: { session: buildSession(USER_A, 'a@brevio.app') }, error: null });
    window.sessionStorage.setItem(`brevio_active_business_v1:${USER_A}`, BIZ_A2);
    mockMembershipQuery({
      data: [
        makeMembershipRow({
          id: 'm-a1',
          businessId: BIZ_A,
          name: 'Barbearia Alfa',
          segmentSlug: 'barbershop',
          segmentName: 'Barbearias',
          moduleKey: 'barbershop',
          role: 'owner',
        }),
        makeMembershipRow({
          id: 'm-a2',
          businessId: BIZ_A2,
          name: 'Pizzaria Persistida',
          segmentSlug: 'pizzeria',
          segmentName: 'Pizzarias',
          moduleKey: 'food',
          role: 'owner',
        }),
      ],
      error: null,
    });

    const { unmount } = renderWithProviders('/probe');
    await waitFor(() => {
      expect(screen.getByTestId('active-name')).toHaveTextContent('Pizzaria Persistida');
    });
    unmount();

    // Simula adulteração da sessionStorage para um ID sem autorização
    window.sessionStorage.setItem(`brevio_active_business_v1:${USER_A}`, BIZ_B);
    renderWithProviders('/probe');
    await waitFor(() => {
      expect(screen.getByTestId('active-name')).toHaveTextContent('Barbearia Alfa');
    });
  });

  // Cenário 15: Tratamento de erros de conexão
  it('15. exibe erro amigável com opção de nova tentativa em falha de conexão', async () => {
    mockGetSession.mockResolvedValue({ data: { session: buildSession(USER_A, 'a@brevio.app') }, error: null });
    mockMembershipQuery({ data: null, error: { message: 'Failed to fetch' } });

    renderWithProviders(APP_ROUTES.businesses);

    await waitFor(() => {
      expect(screen.getByText(/Falha de conexão com o servidor/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });
});
