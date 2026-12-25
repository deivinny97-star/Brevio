import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConsentProvider } from '@/src/app/providers/ConsentProvider';
import { AuthProvider } from '@/src/app/providers/AuthProvider';
import { ActiveBusinessProvider } from '@/src/app/providers/ActiveBusinessProvider';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import { CustomersPage } from './CustomersPage';
import { CustomerDetailPage } from './CustomerDetailPage';
import {
  createCustomer,
  getBusinessCustomerById,
  listBusinessCustomers,
  setCustomerActiveStatus,
  updateCustomer,
} from '@/src/services/customers/customersService';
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
const BIZ_A = '10000000-0000-0000-0000-0000000000a1';
const BIZ_B = '20000000-0000-0000-0000-0000000000b1';
const CUST_1 = '30000000-0000-0000-0000-000000000001';
const CUST_2 = '30000000-0000-0000-0000-000000000002';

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

function makeMembershipRow(businessId: string, name: string, role: 'owner' | 'manager' | 'staff') {
  return {
    id: `m-${businessId}`,
    role,
    is_active: true,
    businesses: {
      id: businessId,
      owner_id: USER_A,
      segment_id: 'seg-barbershop',
      name,
      description: null,
      legal_name: null,
      phone: null,
      email: null,
      address: null,
      city: 'São Paulo',
      state: 'SP',
      postal_code: null,
      timezone: 'America/Sao_Paulo',
      is_active: true,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      segments: {
        id: 'seg-barbershop',
        slug: 'barbershop',
        name: 'Barbearias',
        module_key: 'barbershop',
      },
    },
  };
}

function makeCustomerRow(overrides: Partial<{
  id: string;
  business_id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  is_active: boolean;
  archived_at: string | null;
  total_count: number;
}> = {}) {
  return {
    id: overrides.id ?? CUST_1,
    business_id: overrides.business_id ?? BIZ_A,
    full_name: overrides.full_name ?? 'Marina Souza',
    phone: overrides.phone !== undefined ? overrides.phone : '(11) 98888-1234',
    email: overrides.email !== undefined ? overrides.email : 'marina@example.invalid',
    notes: overrides.notes !== undefined ? overrides.notes : 'Preferência manhã',
    is_active: overrides.is_active ?? true,
    archived_at: overrides.archived_at ?? null,
    created_at: '2026-02-01T12:00:00Z',
    updated_at: '2026-02-02T12:00:00Z',
    total_count: overrides.total_count ?? 1,
  };
}

function setupMemberships(rows: ReturnType<typeof makeMembershipRow>[]) {
  mockFrom.mockImplementation((table: string) => {
    if (table === 'business_members') {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ data: rows, error: null }),
          }),
        }),
      };
    }
    return {
      select: vi.fn(),
      insert: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    };
  });
}

function SwitchToolbar() {
  const { switchBusiness } = useActiveBusiness();
  return (
    <button type="button" onClick={() => switchBusiness(BIZ_B)}>
      Mudar para B
    </button>
  );
}

function renderCustomersRoute(initialEntry: string, includeSwitcher = false) {
  return render(
    <ConsentProvider>
      <AuthProvider>
        <ActiveBusinessProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            {includeSwitcher && <SwitchToolbar />}
            <Routes>
              <Route path={APP_ROUTES.customers} element={<CustomersPage />} />
              <Route path={`${APP_ROUTES.customers}/:customerId`} element={<CustomerDetailPage />} />
            </Routes>
          </MemoryRouter>
        </ActiveBusinessProvider>
      </AuthProvider>
    </ConsentProvider>
  );
}

describe('Etapa F2 — Módulo de gestão de clientes (Supabase simulado — NÃO comprova RLS real)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
    mockGetSession.mockResolvedValue({
      data: { session: buildSession(USER_A, 'a@brevio.app') },
      error: null,
    });
  });

  // Cadastro válido, normalização de telefone brasileiro e prevenção de campos opcionais vazios
  it('valida e normaliza cadastro com telefone brasileiro e aceita opcionais vazios', async () => {
    const single = vi.fn().mockResolvedValue({
      data: makeCustomerRow({ full_name: 'Carlos Lima', phone: '(11) 99999-0000', email: null, notes: null }),
      error: null,
    });
    const select = vi.fn().mockReturnValue({ single });
    const insert = vi.fn().mockReturnValue({ select });
    mockFrom.mockReturnValue({ insert });

    const res = await createCustomer({
      businessId: BIZ_A,
      role: 'staff', // staff pode cadastrar
      input: { fullName: '  Carlos Lima  ', phone: '11999990000', email: '  ', notes: '' },
    });

    expect(res.ok).toBe(true);
    expect(insert).toHaveBeenCalledWith({
      business_id: BIZ_A,
      full_name: 'Carlos Lima',
      phone: '(11) 99999-0000',
      email: null,
      notes: null,
      is_active: true,
    });
  });

  it('rejeita nome ausente e e-mail inválido antes de chamar o banco', async () => {
    const missingName = await createCustomer({
      businessId: BIZ_A,
      role: 'owner',
      input: { fullName: ' ' },
    });
    expect(missingName.ok).toBe(false);
    expect(missingName.code).toBe('validation_error');

    const badEmail = await createCustomer({
      businessId: BIZ_A,
      role: 'owner',
      input: { fullName: 'Ana Paula', email: 'email-invalido' },
    });
    expect(badEmail.ok).toBe(false);
    expect(badEmail.code).toBe('validation_error');
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('impede clique repetido no formulário de cadastro e atualiza a listagem após sucesso', async () => {
    setupMemberships([makeMembershipRow(BIZ_A, 'Barbearia A', 'owner')]);
    mockRpc.mockResolvedValue({ data: [], error: null });

    let resolveInsert!: (val: { data: unknown; error: null }) => void;
    const single = vi.fn().mockReturnValue(
      new Promise((resolve) => {
        resolveInsert = resolve;
      })
    );
    const select = vi.fn().mockReturnValue({ single });
    const insert = vi.fn().mockReturnValue({ select });

    mockFrom.mockImplementation((table: string) => {
      if (table === 'business_members') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({
                data: [makeMembershipRow(BIZ_A, 'Barbearia A', 'owner')],
                error: null,
              }),
            }),
          }),
        };
      }
      return { insert };
    });

    renderCustomersRoute(APP_ROUTES.customers);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Cadastrar cliente' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar cliente' }));
    fireEvent.change(screen.getByLabelText(/Nome do cliente/i), {
      target: { value: 'Marina Souza' },
    });

    const modalForm = screen.getByLabelText(/Nome do cliente/i).closest('form')!;
    fireEvent.submit(modalForm);
    fireEvent.submit(modalForm);

    expect(insert).toHaveBeenCalledTimes(1);

    mockRpc.mockResolvedValue({ data: [makeCustomerRow()], error: null });
    resolveInsert({ data: makeCustomerRow(), error: null });

    await waitFor(() => {
      expect(screen.getByText(/cadastrado com sucesso/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText('Marina Souza').length).toBeGreaterThan(0);
  });

  // Falha de conexão
  it('trata falha de conexão com mensagem amigável e botão de tentar novamente', async () => {
    setupMemberships([makeMembershipRow(BIZ_A, 'Barbearia A', 'owner')]);
    mockRpc.mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } });

    renderCustomersRoute(APP_ROUTES.customers);

    await waitFor(() => {
      expect(screen.getByText(/Falha de conexão com o servidor/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });

  // Edição válida, cliente inexistente, outro estabelecimento e não envio de business_id
  it('atualiza cliente sem enviar id nem business_id no payload e trata registro inexistente/outro negócio', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: makeCustomerRow({ full_name: 'Marina Atualizada' }),
      error: null,
    });
    const select = vi.fn().mockReturnValue({ maybeSingle });
    const eqBiz = vi.fn().mockReturnValue({ select });
    const eqId = vi.fn().mockReturnValue({ eq: eqBiz });
    const update = vi.fn().mockReturnValue({ eq: eqId });
    mockFrom.mockReturnValue({ update });

    const okRes = await updateCustomer({
      businessId: BIZ_A,
      customerId: CUST_1,
      role: 'manager',
      input: { fullName: 'Marina Atualizada', phone: '(11) 98888-1234', email: 'marina@example.invalid' },
    });
    expect(okRes.ok).toBe(true);
    const payload = update.mock.calls[0][0];
    expect(payload).not.toHaveProperty('id');
    expect(payload).not.toHaveProperty('business_id');
    expect(eqBiz).toHaveBeenCalledWith('business_id', BIZ_A);

    // Simula cliente de outro estabelecimento ou inexistente (RLS/filtro retorna null)
    maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    const notFoundRes = await updateCustomer({
      businessId: BIZ_A,
      customerId: CUST_2,
      role: 'owner',
      input: { fullName: 'Tentativa Cruzada' },
    });
    expect(notFoundRes.ok).toBe(false);
    expect(notFoundRes.code).toBe('not_found');
  });

  // Pesquisa por nome, telefone e e-mail + filtros + paginação server-side
  it('envia pesquisa, filtro de status e paginação corretamente para a RPC parametrizada', async () => {
    mockRpc.mockResolvedValue({
      data: [makeCustomerRow({ total_count: 42 })],
      error: null,
    });

    const res = await listBusinessCustomers({
      businessId: BIZ_A,
      search: '1198888',
      status: 'archived',
      page: 2,
      pageSize: 20,
    });

    expect(res.ok).toBe(true);
    expect(res.data?.totalCount).toBe(42);
    expect(mockRpc).toHaveBeenCalledWith('search_business_customers', {
      p_business_id: BIZ_A,
      p_search: '1198888',
      p_status: 'archived',
      p_page: 2,
      p_page_size: 20,
    });
  });

  // Permissões de menor privilégio: staff não edita nem arquiva
  it('impede staff de editar ou arquivar clientes no serviço e oculta botões na UI', async () => {
    const editRes = await updateCustomer({
      businessId: BIZ_A,
      customerId: CUST_1,
      role: 'staff',
      input: { fullName: 'Edição Staff' },
    });
    expect(editRes.ok).toBe(false);
    expect(editRes.code).toBe('permission_denied');

    const archRes = await setCustomerActiveStatus({
      businessId: BIZ_A,
      customerId: CUST_1,
      role: 'staff',
      isActive: false,
    });
    expect(archRes.ok).toBe(false);
    expect(archRes.code).toBe('permission_denied');

    setupMemberships([makeMembershipRow(BIZ_A, 'Barbearia A', 'staff')]);
    mockRpc.mockResolvedValue({ data: [makeCustomerRow()], error: null });

    renderCustomersRoute(APP_ROUTES.customers);
    await waitFor(() => {
      expect(screen.getAllByText('Marina Souza').length).toBeGreaterThan(0);
    });
    expect(screen.getByRole('button', { name: 'Cadastrar cliente' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar Marina Souza/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Arquivar Marina Souza/i })).not.toBeInTheDocument();
  });

  // Bloqueio de acesso direto por URL a cliente de outro estabelecimento ou UUID inválido
  it('bloqueia acesso direto via URL a registro inválido ou de outro estabelecimento', async () => {
    const invalidRes = await getBusinessCustomerById({
      businessId: BIZ_A,
      customerId: 'nao-e-uuid',
    });
    expect(invalidRes.ok).toBe(false);
    expect(invalidRes.code).toBe('not_found');

    setupMemberships([makeMembershipRow(BIZ_A, 'Barbearia A', 'owner')]);
    mockFrom.mockImplementation((table: string) => {
      if (table === 'business_members') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({
                data: [makeMembershipRow(BIZ_A, 'Barbearia A', 'owner')],
                error: null,
              }),
            }),
          }),
        };
      }
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            }),
          }),
        }),
      };
    });

    renderCustomersRoute(`${APP_ROUTES.customers}/${CUST_2}`);
    await waitFor(() => {
      expect(screen.getByText(/Acesso indisponível/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/não encontrado ou sem permissão/i)).toBeInTheDocument();
  });

  // Troca de estabelecimento limpa lista anterior imediatamente e recarrega do novo business_id
  it('limpa clientes do estabelecimento anterior ao alternar o estabelecimento ativo', async () => {
    setupMemberships([
      makeMembershipRow(BIZ_A, 'Barbearia A', 'owner'),
      makeMembershipRow(BIZ_B, 'Pizzaria B', 'owner'),
    ]);

    mockRpc.mockImplementation(async (_fn: string, args: { p_business_id: string }) => {
      if (args.p_business_id === BIZ_A) {
        return { data: [makeCustomerRow({ business_id: BIZ_A, full_name: 'Cliente Exclusivo A' })], error: null };
      }
      return { data: [makeCustomerRow({ id: CUST_2, business_id: BIZ_B, full_name: 'Cliente Exclusivo B' })], error: null };
    });

    renderCustomersRoute(APP_ROUTES.customers, true);
    await waitFor(() => {
      expect(screen.getAllByText('Cliente Exclusivo A').length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Mudar para B' }));

    await waitFor(() => {
      expect(screen.getAllByText('Cliente Exclusivo B').length).toBeGreaterThan(0);
    });
    expect(screen.queryByText('Cliente Exclusivo A')).not.toBeInTheDocument();
  });

  // Arquivamento e reativação autorizados
  it('permite arquivar e reativar cliente com confirmação e filtro de status', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: makeCustomerRow({ is_active: false, archived_at: '2026-02-05T10:00:00Z' }),
      error: null,
    });
    const select = vi.fn().mockReturnValue({ maybeSingle });
    const eqBiz = vi.fn().mockReturnValue({ select });
    const eqId = vi.fn().mockReturnValue({ eq: eqBiz });
    const update = vi.fn().mockReturnValue({ eq: eqId });
    mockFrom.mockReturnValue({ update });

    const archiveRes = await setCustomerActiveStatus({
      businessId: BIZ_A,
      customerId: CUST_1,
      role: 'manager',
      isActive: false,
    });
    expect(archiveRes.ok).toBe(true);
    expect(archiveRes.data?.isActive).toBe(false);
    expect(update).toHaveBeenCalledWith({ is_active: false });

    maybeSingle.mockResolvedValueOnce({
      data: makeCustomerRow({ is_active: true, archived_at: null }),
      error: null,
    });
    const reactivateRes = await setCustomerActiveStatus({
      businessId: BIZ_A,
      customerId: CUST_1,
      role: 'owner',
      isActive: true,
    });
    expect(reactivateRes.ok).toBe(true);
    expect(reactivateRes.data?.isActive).toBe(true);
    expect(update).toHaveBeenCalledWith({ is_active: true });
  });
});
