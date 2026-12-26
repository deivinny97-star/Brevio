import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConsentProvider } from '@/src/app/providers/ConsentProvider';
import { AuthProvider } from '@/src/app/providers/AuthProvider';
import { ActiveBusinessProvider } from '@/src/app/providers/ActiveBusinessProvider';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import { ServicesPage } from './ServicesPage';
import { ProductsPage } from './ProductsPage';
import { ProductFormModal } from './ProductFormModal';
import { CategoriesPage } from './CategoriesPage';
import { InventoryPage } from '@/src/modules/inventory/InventoryPage';
import {
  createCategory,
  updateCategory,
} from '@/src/services/catalog/catalogCategoriesService';
import {
  createService,
  listBusinessServices,
  setServiceActiveStatus,
  updateService,
} from '@/src/services/catalog/servicesService';
import {
  createProduct,
  listBusinessProducts,
  updateProduct,
} from '@/src/services/catalog/productsService';
import {
  listInventoryMovements,
  recordInventoryMovement,
} from '@/src/services/inventory/inventoryService';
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
const CAT_1 = '40000000-0000-0000-0000-000000000001';
const SVC_1 = '50000000-0000-0000-0000-000000000001';
const PROD_1 = '60000000-0000-0000-0000-000000000001';
const MOV_1 = '70000000-0000-0000-0000-000000000001';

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

function renderCatalogRoute(initialEntry: string, includeSwitcher = false) {
  return render(
    <ConsentProvider>
      <AuthProvider>
        <ActiveBusinessProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            {includeSwitcher && <SwitchToolbar />}
            <Routes>
              <Route path={APP_ROUTES.services} element={<ServicesPage />} />
              <Route path={APP_ROUTES.products} element={<ProductsPage />} />
              <Route path={APP_ROUTES.categories} element={<CategoriesPage />} />
              <Route path={APP_ROUTES.inventory} element={<InventoryPage />} />
            </Routes>
          </MemoryRouter>
        </ActiveBusinessProvider>
      </AuthProvider>
    </ConsentProvider>
  );
}

function makeProductRow(overrides: Record<string, unknown> = {}) {
  return {
    id: PROD_1,
    business_id: BIZ_A,
    category_id: CAT_1,
    category_name: 'Cuidados',
    sku: 'POM-01',
    barcode: '7890001112223',
    name: 'Pomada Modeladora',
    description: 'Fixação média',
    price_cents: 4500,
    cost_cents: 2200,
    track_inventory: true,
    stock_quantity: 10,
    min_stock_quantity: 4,
    is_active: true,
    archived_at: null,
    created_at: '2026-02-01T10:00:00Z',
    updated_at: '2026-02-01T10:00:00Z',
    total_count: 1,
    ...overrides,
  };
}

function makeServiceRow(overrides: Record<string, unknown> = {}) {
  return {
    id: SVC_1,
    business_id: BIZ_A,
    category_id: CAT_1,
    category_name: 'Cortes',
    name: 'Corte Clássico',
    description: 'Tesoura e máquina',
    duration_minutes: 40,
    price_cents: 5000,
    is_active: true,
    archived_at: null,
    created_at: '2026-02-01T10:00:00Z',
    updated_at: '2026-02-01T10:00:00Z',
    total_count: 1,
    ...overrides,
  };
}

function makeMovementRow(overrides: Record<string, unknown> = {}) {
  return {
    id: MOV_1,
    business_id: BIZ_A,
    product_id: PROD_1,
    product_name: 'Pomada Modeladora',
    product_sku: 'POM-01',
    movement_type: 'in',
    quantity: 5,
    previous_balance: 10,
    new_balance: 15,
    reason: 'Reposição semanal',
    created_by: USER_A,
    responsible_name: 'Owner A',
    created_at: '2026-02-02T14:00:00Z',
    was_duplicate: false,
    total_count: 1,
    ...overrides,
  };
}

describe('Etapa F3 — Serviços, produtos, categorias e estoque (Supabase simulado — NÃO comprova RLS real)', () => {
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

  // Serviços: validação, cadastro, edição, pesquisa e desativação
  it('valida preço não negativo, duração válida e cadastra/edita/desativa serviço sem enviar business_id no update', async () => {
    const negPrice = await createService({
      businessId: BIZ_A,
      role: 'owner',
      input: { name: 'Corte', price: '-10,00' },
    });
    expect(negPrice.ok).toBe(false);
    expect(negPrice.code).toBe('validation_error');

    const badDuration = await createService({
      businessId: BIZ_A,
      role: 'owner',
      input: { name: 'Corte', price: '40,00', durationMinutes: '0' },
    });
    expect(badDuration.ok).toBe(false);
    expect(badDuration.code).toBe('validation_error');

    const single = vi.fn().mockResolvedValue({ data: makeServiceRow(), error: null });
    const insert = vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ single }) });
    const maybeSingle = vi.fn().mockResolvedValue({ data: makeServiceRow({ price_cents: 5500 }), error: null });
    const eqBiz = vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ maybeSingle }) });
    const eqId = vi.fn().mockReturnValue({ eq: eqBiz });
    const update = vi.fn().mockReturnValue({ eq: eqId });
    mockFrom.mockReturnValue({ insert, update });

    const created = await createService({
      businessId: BIZ_A,
      role: 'manager',
      input: { name: '  Corte Clássico  ', price: '50,00', durationMinutes: '40', categoryId: CAT_1 },
    });
    expect(created.ok).toBe(true);
    expect(insert).toHaveBeenCalledWith({
      business_id: BIZ_A,
      category_id: CAT_1,
      name: 'Corte Clássico',
      description: null,
      price_cents: 5000,
      duration_minutes: 40,
      is_active: true,
    });

    const updated = await updateService({
      businessId: BIZ_A,
      serviceId: SVC_1,
      role: 'owner',
      input: { name: 'Corte Clássico', price: '55,00', durationMinutes: '45' },
    });
    expect(updated.ok).toBe(true);
    expect(update.mock.calls[0][0]).not.toHaveProperty('business_id');
    expect(update.mock.calls[0][0]).not.toHaveProperty('id');

    maybeSingle.mockResolvedValueOnce({ data: makeServiceRow({ is_active: false }), error: null });
    const deactivated = await setServiceActiveStatus({
      businessId: BIZ_A,
      serviceId: SVC_1,
      role: 'owner',
      isActive: false,
    });
    expect(deactivated.ok).toBe(true);
    expect(deactivated.data?.isActive).toBe(false);
  });

  it('envia busca, filtro de categoria, status e paginação corretamente para search_business_services', async () => {
    mockRpc.mockResolvedValue({ data: [makeServiceRow({ total_count: 25 })], error: null });
    const res = await listBusinessServices({
      businessId: BIZ_A,
      search: 'Corte',
      categoryId: CAT_1,
      status: 'active',
      page: 2,
      pageSize: 20,
    });
    expect(res.ok).toBe(true);
    expect(res.data?.totalCount).toBe(25);
    expect(mockRpc).toHaveBeenCalledWith('search_business_services', {
      p_business_id: BIZ_A,
      p_search: 'Corte',
      p_category_id: CAT_1,
      p_status: 'active',
      p_page: 2,
      p_page_size: 20,
    });
  });

  // Produtos: cadastro atômico com saldo inicial, opcionais e update sem stock_quantity
  it('cadastra produto via RPC atômica e nunca envia stock_quantity ou business_id no update', async () => {
    mockRpc.mockResolvedValue({ data: [makeProductRow()], error: null });

    const created = await createProduct({
      businessId: BIZ_A,
      role: 'owner',
      input: {
        name: 'Pomada Modeladora',
        price: '45,00',
        cost: '22,00',
        sku: 'POM-01',
        barcode: '7890001112223',
        categoryId: CAT_1,
        trackInventory: true,
        minStockQuantity: '4',
        initialStock: '10',
      },
      idempotencyKey: 'init-test-key-01',
    });

    expect(created.ok).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith('create_product_with_initial_stock', {
      p_business_id: BIZ_A,
      p_name: 'Pomada Modeladora',
      p_description: null,
      p_category_id: CAT_1,
      p_sku: 'POM-01',
      p_barcode: '7890001112223',
      p_price_cents: 4500,
      p_cost_cents: 2200,
      p_track_inventory: true,
      p_min_stock_quantity: 4,
      p_initial_stock: 10,
      p_idempotency_key: 'init-test-key-01',
    });

    const maybeSingle = vi.fn().mockResolvedValue({ data: makeProductRow({ price_cents: 4900 }), error: null });
    const eqBiz = vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ maybeSingle }) });
    const update = vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: eqBiz }) });
    mockFrom.mockReturnValue({ update });

    const updated = await updateProduct({
      businessId: BIZ_A,
      productId: PROD_1,
      role: 'manager',
      input: {
        name: 'Pomada Modeladora',
        price: '49,00',
        trackInventory: true,
        minStockQuantity: '5',
      },
    });
    expect(updated.ok).toBe(true);
    const updatePayload = update.mock.calls[0][0];
    expect(updatePayload).not.toHaveProperty('stock_quantity');
    expect(updatePayload).not.toHaveProperty('business_id');
    expect(updatePayload).not.toHaveProperty('id');
  });

  it('rejeita custo negativo e preço inválido em produtos e aceita SKU/código de barras vazios', async () => {
    const negCost = await createProduct({
      businessId: BIZ_A,
      role: 'owner',
      input: { name: 'Camiseta', price: '80,00', cost: '-5,00', trackInventory: true },
    });
    expect(negCost.ok).toBe(false);
    expect(negCost.code).toBe('validation_error');

    mockRpc.mockResolvedValue({ data: [makeProductRow({ sku: null, barcode: null })], error: null });
    const okOptional = await createProduct({
      businessId: BIZ_A,
      role: 'owner',
      input: { name: 'Lanche Artesanal', price: '28,90', trackInventory: false },
    });
    expect(okOptional.ok).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith(
      'create_product_with_initial_stock',
      expect.objectContaining({
        p_sku: null,
        p_barcode: null,
        p_track_inventory: false,
        p_initial_stock: 0,
        p_idempotency_key: null,
      })
    );
  });

  // Categorias
  it('valida nome e bloqueia staff ao criar ou editar categoria', async () => {
    const denied = await createCategory({
      businessId: BIZ_A,
      role: 'staff',
      input: { name: 'Bebidas', scope: 'product' },
    });
    expect(denied.ok).toBe(false);
    expect(denied.code).toBe('permission_denied');

    const deniedEdit = await updateCategory({
      businessId: BIZ_A,
      categoryId: CAT_1,
      role: 'staff',
      input: { name: 'Bebidas', scope: 'product' },
    });
    expect(deniedEdit.ok).toBe(false);
    expect(deniedEdit.code).toBe('permission_denied');
  });

  // Estoque: entrada, saída, ajuste, idempotência, quantidade inválida e bloqueio de staff
  it('registra movimentação com idempotência e bloqueia quantidade inválida ou papel staff', async () => {
    const staffAttempt = await recordInventoryMovement({
      businessId: BIZ_A,
      role: 'staff',
      input: {
        productId: PROD_1,
        movementType: 'in',
        quantity: '5',
        reason: 'Tentativa staff',
        idempotencyKey: 'mov-staff-0001',
      },
    });
    expect(staffAttempt.ok).toBe(false);
    expect(staffAttempt.code).toBe('permission_denied');

    const zeroIn = await recordInventoryMovement({
      businessId: BIZ_A,
      role: 'owner',
      input: {
        productId: PROD_1,
        movementType: 'in',
        quantity: '0',
        reason: 'Entrada zerada',
        idempotencyKey: 'mov-zero-0001',
      },
    });
    expect(zeroIn.ok).toBe(false);
    expect(zeroIn.code).toBe('validation_error');

    const negAdjust = await recordInventoryMovement({
      businessId: BIZ_A,
      role: 'owner',
      input: {
        productId: PROD_1,
        movementType: 'adjustment',
        quantity: '-2',
        reason: 'Ajuste negativo',
        idempotencyKey: 'mov-neg-0001',
      },
    });
    expect(negAdjust.ok).toBe(false);
    expect(negAdjust.code).toBe('validation_error');

    mockRpc.mockResolvedValue({ data: [makeMovementRow()], error: null });
    const okMove = await recordInventoryMovement({
      businessId: BIZ_A,
      role: 'manager',
      input: {
        productId: PROD_1,
        movementType: 'in',
        quantity: '5',
        reason: 'Reposição semanal',
        idempotencyKey: 'mov-ok-000001',
      },
    });
    expect(okMove.ok).toBe(true);
    expect(okMove.data?.newBalance).toBe(15);
    expect(mockRpc).toHaveBeenCalledWith('record_inventory_movement', {
      p_business_id: BIZ_A,
      p_product_id: PROD_1,
      p_movement_type: 'in',
      p_quantity: 5,
      p_reason: 'Reposição semanal',
      p_idempotency_key: 'mov-ok-000001',
    });

    // Histórico de movimentações
    mockRpc.mockResolvedValue({ data: [makeMovementRow({ total_count: 1 })], error: null });
    const history = await listInventoryMovements({
      businessId: BIZ_A,
      productId: PROD_1,
      movementType: 'all',
      page: 1,
      pageSize: 20,
    });
    expect(history.ok).toBe(true);
    expect(history.data?.items[0].responsibleName).toBe('Owner A');
  });

  // UI: modal de estoque bloqueia saída maior que o saldo disponível
  it('bloqueia saída maior que o saldo disponível na interface de Estoque', async () => {
    setupMemberships([makeMembershipRow(BIZ_A, 'Barbearia A', 'owner')]);
    mockRpc.mockImplementation(async (fn: string) => {
      if (fn === 'search_business_products') {
        return { data: [makeProductRow({ stock_quantity: 3 })], error: null };
      }
      return { data: [], error: null };
    });

    renderCatalogRoute(APP_ROUTES.inventory);
    await waitFor(() => {
      expect(screen.getAllByText('Pomada Modeladora').length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Saída de Pomada Modeladora' }));
    fireEvent.change(screen.getByLabelText(/Quantidade de saída/i), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText(/Motivo/i), { target: { value: 'Venda balcão' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar movimentação' }));

    await waitFor(() => {
      expect(screen.getByText(/Estoque insuficiente/i)).toBeInTheDocument();
    });
    expect(mockRpc).not.toHaveBeenCalledWith('record_inventory_movement', expect.anything());
  });

  // UI: staff vê modo somente leitura em Serviços e Estoque
  it('oculta botões de escrita e movimentação para staff em Serviços e Estoque', async () => {
    setupMemberships([makeMembershipRow(BIZ_A, 'Barbearia A', 'staff')]);
    mockRpc.mockImplementation(async (fn: string) => {
      if (fn === 'search_business_services') return { data: [makeServiceRow()], error: null };
      if (fn === 'search_business_products') return { data: [makeProductRow()], error: null };
      return { data: [], error: null };
    });

    const { unmount } = renderCatalogRoute(APP_ROUTES.services);
    await waitFor(() => {
      expect(screen.getAllByText('Corte Clássico').length).toBeGreaterThan(0);
    });
    expect(screen.queryByRole('button', { name: 'Cadastrar serviço' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar Corte Clássico/i })).not.toBeInTheDocument();
    unmount();

    renderCatalogRoute(APP_ROUTES.inventory);
    await waitFor(() => {
      expect(screen.getAllByText('Pomada Modeladora').length).toBeGreaterThan(0);
    });
    expect(screen.queryByRole('button', { name: /Entrada de Pomada Modeladora/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ajuste de Pomada Modeladora/i })).not.toBeInTheDocument();
  });

  // Troca de estabelecimento limpa lista anterior imediatamente
  it('limpa produtos do estabelecimento anterior ao alternar o estabelecimento ativo', async () => {
    setupMemberships([
      makeMembershipRow(BIZ_A, 'Loja A', 'owner'),
      makeMembershipRow(BIZ_B, 'Loja B', 'owner'),
    ]);
    mockRpc.mockImplementation(async (fn: string, args: { p_business_id: string }) => {
      if (fn === 'search_business_products') {
        if (args.p_business_id === BIZ_A) {
          return { data: [makeProductRow({ business_id: BIZ_A, name: 'Produto Exclusivo A' })], error: null };
        }
        return { data: [makeProductRow({ id: '60000000-0000-0000-0000-000000000002', business_id: BIZ_B, name: 'Produto Exclusivo B' })], error: null };
      }
      return { data: [], error: null };
    });

    renderCatalogRoute(APP_ROUTES.products, true);
    await waitFor(() => {
      expect(screen.getAllByText('Produto Exclusivo A').length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Mudar para B' }));

    await waitFor(() => {
      expect(screen.getAllByText('Produto Exclusivo B').length).toBeGreaterThan(0);
    });
    expect(screen.queryByText('Produto Exclusivo A')).not.toBeInTheDocument();
  });

  // Filtro de estoque baixo enviado corretamente para busca de produtos
  it('envia filtro de estoque baixo e busca para search_business_products e exibe erro de rede', async () => {
    mockRpc.mockResolvedValue({ data: [makeProductRow({ total_count: 3 })], error: null });
    const res = await listBusinessProducts({
      businessId: BIZ_A,
      search: 'POM',
      stockFilter: 'low',
      status: 'active',
      page: 1,
      pageSize: 20,
    });
    expect(res.ok).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith('search_business_products', {
      p_business_id: BIZ_A,
      p_search: 'POM',
      p_category_id: null,
      p_status: 'active',
      p_stock_filter: 'low',
      p_page: 1,
      p_page_size: 20,
    });

    setupMemberships([makeMembershipRow(BIZ_A, 'Loja A', 'owner')]);
    mockRpc.mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } });
    renderCatalogRoute(APP_ROUTES.categories);
    await waitFor(() => {
      expect(screen.getByText(/Falha de conexão com o servidor/i)).toBeInTheDocument();
    });
  });

  it('ProductFormModal ativa rolagem interna com botões no rodapé nos modos criar e editar', async () => {
    const onSubmit = vi.fn().mockResolvedValue({ ok: true });
    const { rerender } = render(
      <ProductFormModal
        open={true}
        mode="create"
        categories={[]}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />
    );

    const createDialog = screen.getByRole('dialog', { name: 'Cadastrar produto' });
    const createPanel = createDialog.firstElementChild as HTMLElement;
    expect(createPanel.className).toContain('max-h-[calc(100dvh-2rem)]');
    expect(createPanel.className).toContain('flex-col');

    const createBody = createPanel.children[1] as HTMLElement;
    expect(createBody.className).toContain('overflow-y-auto');

    const createSubmit = screen.getByRole('button', { name: 'Cadastrar produto' });
    const createForm = createBody.querySelector('form') as HTMLFormElement;
    expect(createForm.id).toBeTruthy();
    expect(createSubmit.getAttribute('form')).toBe(createForm.id);

    fireEvent.change(screen.getByLabelText(/Nome do produto/i), { target: { value: 'Sabonete Teste' } });
    fireEvent.change(screen.getByLabelText(/Preço de venda/i), { target: { value: '19,90' } });
    fireEvent.change(screen.getByLabelText(/Descrição/i), { target: { value: 'Descrição no fim do modal' } });
    fireEvent.click(createSubmit);

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Sabonete Teste',
          price: '19,90',
          description: 'Descrição no fim do modal',
        }),
        expect.any(String)
      );
    });

    onSubmit.mockClear();
    rerender(
      <ProductFormModal
        open={true}
        mode="edit"
        initialProduct={{
          id: PROD_1,
          businessId: BIZ_A,
          categoryId: null,
          categoryName: null,
          sku: 'SKU-1',
          barcode: null,
          name: 'Produto Editável',
          description: 'Desc antiga',
          priceCents: 2500,
          costCents: null,
          trackInventory: true,
          stockQuantity: 4,
          minStockQuantity: 1,
          isActive: true,
          archivedAt: null,
          createdAt: '2026-02-01T10:00:00Z',
          updatedAt: '2026-02-01T10:00:00Z',
        }}
        categories={[]}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />
    );

    const editDialog = screen.getByRole('dialog', { name: 'Editar produto' });
    const editPanel = editDialog.firstElementChild as HTMLElement;
    expect(editPanel.className).toContain('max-h-[calc(100dvh-2rem)]');
    const editSubmit = screen.getByRole('button', { name: 'Salvar alterações' });
    const editForm = editPanel.querySelector('form') as HTMLFormElement;
    expect(editSubmit.getAttribute('form')).toBe(editForm.id);

    fireEvent.click(editSubmit);
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Produto Editável', price: '25,00' }),
        undefined
      );
    });
  });
});
