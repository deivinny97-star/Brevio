import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getBusinessPermissions } from '@/src/lib/permissions';
import { getReportsForSegment } from '@/src/lib/reportCatalog';
import { buildReportCsv, buildReportFilename, sanitizeCsvCell } from '@/src/lib/reportExport';
import { getSegmentBySlug } from '@/src/segments/registry';
import type { BusinessRecord, BusinessRole, ReportPayload, SegmentSlug } from '@/src/types/domain';
import { ReportsPage } from './ReportsPage';
import { ActivityLogPage } from './ActivityLogPage';

/**
 * ATENÇÃO: Estes testes executam com mocks locais do cliente/serviços.
 * Eles validam catálogo contextual por segmento, proteção contra formula injection em CSV,
 * permissões de UX e estados honestos, mas NÃO comprovam execução real de RLS,
 * triggers de imutabilidade ou consultas SQL em PostgreSQL/Supabase.
 */

const mockUseAuth = vi.fn();
const mockUseActiveBusiness = vi.fn();
const mockFetchReport = vi.fn();
const mockFetchAlerts = vi.fn();
const mockFetchAuditLogs = vi.fn();
const mockLogReportExport = vi.fn();

vi.mock('@/src/hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/src/hooks/useActiveBusiness', () => ({
  useActiveBusiness: () => mockUseActiveBusiness(),
}));

vi.mock('@/src/services/reports/reportsService', () => ({
  fetchBusinessReport: (...args: unknown[]) => mockFetchReport(...args),
  fetchOperationalAlerts: (...args: unknown[]) => mockFetchAlerts(...args),
  fetchBusinessAuditLogs: (...args: unknown[]) => mockFetchAuditLogs(...args),
  logReportExport: (...args: unknown[]) => mockLogReportExport(...args),
}));

vi.mock('@/src/services/catalog/catalogCategoriesService', () => ({
  listBusinessCategories: vi.fn().mockResolvedValue({ ok: true, data: { items: [], totalCount: 0, page: 1, pageSize: 50 } }),
}));

vi.mock('@/src/services/catalog/productsService', () => ({
  listBusinessProducts: vi.fn().mockResolvedValue({ ok: true, data: { items: [], totalCount: 0, page: 1, pageSize: 50 } }),
}));

vi.mock('@/src/services/catalog/servicesService', () => ({
  listBusinessServices: vi.fn().mockResolvedValue({ ok: true, data: { items: [], totalCount: 0, page: 1, pageSize: 50 } }),
}));

vi.mock('@/src/services/customers/customersService', () => ({
  listBusinessCustomers: vi.fn().mockResolvedValue({ ok: true, data: { items: [], totalCount: 0, page: 1, pageSize: 50 } }),
}));

vi.mock('@/src/services/operations/appointmentsService', () => ({
  listProfessionals: vi.fn().mockResolvedValue({ ok: true, data: [] }),
}));

function buildBusiness(segmentSlug: SegmentSlug, role: BusinessRole = 'owner'): BusinessRecord {
  const seg = getSegmentBySlug(segmentSlug);
  return {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Estabelecimento Teste F6',
    legalName: null,
    segmentId: '22222222-2222-4222-8222-222222222222',
    segmentSlug,
    segmentName: seg?.name ?? 'Segmento',
    moduleKey: seg?.moduleKey ?? 'retail',
    membershipId: '44444444-4444-4444-8444-444444444444',
    description: null,
    phone: null,
    email: null,
    address: null,
    city: 'São Paulo',
    state: 'SP',
    postalCode: null,
    timezone: 'America/Sao_Paulo',
    ownerId: '33333333-3333-4333-8333-333333333333',
    isActive: true,
    role,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
}

function setupContext(options: {
  segmentSlug?: SegmentSlug;
  role?: BusinessRole;
  isConfigured?: boolean;
}) {
  const segmentSlug = options.segmentSlug ?? 'clothing-store';
  const role = options.role ?? 'owner';
  const isConfigured = options.isConfigured ?? true;

  mockUseAuth.mockReturnValue({
    user: { id: '33333333-3333-4333-8333-333333333333', email: 'gestor@brevio.test' },
    selectedSegmentSlug: segmentSlug,
    supabaseStatus: { configured: isConfigured, message: isConfigured ? 'OK' : 'Não configurado' },
    signOut: vi.fn().mockResolvedValue({ ok: true }),
  });

  mockUseActiveBusiness.mockReturnValue({
    activeBusiness: buildBusiness(segmentSlug, role),
    activeSegment: getSegmentBySlug(segmentSlug),
    permissions: getBusinessPermissions(role),
    loading: false,
    businesses: [buildBusiness(segmentSlug, role)],
    setActiveBusinessId: vi.fn(),
    refreshBusinesses: vi.fn(),
  });
}

describe('Etapa F6 — Catálogo de relatórios e exportação CSV segura', () => {
  it('exibe apenas relatórios relevantes para cada grupo de segmento', () => {
    const barberKeys = getReportsForSegment('barbershop').map((r) => r.key);
    expect(barberKeys).toContain('segment_appointments');
    expect(barberKeys).not.toContain('segment_work_orders');
    expect(barberKeys).not.toContain('segment_food_orders');

    const workshopKeys = getReportsForSegment('workshop').map((r) => r.key);
    expect(workshopKeys).toContain('segment_work_orders');
    expect(workshopKeys).not.toContain('segment_appointments');
    expect(workshopKeys).not.toContain('segment_food_orders');

    const pizzaKeys = getReportsForSegment('pizzeria').map((r) => r.key);
    expect(pizzaKeys).toContain('segment_food_orders');
    expect(pizzaKeys).not.toContain('segment_appointments');
    expect(pizzaKeys).not.toContain('segment_work_orders');

    const retailKeys = getReportsForSegment('clothing-store').map((r) => r.key);
    expect(retailKeys).toContain('sales');
    expect(retailKeys).not.toContain('segment_appointments');
    expect(retailKeys).not.toContain('segment_food_orders');
  });

  it('neutraliza formula injection e inclui UTF-8 BOM no CSV', () => {
    expect(sanitizeCsvCell('=SUM(A1:A2)')).toBe('"\'=SUM(A1:A2)"');
    expect(sanitizeCsvCell('+cmd|\' /C calc\'!A0')).toBe('"\'+cmd|\' /C calc\'!A0"');
    expect(sanitizeCsvCell('@HYPERLINK("x")')).toBe('"\'@HYPERLINK(""x"")"');
    expect(buildReportFilename('sales/../evil', '2026-12-01', '2026-12-31')).toBe(
      'brevio-salesevil-2026-12-01-a-2026-12-31.csv'
    );

    const def = getReportsForSegment('clothing-store').find((r) => r.key === 'sales')!;
    const payload: ReportPayload = {
      reportKey: 'sales',
      segmentSlug: 'clothing-store',
      timezone: 'America/Sao_Paulo',
      period: { startDate: '2026-12-01', endDate: '2026-12-07', days: 7 },
      comparisonPeriod: { startDate: '2026-11-24', endDate: '2026-11-30', days: 7 },
      formulaNotes: ['Sem calculo de lucro contabil.'],
      summary: { recordedRevenueCents: 15000, completedSales: 1, canceledSales: 0, averageTicketCents: 15000 },
      comparison: { previousRevenueCents: 10000, previousOperations: 1, revenueDeltaPercent: 50 },
      series: [],
      breakdowns: [],
      rows: [
        {
          id: 'r1',
          name: 'Venda #1',
          detail: '=ClienteMalicioso()',
          status: 'completed',
          paymentMethod: 'pix',
          valueCents: 15000,
          date: '2026-12-02T14:00:00.000Z',
        },
      ],
      totalRows: 1,
      limit: 25,
      offset: 0,
      generatedAt: '2026-12-07T18:00:00.000Z',
    };

    const csv = buildReportCsv(payload, def);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"\'=ClienteMalicioso()"');
    expect(csv).toContain(';');
    expect(csv).toContain('"Indicador";"Valor"');
    expect(csv).toContain('"Receita registrada";"R$\u00a0150,00"');
    expect(csv).toContain('"Ticket médio";"R$\u00a0150,00"');
    expect(csv).toContain('"Vendas concluídas";"1"');
    expect(csv).toContain('"Vendas canceladas";"0"');
  });

  it('exporta indicadores válidos do resumo mesmo com rows vazio e ignora nulos ou chaves desconhecidas', () => {
    const def = getReportsForSegment('clothing-store').find((r) => r.key === 'operations_summary')!;
    const payload: ReportPayload = {
      reportKey: 'operations_summary',
      segmentSlug: 'clothing-store',
      timezone: 'America/Sao_Paulo',
      period: { startDate: '2026-12-01', endDate: '2026-12-31', days: 31 },
      comparisonPeriod: { startDate: '2026-11-01', endDate: '2026-11-30', days: 30 },
      formulaNotes: [],
      summary: {
        recordedRevenueCents: 6050,
        unitsSoldOrUsed: 2.5,
        avgExecutionHours: 1.5,
        avgPrepMinutes: 18.5,
        recordedExpensesCents: null,
        unknownMetricCents: 999999,
      },
      comparison: {},
      series: [],
      breakdowns: [],
      rows: [],
      totalRows: 0,
      limit: 25,
      offset: 0,
      generatedAt: '2026-12-31T18:00:00.000Z',
    };

    const csv = buildReportCsv(payload, def);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Receita registrada";"R$\u00a060,50"');
    expect(csv).toContain('"Unidades vendidas/usadas";"2,5"');
    expect(csv).toContain('"Tempo médio de execução";"1,5 h"');
    expect(csv).toContain('"Tempo médio de preparo";"18,5 min"');
    expect(csv).not.toContain('Saídas registradas');
    expect(csv).not.toContain('unknownMetricCents');
    expect(csv).not.toContain('999999');
    expect(csv).not.toContain('"Nome";"Data"');
  });
});

describe('Etapa F6 — ReportsPage e ActivityLogPage (testes com mocks)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:mock-report-csv'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  });

  it('bloqueia visualização de relatórios na UX para papel staff', () => {
    setupContext({ role: 'staff' });
    render(
      <MemoryRouter>
        <ReportsPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Acesso restrito')).toBeInTheDocument();
    expect(mockFetchReport).not.toHaveBeenCalled();
  });

  it('exibe alerta honesto quando o Supabase não está conectado', () => {
    setupContext({ role: 'owner', isConfigured: false });
    render(
      <MemoryRouter>
        <ReportsPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Ambiente sem conexão Supabase')).toBeInTheDocument();
    expect(mockFetchReport).not.toHaveBeenCalled();
  });

  it('renderiza resumo comparativo, notas de cálculo e registra auditoria ao exportar CSV', async () => {
    setupContext({ segmentSlug: 'clothing-store', role: 'manager', isConfigured: true });
    mockFetchReport.mockResolvedValue({
      ok: true,
      data: {
        reportKey: 'operations_summary',
        segmentSlug: 'clothing-store',
        timezone: 'America/Sao_Paulo',
        period: { startDate: '2026-11-26', endDate: '2026-12-25', days: 30 },
        comparisonPeriod: { startDate: '2026-10-27', endDate: '2026-11-25', days: 30 },
        formulaNotes: [
          'Este relatorio nao calcula lucro contabil.',
        ],
        summary: {
          recordedRevenueCents: 250000,
          recordedExpensesCents: 50000,
          netRecordedCents: 200000,
          completedOperations: 10,
          averageTicketCents: 25000,
          cancellationsCount: 1,
        },
        comparison: {
          previousRevenueCents: 200000,
          previousOperations: 8,
          revenueDeltaPercent: 25,
        },
        series: [{ date: '2026-12-20', valueCents: 100000, secondaryCents: 20000 }],
        breakdowns: [{ label: 'Vendas', count: 10, valueCents: 250000 }],
        rows: [],
        totalRows: 0,
        limit: 25,
        offset: 0,
        generatedAt: '2026-12-25T12:00:00.000Z',
      },
    });
    mockLogReportExport.mockResolvedValue({ ok: true, data: undefined });

    render(
      <MemoryRouter>
        <ReportsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Notas de cálculo e escopo')).toBeInTheDocument();
    });
    expect(screen.getByText('Este relatorio nao calcula lucro contabil.')).toBeInTheDocument();
    expect(screen.getByText(/\+25% vs\. período anterior/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Exportar CSV/i }));
    await waitFor(() => {
      expect(mockLogReportExport).toHaveBeenCalledWith(
        expect.objectContaining({
          reportKey: 'operations_summary',
          format: 'csv',
        })
      );
    });
  });

  it('exibe alertas operacionais reais e histórico de auditoria imutável para owner', async () => {
    setupContext({ segmentSlug: 'workshop', role: 'owner', isConfigured: true });
    mockFetchAlerts.mockResolvedValue({
      ok: true,
      data: {
        generatedAt: '2026-12-25T12:00:00.000Z',
        timezone: 'America/Sao_Paulo',
        alerts: [
          {
            id: 'overdue_work_orders',
            severity: 'danger',
            category: 'work_orders',
            title: 'Ordens de servico com entrega atrasada',
            description: '2 ordem(ns) ultrapassaram a previsao de entrega informada.',
            count: 2,
            actionPath: '/painel/ordens',
          },
        ],
      },
    });
    mockFetchAuditLogs.mockResolvedValue({
      ok: true,
      data: {
        items: [
          {
            id: 'a1',
            businessId: '11111111-1111-4111-8111-111111111111',
            actorId: '33333333-3333-4333-8333-333333333333',
            actorName: 'Ana Gestora',
            action: 'report_exported',
            entityType: 'reports',
            entityId: null,
            metadata: { report_key: 'inventory', format: 'csv' },
            createdAt: '2026-12-25T11:30:00.000Z',
          },
        ],
        totalCount: 1,
        page: 1,
        pageSize: 25,
      },
    });

    render(
      <MemoryRouter>
        <ActivityLogPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Ordens de servico com entrega atrasada')).toBeInTheDocument();
      expect(screen.getByRole('cell', { name: 'Relatório exportado' })).toBeInTheDocument();
    });
    expect(screen.getByText('Ana Gestora')).toBeInTheDocument();
  });

  it('oculta histórico de auditoria para staff mantendo alerta de acesso restrito', async () => {
    setupContext({ segmentSlug: 'workshop', role: 'staff', isConfigured: true });
    mockFetchAlerts.mockResolvedValue({
      ok: true,
      data: { generatedAt: '2026-12-25T12:00:00.000Z', timezone: 'America/Sao_Paulo', alerts: [] },
    });

    render(
      <MemoryRouter>
        <ActivityLogPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Histórico de auditoria restrito')).toBeInTheDocument();
    });
    expect(mockFetchAuditLogs).not.toHaveBeenCalled();
  });
});
