import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getBusinessPermissions } from '@/src/lib/permissions';
import {
  formatElapsedMinutes,
  getSegmentOperationalModule,
  resolveDashboardDateRange,
} from '@/src/lib/operationsValidation';
import { DashboardPage } from '@/src/modules/dashboard/DashboardPage';
import { AppointmentsPage } from './AppointmentsPage';
import { SalesPage } from './SalesPage';
import { WorkOrdersPage } from './WorkOrdersPage';
import { FoodOrdersPage } from './FoodOrdersPage';
import type { BusinessRecord, BusinessRole, DashboardSummary, SegmentSlug } from '@/src/types/domain';
import { getSegmentBySlug } from '@/src/segments/registry';

/**
 * ATENÇÃO: Estes testes executam com mocks locais do cliente/serviços.
 * Eles validam lógica de interface, permissões de UX e estados honestos,
 * mas NÃO comprovam execução real de RLS, triggers ou constraints PostgreSQL.
 */

const mockUseAuth = vi.fn();
const mockUseActiveBusiness = vi.fn();
const mockFetchDashboard = vi.fn();
const mockListAppointments = vi.fn();
const mockCreateAppointment = vi.fn();
const mockRescheduleAppointment = vi.fn();
const mockListProfessionals = vi.fn();
const mockListBusinessHours = vi.fn();
const mockListUnavailableDates = vi.fn();
const mockListCustomerPets = vi.fn();
const mockListCustomerVehicles = vi.fn();
const mockListProducts = vi.fn();
const mockListServices = vi.fn();
const mockListCustomers = vi.fn();
const mockListVariants = vi.fn();
const mockListSales = vi.fn();
const mockListWorkOrders = vi.fn();
const mockListFoodOrders = vi.fn();
const mockListDiningTables = vi.fn();
const mockListProductModifiers = vi.fn();
const mockCreateFoodOrder = vi.fn();
const mockChangeFoodOrderStatus = vi.fn();

vi.mock('@/src/hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/src/hooks/useActiveBusiness', () => ({
  useActiveBusiness: () => mockUseActiveBusiness(),
}));

vi.mock('@/src/services/dashboard/dashboardService', () => ({
  fetchBusinessDashboardSummary: (...args: unknown[]) => mockFetchDashboard(...args),
}));

vi.mock('@/src/services/customers/customersService', () => ({
  listBusinessCustomers: (...args: unknown[]) => mockListCustomers(...args),
}));

vi.mock('@/src/services/catalog/productsService', () => ({
  listBusinessProducts: (...args: unknown[]) => mockListProducts(...args),
}));

vi.mock('@/src/services/catalog/servicesService', () => ({
  listBusinessServices: (...args: unknown[]) => mockListServices(...args),
}));

vi.mock('@/src/services/operations/appointmentsService', () => ({
  listAppointments: (...args: unknown[]) => mockListAppointments(...args),
  createAppointment: (...args: unknown[]) => mockCreateAppointment(...args),
  rescheduleAppointment: (...args: unknown[]) => mockRescheduleAppointment(...args),
  changeAppointmentStatus: vi.fn(),
  listProfessionals: (...args: unknown[]) => mockListProfessionals(...args),
  createProfessional: vi.fn(),
  setProfessionalActiveStatus: vi.fn(),
  listBusinessHours: (...args: unknown[]) => mockListBusinessHours(...args),
  saveBusinessHour: vi.fn(),
  listUnavailableDates: (...args: unknown[]) => mockListUnavailableDates(...args),
  addUnavailableDate: vi.fn(),
  removeUnavailableDate: vi.fn(),
  listCustomerPets: (...args: unknown[]) => mockListCustomerPets(...args),
  createCustomerPet: vi.fn(),
  listCustomerVehicles: (...args: unknown[]) => mockListCustomerVehicles(...args),
  createCustomerVehicle: vi.fn(),
}));

vi.mock('@/src/services/operations/salesService', () => ({
  listProductVariants: (...args: unknown[]) => mockListVariants(...args),
  createProductVariant: vi.fn(),
  recordVariantStockMovement: vi.fn(),
  listSales: (...args: unknown[]) => mockListSales(...args),
  createSale: vi.fn(),
  cancelSale: vi.fn(),
}));

vi.mock('@/src/services/operations/workOrdersService', () => ({
  listWorkOrders: (...args: unknown[]) => mockListWorkOrders(...args),
  createWorkOrder: vi.fn(),
  addWorkOrderItem: vi.fn(),
  removeWorkOrderItem: vi.fn(),
  changeWorkOrderStatus: vi.fn(),
}));

vi.mock('@/src/services/operations/foodOrdersService', () => ({
  listFoodOrders: (...args: unknown[]) => mockListFoodOrders(...args),
  listDiningTables: (...args: unknown[]) => mockListDiningTables(...args),
  listProductModifiers: (...args: unknown[]) => mockListProductModifiers(...args),
  createDiningTable: vi.fn(),
  updateDiningTableStatus: vi.fn(),
  createProductModifier: vi.fn(),
  createFoodOrder: (...args: unknown[]) => mockCreateFoodOrder(...args),
  changeFoodOrderStatus: (...args: unknown[]) => mockChangeFoodOrderStatus(...args),
}));

const BIZ_ID = '10000000-0000-0000-0000-0000000000a1';

function buildBusiness(segmentSlug: SegmentSlug, role: BusinessRole = 'owner'): BusinessRecord {
  const seg = getSegmentBySlug(segmentSlug);
  return {
    id: BIZ_ID,
    ownerId: '00000000-0000-0000-0000-0000000000a1',
    segmentId: 'seg-1',
    segmentSlug,
    segmentName: seg?.name ?? segmentSlug,
    moduleKey: seg?.moduleKey ?? 'retail',
    name: `Unidade ${seg?.name ?? segmentSlug}`,
    description: null,
    legalName: null,
    phone: null,
    email: null,
    address: null,
    city: 'São Paulo',
    state: 'SP',
    postalCode: null,
    timezone: 'America/Sao_Paulo',
    isActive: true,
    membershipId: 'mem-1',
    role,
    createdAt: '2026-01-01T10:00:00Z',
    updatedAt: '2026-01-01T10:00:00Z',
  };
}

function buildSummary(segmentSlug: SegmentSlug): DashboardSummary {
  return {
    segmentSlug,
    timezone: 'America/Sao_Paulo',
    period: { startDate: '2026-12-01', endDate: '2026-12-24' },
    counts: {
      activeCustomers: 42,
      activeServices: 12,
      activeProducts: 18,
      trackedProducts: 15,
      lowStockProducts: 2,
      outOfStockProducts: 1,
    },
    financial: {
      revenueCents: 150000,
      expensesCents: 40000,
      netCents: 110000,
      transactionCount: 19,
    },
    revenueByDay: [
      { date: '2026-12-23', revenueCents: 50000, expensesCents: 10000 },
      { date: '2026-12-24', revenueCents: 100000, expensesCents: 30000 },
    ],
    inventoryMovements: { inCount: 5, outCount: 8, adjustmentCount: 1 },
    appointments: {
      total: 10,
      todayCount: 3,
      scheduled: 2,
      confirmed: 3,
      inProgress: 1,
      completed: 4,
      canceled: 0,
      noShow: 0,
      vehiclesServed: 2,
      revenueCents: 80000,
      topServices: [{ name: 'Corte Masculino', quantity: 6, revenueCents: 30000 }],
    },
    sales: {
      count: 14,
      canceledCount: 1,
      revenueCents: 92000,
      itemsSold: 27,
      topProducts: [{ name: 'Camiseta Básica', quantity: 9, revenueCents: 45000 }],
      topCategories: [{ name: 'Vestuário', quantity: 9, revenueCents: 45000 }],
    },
    workOrders: {
      openCount: 4,
      evaluatingCount: 1,
      awaitingApprovalCount: 2,
      awaitingPartsCount: 1,
      inProgressCount: 3,
      completedCount: 5,
      deliveredCount: 4,
      canceledCount: 0,
      vehiclesInService: 11,
      partsUsedQty: 14,
      revenueCents: 210000,
    },
    foodOrders: {
      total: 25,
      receivedCount: 2,
      confirmedCount: 3,
      preparingCount: 4,
      readyCount: 1,
      outForDeliveryCount: 2,
      completedCount: 12,
      canceledCount: 1,
      revenueCents: 175000,
      occupiedTables: 6,
      totalTables: 12,
      topProducts: [{ name: 'Pizza Margherita', quantity: 11, revenueCents: 66000 }],
      topModifiers: [{ name: 'Borda Catupiry', quantity: 7, revenueCents: 7000 }],
    },
    recentActivities: [
      { id: 'act-1', action: 'sale_created', entityType: 'sales', createdAt: '2026-12-24T12:00:00Z' },
    ],
  };
}

function setupContext(
  segmentSlug: SegmentSlug,
  role: BusinessRole = 'owner',
  configured = true
) {
  const business = buildBusiness(segmentSlug, role);
  mockUseAuth.mockReturnValue({
    user: { id: business.ownerId, email: 'dono@brevio.app' },
    supabaseStatus: { configured, url: configured ? 'https://test.supabase.co' : '', anonKeyPresent: configured },
    selectedSegmentSlug: segmentSlug,
    signOut: vi.fn().mockResolvedValue({ ok: true }),
  });
  mockUseActiveBusiness.mockReturnValue({
    activeBusiness: business,
    activeSegment: getSegmentBySlug(segmentSlug) ?? null,
    businesses: [business],
    permissions: getBusinessPermissions(role),
    loading: false,
    switchVersion: 1,
    selectBusiness: vi.fn(),
  });
}

describe('Etapas F4 e F5 — Helpers, Dashboard e Módulos Operacionais (mocked)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockListCustomers.mockResolvedValue({ ok: true, data: { items: [], totalCount: 0, page: 1, pageSize: 50 } });
    mockListProducts.mockResolvedValue({ ok: true, data: { items: [], totalCount: 0, page: 1, pageSize: 50 } });
    mockListServices.mockResolvedValue({ ok: true, data: { items: [], totalCount: 0, page: 1, pageSize: 50 } });
    mockListProfessionals.mockResolvedValue({ ok: true, data: [] });
    mockListBusinessHours.mockResolvedValue({ ok: true, data: [] });
    mockListUnavailableDates.mockResolvedValue({ ok: true, data: [] });
    mockListCustomerPets.mockResolvedValue({ ok: true, data: [] });
    mockListCustomerVehicles.mockResolvedValue({ ok: true, data: [] });
    mockListAppointments.mockResolvedValue({ ok: true, data: [] });
    mockListVariants.mockResolvedValue({ ok: true, data: [] });
    mockListSales.mockResolvedValue({ ok: true, data: [] });
    mockListWorkOrders.mockResolvedValue({ ok: true, data: [] });
    mockListFoodOrders.mockResolvedValue({ ok: true, data: [] });
    mockListDiningTables.mockResolvedValue({ ok: true, data: [] });
    mockListProductModifiers.mockResolvedValue({ ok: true, data: [] });
    mockCreateFoodOrder.mockResolvedValue({ ok: true, data: 'fo-new' });
    mockRescheduleAppointment.mockResolvedValue({ ok: true, data: undefined });
    mockChangeFoodOrderStatus.mockResolvedValue({ ok: true, data: undefined });
  });

  it('mapeia corretamente todos os 12 segmentos para seu módulo operacional', () => {
    expect(getSegmentOperationalModule('barbershop')).toBe('appointments');
    expect(getSegmentOperationalModule('beauty-salon')).toBe('appointments');
    expect(getSegmentOperationalModule('aesthetics-clinic')).toBe('appointments');
    expect(getSegmentOperationalModule('pet-shop')).toBe('appointments');
    expect(getSegmentOperationalModule('car-wash')).toBe('appointments');
    expect(getSegmentOperationalModule('clothing-store')).toBe('sales');
    expect(getSegmentOperationalModule('shoe-store')).toBe('sales');
    expect(getSegmentOperationalModule('mini-market')).toBe('sales');
    expect(getSegmentOperationalModule('workshop')).toBe('workOrders');
    expect(getSegmentOperationalModule('restaurant')).toBe('foodOrders');
    expect(getSegmentOperationalModule('pizzeria')).toBe('foodOrders');
    expect(getSegmentOperationalModule('snack-bar')).toBe('foodOrders');
  });

  it('ordena intervalo personalizado e formata tempo decorrido', () => {
    const range = resolveDashboardDateRange('custom', 'America/Sao_Paulo', '2026-12-20', '2026-12-05');
    expect(range.startDate).toBe('2026-12-05');
    expect(range.endDate).toBe('2026-12-20');

    const tenMinAgo = new Date(Date.now() - 10 * 60_000).toISOString();
    expect(formatElapsedMinutes(tenMinAgo)).toBe('10 min');
  });

  it('DashboardPage exibe aviso honesto sem dados falsos quando Supabase não está conectado', () => {
    setupContext('barbershop', 'owner', false);
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/não conectado/i)).toBeInTheDocument();
    expect(mockFetchDashboard).not.toHaveBeenCalled();
  });

  it('DashboardPage renderiza métricas adaptadas ao segmento oficina', async () => {
    setupContext('workshop', 'owner', true);
    mockFetchDashboard.mockResolvedValue({ ok: true, data: buildSummary('workshop') });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('42')).toBeInTheDocument();
    });
    expect(screen.getAllByText(/Ordens/i).length).toBeGreaterThan(0);
    expect(mockFetchDashboard).toHaveBeenCalled();
  });

  it('AppointmentsPage exibe estado honesto quando Supabase não está configurado', () => {
    setupContext('barbershop', 'owner', false);
    render(
      <MemoryRouter>
        <AppointmentsPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/Banco de dados Supabase não conectado/i)).toBeInTheDocument();
  });

  it('AppointmentsPage exibe erro quando uma consulta auxiliar falha (H1.3)', async () => {
    setupContext('barbershop', 'owner', true);
    mockListAppointments.mockResolvedValue({ ok: true, data: [] });
    mockListProfessionals.mockResolvedValue({
      ok: false,
      code: 'network_error',
      error: 'Não foi possível carregar os profissionais.',
      retryable: true,
    });

    render(
      <MemoryRouter>
        <AppointmentsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Não foi possível carregar os profissionais\./i)).toBeInTheDocument();
    });
  });

  it('SalesPage oculta campo de desconto para funcionário (staff)', async () => {
    setupContext('clothing-store', 'staff', true);
    mockListProducts.mockResolvedValue({
      ok: true,
      data: {
        items: [
          {
            id: 'prod-1',
            businessId: BIZ_ID,
            categoryId: null,
            categoryName: null,
            sku: 'CAM-01',
            barcode: '7890001',
            name: 'Camiseta Preta',
            description: null,
            priceCents: 5990,
            costCents: null,
            trackInventory: true,
            stockQuantity: 10,
            minStockQuantity: 2,
            isActive: true,
            archivedAt: null,
            createdAt: '2026-01-01T10:00:00Z',
            updatedAt: '2026-01-01T10:00:00Z',
          },
        ],
        totalCount: 1,
        page: 1,
        pageSize: 50,
      },
    });

    render(
      <MemoryRouter>
        <SalesPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Camiseta Preta')).toBeInTheDocument();
    });
    expect(screen.queryByLabelText(/Desconto \(R\$\)/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirmar venda/i })).toBeDisabled();
  });

  it('WorkOrdersPage bloqueia edição de itens em ordem entregue', async () => {
    setupContext('workshop', 'owner', true);
    mockListWorkOrders.mockResolvedValue({
      ok: true,
      data: [
        {
          id: 'wo-1',
          businessId: BIZ_ID,
          orderNumber: 101,
          customerId: 'c-1',
          customerName: 'Carlos Silva',
          vehicleId: 'v-1',
          vehicleLabel: 'Honda Civic (ABC1D23)',
          professionalId: null,
          professionalName: null,
          status: 'delivered',
          reportedIssue: 'Revisão periódica',
          diagnosisNotes: 'Tudo certo',
          estimatedDeliveryAt: null,
          servicesTotalCents: 20000,
          partsTotalCents: 15000,
          discountCents: 0,
          totalCents: 35000,
          paymentMethod: 'pix',
          canceledReason: null,
          items: [
            {
              id: 'item-1',
              itemType: 'service',
              serviceId: 's-1',
              productId: null,
              description: 'Troca de óleo',
              quantity: 1,
              unitPriceCents: 20000,
              lineTotalCents: 20000,
              stockDeducted: false,
            },
          ],
          createdAt: '2026-12-20T10:00:00Z',
        },
      ],
    });

    render(
      <MemoryRouter>
        <WorkOrdersPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('OS #101')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Gerenciar/i }));

    await waitFor(() => {
      expect(screen.getByText(/Ordem encerrada para edição/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Incluir na ordem/i })).not.toBeInTheDocument();
  });

  it('FoodOrdersPage exibe fila da cozinha com tempo decorrido e avanço de status', async () => {
    setupContext('pizzeria', 'owner', true);
    mockListFoodOrders.mockResolvedValue({
      ok: true,
      data: [
        {
          id: 'fo-1',
          businessId: BIZ_ID,
          orderNumber: 7,
          mode: 'delivery',
          status: 'preparing',
          customerId: null,
          customerName: null,
          tableId: null,
          tableLabel: null,
          subtotalCents: 5900,
          discountCents: 0,
          totalCents: 5900,
          paymentMethod: 'pix',
          notes: 'Sem cebola',
          startedPreparingAt: new Date(Date.now() - 12 * 60_000).toISOString(),
          readyAt: null,
          completedAt: null,
          canceledReason: null,
          items: [
            {
              id: 'foi-1',
              productId: 'p-1',
              productName: 'Pizza Calabresa',
              quantity: 1,
              unitPriceCents: 5900,
              modifiers: [{ id: 'm-1', name: 'Borda Catupiry', type: 'crust', priceCents: 900 }],
              modifiersTotalCents: 900,
              lineTotalCents: 6800,
              notes: null,
            },
          ],
          createdAt: new Date(Date.now() - 15 * 60_000).toISOString(),
        },
      ],
    });

    render(
      <MemoryRouter>
        <FoodOrdersPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Pedido #7')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('tab', { name: /Cozinha e preparo/i }));

    await waitFor(() => {
      expect(screen.getByText('#7')).toBeInTheDocument();
    });
    expect(screen.getByText(/15 min/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Marcar como pronto/i }));
    await waitFor(() => {
      expect(mockChangeFoodOrderStatus).toHaveBeenCalledWith({
        businessId: BIZ_ID,
        orderId: 'fo-1',
        newStatus: 'ready',
      });
    });
  });

  it('AppointmentsPage exibe erro dentro do modal de novo agendamento preservando campos e permite tentar novamente', async () => {
    setupContext('barbershop', 'owner', true);
    mockListCustomers.mockResolvedValue({
      ok: true,
      data: {
        items: [
          {
            id: 'cust-1',
            businessId: BIZ_ID,
            fullName: 'Maria Souza',
            phone: null,
            email: null,
            document: null,
            birthDate: null,
            notes: null,
            isActive: true,
            archivedAt: null,
            createdAt: '2026-01-01T10:00:00Z',
            updatedAt: '2026-01-01T10:00:00Z',
          },
        ],
        totalCount: 1,
        page: 1,
        pageSize: 50,
      },
    });
    mockListProfessionals.mockResolvedValue({
      ok: true,
      data: [{ id: 'prof-1', businessId: BIZ_ID, name: 'João Barbeiro', roleLabel: 'Barbeiro', isActive: true }],
    });
    mockListServices.mockResolvedValue({
      ok: true,
      data: {
        items: [
          {
            id: 'svc-1',
            businessId: BIZ_ID,
            categoryId: null,
            categoryName: null,
            name: 'Corte',
            description: null,
            durationMinutes: 30,
            priceCents: 4500,
            isActive: true,
            archivedAt: null,
            createdAt: '2026-01-01T10:00:00Z',
            updatedAt: '2026-01-01T10:00:00Z',
          },
        ],
        totalCount: 1,
        page: 1,
        pageSize: 50,
      },
    });
    mockCreateAppointment
      .mockResolvedValueOnce({
        ok: false,
        code: 'validation_error',
        error: 'Horário fora do expediente do estabelecimento.',
        retryable: false,
      })
      .mockResolvedValueOnce({ ok: true, data: 'appt-1' });

    render(
      <MemoryRouter>
        <AppointmentsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Novo agendamento/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Novo agendamento/i }));
    const dialog = screen.getByRole('dialog', { name: 'Novo agendamento' });

    fireEvent.change(within(dialog).getByLabelText('Cliente'), { target: { value: 'cust-1' } });
    fireEvent.change(within(dialog).getByLabelText('Profissional / responsável'), { target: { value: 'prof-1' } });
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Corte/i }));
    fireEvent.change(within(dialog).getByLabelText('Data'), { target: { value: '2026-12-27' } });
    fireEvent.change(within(dialog).getByLabelText('Horário'), { target: { value: '23:00' } });
    fireEvent.change(within(dialog).getByLabelText('Observações operacionais'), { target: { value: 'Cliente preferencial' } });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Agendar' }));

    await waitFor(() => {
      expect(within(dialog).getByText('Horário fora do expediente do estabelecimento.')).toBeInTheDocument();
    });

    // Modal segue aberto, campos preservados e botão reabilitado
    expect(within(dialog).getByLabelText('Cliente')).toHaveValue('cust-1');
    expect(within(dialog).getByLabelText('Profissional / responsável')).toHaveValue('prof-1');
    expect(within(dialog).getByRole('checkbox', { name: /Corte/i })).toBeChecked();
    expect(within(dialog).getByLabelText('Data')).toHaveValue('2026-12-27');
    expect(within(dialog).getByLabelText('Horário')).toHaveValue('23:00');
    expect(within(dialog).getByLabelText('Observações operacionais')).toHaveValue('Cliente preferencial');
    expect(within(dialog).getByRole('button', { name: 'Agendar' })).not.toBeDisabled();

    // Tenta novamente com horário válido -> fecha modal e exibe sucesso
    fireEvent.change(within(dialog).getByLabelText('Horário'), { target: { value: '10:00' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Agendar' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Novo agendamento' })).not.toBeInTheDocument();
    });
    expect(screen.getByText(/Agendamento criado\. O sistema impede horários em conflito\./i)).toBeInTheDocument();
  });

  it('AppointmentsPage exibe erro dentro do modal de reagendamento preservando campos', async () => {
    setupContext('barbershop', 'owner', true);
    mockListProfessionals.mockResolvedValue({
      ok: true,
      data: [{ id: 'prof-1', businessId: BIZ_ID, name: 'João Barbeiro', roleLabel: 'Barbeiro', isActive: true }],
    });
    mockListAppointments.mockResolvedValue({
      ok: true,
      data: [
        {
          id: 'appt-1',
          businessId: BIZ_ID,
          customerId: 'cust-1',
          customerName: 'Maria Souza',
          professionalId: 'prof-1',
          professionalName: 'João Barbeiro',
          petId: null,
          petName: null,
          vehicleId: null,
          vehicleLabel: null,
          status: 'scheduled',
          startsAt: '2026-12-27T13:00:00.000Z',
          endsAt: '2026-12-27T13:30:00.000Z',
          durationMinutes: 30,
          totalCents: 4500,
          queueNumber: null,
          notes: null,
          paymentMethod: null,
          canceledReason: null,
          items: [],
          createdAt: '2026-12-26T10:00:00.000Z',
        },
      ],
    });
    mockRescheduleAppointment.mockResolvedValueOnce({
      ok: false,
      code: 'schedule_conflict',
      error: 'Já existe um agendamento conflitante para este profissional nesse horário.',
      retryable: false,
    });

    render(
      <MemoryRouter>
        <AppointmentsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Reagendar' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reagendar' }));
    const dialog = screen.getByRole('dialog', { name: 'Reagendar atendimento' });
    fireEvent.change(within(dialog).getByLabelText('Novo horário'), { target: { value: '14:00' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar reagendamento' }));

    await waitFor(() => {
      expect(
        within(dialog).getByText('Já existe um agendamento conflitante para este profissional nesse horário.')
      ).toBeInTheDocument();
    });
    expect(within(dialog).getByLabelText('Novo horário')).toHaveValue('14:00');
    expect(within(dialog).getByRole('button', { name: 'Confirmar reagendamento' })).not.toBeDisabled();
  });

  it('FoodOrdersPage (restaurante) responde ao clicar em Confirmar pedido, encerra carregamento e evita duplicidade', async () => {
    setupContext('restaurant', 'owner', true);
    mockListDiningTables.mockResolvedValue({
      ok: true,
      data: [{ id: 'table-1', businessId: BIZ_ID, label: 'Mesa 01', capacity: 4, status: 'available', isActive: true }],
    });
    mockListProducts.mockResolvedValue({
      ok: true,
      data: {
        items: [
          {
            id: 'prod-1',
            businessId: BIZ_ID,
            categoryId: null,
            categoryName: null,
            sku: null,
            barcode: null,
            name: 'Prato Executivo',
            description: null,
            priceCents: 3500,
            costCents: null,
            trackInventory: false,
            stockQuantity: 0,
            minStockQuantity: 0,
            isActive: true,
            archivedAt: null,
            createdAt: '2026-01-01T10:00:00Z',
            updatedAt: '2026-01-01T10:00:00Z',
          },
        ],
        totalCount: 1,
        page: 1,
        pageSize: 50,
      },
    });

    let resolveCreate: ((value: { ok: true; data: string }) => void) | undefined;
    mockCreateFoodOrder.mockImplementationOnce(
      () =>
        new Promise<{ ok: true; data: string }>((resolve) => {
          resolveCreate = resolve;
        })
    );

    render(
      <MemoryRouter>
        <FoodOrdersPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Novo pedido/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Novo pedido/i }));
    const dialog = screen.getByRole('dialog', { name: 'Novo pedido' });

    fireEvent.change(within(dialog).getByLabelText('Mesa'), { target: { value: 'table-1' } });
    fireEvent.change(within(dialog).getByLabelText('Produto'), { target: { value: 'prod-1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Incluir item/i }));

    const confirmBtn = within(dialog).getByRole('button', { name: 'Confirmar pedido' });
    fireEvent.click(confirmBtn);
    fireEvent.click(confirmBtn);

    expect(mockCreateFoodOrder).toHaveBeenCalledTimes(1);
    expect(confirmBtn).toBeDisabled();

    resolveCreate?.({ ok: true, data: 'fo-new' });

    await waitFor(() => {
      expect(screen.getByText('Pedido registrado com sucesso.')).toBeInTheDocument();
    });
    expect(screen.queryByRole('dialog', { name: 'Novo pedido' })).not.toBeInTheDocument();
  });
});
