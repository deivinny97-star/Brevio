import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  History,
  Info,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { AppShell } from '@/src/components/layout/AppShell';
import { ChartFrame } from '@/src/components/charts/ChartFrame';
import { PageMeta } from '@/src/components/seo/PageMeta';
import {
  Alert,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Input,
  Select,
  Spinner,
  type SelectOption,
} from '@/src/components/ui';
import { formatCentsToBrl, formatQuantityBr } from '@/src/lib/catalogValidation';
import {
  formatDateTimeBr,
  formatIsoDateBr,
  resolveDashboardDateRange,
} from '@/src/lib/operationsValidation';
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ENTITY_LABELS,
  PAYMENT_METHOD_FILTER_OPTIONS,
  PAYMENT_METHOD_LABELS,
  STATUS_LABELS,
  SUMMARY_METRIC_LABELS,
  getReportDefinition,
  getReportsForSegment,
} from '@/src/lib/reportCatalog';
import { downloadReportCsv, printCurrentReport } from '@/src/lib/reportExport';
import { useAuth } from '@/src/hooks/useAuth';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import { listBusinessCategories } from '@/src/services/catalog/catalogCategoriesService';
import { listBusinessProducts } from '@/src/services/catalog/productsService';
import { listBusinessServices } from '@/src/services/catalog/servicesService';
import { listBusinessCustomers } from '@/src/services/customers/customersService';
import { listProfessionals } from '@/src/services/operations/appointmentsService';
import { fetchBusinessReport, logReportExport } from '@/src/services/reports/reportsService';
import type {
  DashboardPeriodPreset,
  ReportFilterValues,
  ReportKey,
  ReportPayload,
} from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';

const PERIOD_OPTIONS: SelectOption[] = [
  { value: 'today', label: 'Hoje' },
  { value: 'last7', label: 'Últimos 7 dias' },
  { value: 'last30', label: 'Últimos 30 dias' },
  { value: 'thisMonth', label: 'Este mês' },
  { value: 'prevMonth', label: 'Mês anterior' },
  { value: 'custom', label: 'Período personalizado' },
];

const PAGE_SIZE = 25;

function formatSummaryValue(key: string, value: number | null): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const meta = SUMMARY_METRIC_LABELS[key];
  if (!meta) return String(value);
  switch (meta.format) {
    case 'currency':
      return formatCentsToBrl(value);
    case 'decimal':
      return formatQuantityBr(value);
    case 'hours':
      return `${String(value).replace('.', ',')} h`;
    case 'minutes':
      return `${String(value).replace('.', ',')} min`;
    default:
      return String(Math.round(value));
  }
}

export function ReportsPage() {
  const { supabaseStatus } = useAuth();
  const isConfigured = supabaseStatus.configured;
  const { activeBusiness, activeSegment, permissions, loading: businessLoading } =
    useActiveBusiness();

  const availableReports = useMemo(
    () => getReportsForSegment(activeSegment?.slug),
    [activeSegment?.slug]
  );

  const [selectedReportKey, setSelectedReportKey] = useState<ReportKey>('operations_summary');
  const [periodPreset, setPeriodPreset] = useState<DashboardPeriodPreset>('last30');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [filters, setFilters] = useState<ReportFilterValues>({});
  const [page, setPage] = useState(1);

  const [categoryOptions, setCategoryOptions] = useState<SelectOption[]>([]);
  const [productOptions, setProductOptions] = useState<SelectOption[]>([]);
  const [serviceOptions, setServiceOptions] = useState<SelectOption[]>([]);
  const [customerOptions, setCustomerOptions] = useState<SelectOption[]>([]);
  const [professionalOptions, setProfessionalOptions] = useState<SelectOption[]>([]);

  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportFeedback, setExportFeedback] = useState<{
    tone: 'success' | 'warning';
    message: string;
  } | null>(null);
  const [exporting, setExporting] = useState(false);

  const activeRequestId = useRef(0);

  // Garante que o relatório selecionado pertence ao segmento atual
  useEffect(() => {
    if (!availableReports.some((item) => item.key === selectedReportKey)) {
      setSelectedReportKey(availableReports[0]?.key ?? 'operations_summary');
      setFilters({});
      setPage(1);
    }
  }, [availableReports, selectedReportKey]);

  const activeDefinition = useMemo(
    () => getReportDefinition(activeSegment?.slug, selectedReportKey),
    [activeSegment?.slug, selectedReportKey]
  );

  const timezone = activeBusiness?.timezone || 'America/Sao_Paulo';
  const dateRange = useMemo(
    () => resolveDashboardDateRange(periodPreset, customStartDate, customEndDate),
    [periodPreset, customStartDate, customEndDate]
  );

  // Carrega opções dos filtros contextuais usados no relatório atual
  useEffect(() => {
    if (!activeBusiness || !permissions.canViewReports || !isConfigured) return;
    let cancelled = false;

    const loadLookups = async () => {
      const needed = activeDefinition.filters;
      const tasks: Promise<void>[] = [];

      if (needed.includes('category') && categoryOptions.length === 0) {
        tasks.push(
          listBusinessCategories({
            businessId: activeBusiness.id,
            status: 'all',
            pageSize: 50,
          }).then((res) => {
            if (!cancelled && res.ok && res.data) {
              setCategoryOptions(
                res.data.items.map((item) => ({ value: item.id, label: item.name }))
              );
            }
          })
        );
      }

      if (needed.includes('product') && productOptions.length === 0) {
        tasks.push(
          listBusinessProducts({
            businessId: activeBusiness.id,
            status: 'all',
            pageSize: 50,
          }).then((res) => {
            if (!cancelled && res.ok && res.data) {
              setProductOptions(
                res.data.items.map((item) => ({ value: item.id, label: item.name }))
              );
            }
          })
        );
      }

      if (needed.includes('service') && serviceOptions.length === 0) {
        tasks.push(
          listBusinessServices({
            businessId: activeBusiness.id,
            status: 'all',
            pageSize: 50,
          }).then((res) => {
            if (!cancelled && res.ok && res.data) {
              setServiceOptions(
                res.data.items.map((item) => ({ value: item.id, label: item.name }))
              );
            }
          })
        );
      }

      if (needed.includes('customer') && customerOptions.length === 0) {
        tasks.push(
          listBusinessCustomers({
            businessId: activeBusiness.id,
            status: 'all',
            pageSize: 50,
          }).then((res) => {
            if (!cancelled && res.ok && res.data) {
              setCustomerOptions(
                res.data.items.map((item) => ({ value: item.id, label: item.fullName }))
              );
            }
          })
        );
      }

      if (needed.includes('professional') && professionalOptions.length === 0) {
        tasks.push(
          listProfessionals(activeBusiness.id).then((res) => {
            if (!cancelled && res.ok && res.data) {
              setProfessionalOptions(
                res.data.map((item) => ({ value: item.id, label: item.name }))
              );
            }
          })
        );
      }

      await Promise.all(tasks);
    };

    void loadLookups();
    return () => {
      cancelled = true;
    };
  }, [
    activeBusiness,
    activeDefinition.filters,
    categoryOptions.length,
    customerOptions.length,
    isConfigured,
    permissions.canViewReports,
    productOptions.length,
    professionalOptions.length,
    serviceOptions.length,
  ]);

  // Limpa caches de filtros ao trocar estabelecimento
  useEffect(() => {
    setCategoryOptions([]);
    setProductOptions([]);
    setServiceOptions([]);
    setCustomerOptions([]);
    setProfessionalOptions([]);
    setFilters({});
    setPage(1);
    setReport(null);
    setExportFeedback(null);
  }, [activeBusiness?.id]);

  const loadReport = useCallback(async () => {
    if (!activeBusiness || !permissions.canViewReports) return;
    if (!isConfigured) {
      setError(
        'Banco de dados Supabase não conectado neste ambiente. Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para gerar relatórios reais.'
      );
      setReport(null);
      return;
    }

    if (!dateRange.startDate || !dateRange.endDate || dateRange.startDate > dateRange.endDate) {
      setError('Informe um período válido (data inicial menor ou igual à data final).');
      return;
    }

    const requestId = ++activeRequestId.current;
    setLoading(true);
    setError(null);

    const result = await fetchBusinessReport({
      businessId: activeBusiness.id,
      reportKey: activeDefinition.key,
      startDate: dateRange.startDate,
      endDate: dateRange.endDate,
      timezone,
      filters,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    });

    if (requestId !== activeRequestId.current) return;
    setLoading(false);

    if (!result.ok || !result.data) {
      setError(result.error ?? 'Não foi possível gerar o relatório selecionado.');
      setReport(null);
      return;
    }

    setReport(result.data);
  }, [
    activeBusiness,
    activeDefinition.key,
    dateRange,
    filters,
    isConfigured,
    page,
    permissions.canViewReports,
    timezone,
  ]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleSelectReport = (key: ReportKey) => {
    setSelectedReportKey(key);
    setFilters({});
    setPage(1);
    setExportFeedback(null);
  };

  const handleExportCsv = async () => {
    if (!activeBusiness || !report || !permissions.canExportReports || exporting) return;
    setExporting(true);
    setExportFeedback(null);

    const filename = downloadReportCsv(report, activeDefinition);
    const auditRes = await logReportExport({
      businessId: activeBusiness.id,
      reportKey: report.reportKey,
      format: 'csv',
      startDate: report.period.startDate,
      endDate: report.period.endDate,
      rowCount: report.rows.length,
    });

    setExporting(false);
    if (auditRes.ok) {
      setExportFeedback({
        tone: 'success',
        message: `Arquivo ${filename} gerado e exportação registrada na trilha de auditoria.`,
      });
    } else {
      setExportFeedback({
        tone: 'warning',
        message: `Arquivo ${filename} gerado, mas não foi possível registrar a auditoria: ${auditRes.error}`,
      });
    }
  };

  const handlePrintPdf = async () => {
    if (!activeBusiness || !report || !permissions.canExportReports || exporting) return;
    setExporting(true);
    setExportFeedback(null);

    const auditRes = await logReportExport({
      businessId: activeBusiness.id,
      reportKey: report.reportKey,
      format: 'pdf',
      startDate: report.period.startDate,
      endDate: report.period.endDate,
      rowCount: report.rows.length,
    });

    setExporting(false);
    if (!auditRes.ok) {
      setExportFeedback({
        tone: 'warning',
        message: `Impressão aberta sem registro de auditoria: ${auditRes.error}`,
      });
    }

    printCurrentReport();
  };

  const totalPages = report ? Math.max(1, Math.ceil(report.totalRows / PAGE_SIZE)) : 1;

  const maxSeriesValue = useMemo(() => {
    if (!report?.series.length) return 1;
    const peak = Math.max(
      ...report.series.map((p) => Math.max(p.valueCents || 0, p.secondaryCents || 0))
    );
    return peak > 0 ? peak : 1;
  }, [report?.series]);

  const summaryEntries = useMemo(() => {
    if (!report?.summary) return [];
    return Object.entries(report.summary).filter(([key]) => Boolean(SUMMARY_METRIC_LABELS[key]));
  }, [report?.summary]);

  const hasActiveFilters = Boolean(
    filters.status ||
      filters.categoryId ||
      filters.productId ||
      filters.serviceId ||
      filters.customerId ||
      filters.professionalId ||
      filters.paymentMethod
  );

  return (
    <AppShell
      title="Relatórios"
      breadcrumb={`Painel · ${activeBusiness?.name ?? 'Estabelecimento'} · Relatórios`}
      headerAction={
        permissions.canViewAuditLogs ? (
          <Link
            to={APP_ROUTES.activity}
            className="inline-flex min-h-[44px] h-11 sm:h-9 sm:min-h-0 items-center gap-2 rounded-md border border-[#262A33] bg-[#191C22] px-3 text-xs font-medium text-[#F4F4F5] hover:bg-[#191C22] transition-colors whitespace-nowrap print:hidden"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Alertas e atividades</span>
          </Link>
        ) : undefined
      }
    >
      <PageMeta
        title="Relatórios | BREVIO"
        description="Indicadores consolidados, comparações por período, exportações seguras e auditoria operacional."
        canonicalPath={APP_ROUTES.reports}
        noindex={true}
      />

      {businessLoading ? (
        <div className="flex min-h-[240px] items-center justify-center">
          <Spinner label="Carregando estabelecimento ativo..." />
        </div>
      ) : !activeBusiness ? (
        <EmptyState
          title="Nenhum estabelecimento selecionado"
          description="Crie ou selecione um estabelecimento para consultar relatórios consolidados."
          action={
            <Link
              to={APP_ROUTES.businesses}
              className="inline-flex min-h-[44px] h-11 sm:h-10 sm:min-h-0 items-center justify-center rounded-md bg-[#F4F4F5] px-4 text-sm font-medium text-[#0B0C0F] hover:bg-[#E4E4E7] transition-colors"
            >
              Gerenciar estabelecimentos
            </Link>
          }
        />
      ) : !permissions.canViewReports ? (
        <Alert tone="warning" title="Acesso restrito">
          A consulta de relatórios gerenciais e exportações é reservada a proprietários e gerentes
          deste estabelecimento. O acesso é controlado automaticamente pela sua permissão.
        </Alert>
      ) : (
        <div className="space-y-6">
          {/* Seleção de relatório adaptado ao segmento */}
          <Card className="print:hidden">
            <CardHeader
              title="Relatórios disponíveis para o seu segmento"
              description={
                activeSegment
                  ? `Exibindo apenas os relatórios relevantes para ${activeSegment.name}.`
                  : 'Selecione um relatório para consultar os dados consolidados no servidor.'
              }
            />
            <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Tipos de relatório">
              {availableReports.map((item) => {
                const selected = item.key === activeDefinition.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => handleSelectReport(item.key)}
                    className={
                      selected
                        ? 'inline-flex min-h-[44px] items-center rounded-md border border-[#F4F4F5] bg-[#F4F4F5] px-3 py-2 text-xs font-medium text-[#0B0C0F] cursor-pointer whitespace-nowrap sm:min-h-[38px]'
                        : 'inline-flex min-h-[44px] items-center rounded-md border border-[#262A33] bg-[#0B0C0F] px-3 py-2 text-xs font-medium text-[#B5BAC4] hover:border-[#363C49] hover:text-[#F4F4F5] cursor-pointer whitespace-nowrap sm:min-h-[38px]'
                    }
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Barra de período, filtros contextuais e exportações */}
          <Card className="print:hidden">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Select
                  label="Período"
                  value={periodPreset}
                  onChange={(e) => {
                    setPeriodPreset(e.target.value as DashboardPeriodPreset);
                    setPage(1);
                  }}
                  options={PERIOD_OPTIONS}
                />

                {periodPreset === 'custom' && (
                  <>
                    <Input
                      type="date"
                      label="Data inicial"
                      value={customStartDate}
                      onChange={(e) => {
                        setCustomStartDate(e.target.value);
                        setPage(1);
                      }}
                    />
                    <Input
                      type="date"
                      label="Data final"
                      value={customEndDate}
                      onChange={(e) => {
                        setCustomEndDate(e.target.value);
                        setPage(1);
                      }}
                    />
                  </>
                )}

                {activeDefinition.filters.includes('status') && activeDefinition.statusOptions && (
                  <Select
                    label="Status / Ação"
                    value={filters.status ?? ''}
                    onChange={(e) => {
                      setFilters((prev) => ({ ...prev, status: e.target.value || undefined }));
                      setPage(1);
                    }}
                    options={[
                      { value: '', label: 'Todos' },
                      ...activeDefinition.statusOptions,
                    ]}
                  />
                )}

                {activeDefinition.filters.includes('paymentMethod') && (
                  <Select
                    label="Pagamento"
                    value={filters.paymentMethod ?? ''}
                    onChange={(e) => {
                      setFilters((prev) => ({
                        ...prev,
                        paymentMethod: e.target.value || undefined,
                      }));
                      setPage(1);
                    }}
                    options={[
                      { value: '', label: 'Todas as formas' },
                      ...PAYMENT_METHOD_FILTER_OPTIONS,
                    ]}
                  />
                )}

                {activeDefinition.filters.includes('category') && (
                  <Select
                    label="Categoria"
                    value={filters.categoryId ?? ''}
                    onChange={(e) => {
                      setFilters((prev) => ({
                        ...prev,
                        categoryId: e.target.value || undefined,
                      }));
                      setPage(1);
                    }}
                    options={[{ value: '', label: 'Todas' }, ...categoryOptions]}
                  />
                )}

                {activeDefinition.filters.includes('product') && (
                  <Select
                    label="Produto"
                    value={filters.productId ?? ''}
                    onChange={(e) => {
                      setFilters((prev) => ({ ...prev, productId: e.target.value || undefined }));
                      setPage(1);
                    }}
                    options={[{ value: '', label: 'Todos' }, ...productOptions]}
                  />
                )}

                {activeDefinition.filters.includes('service') && (
                  <Select
                    label="Serviço"
                    value={filters.serviceId ?? ''}
                    onChange={(e) => {
                      setFilters((prev) => ({ ...prev, serviceId: e.target.value || undefined }));
                      setPage(1);
                    }}
                    options={[{ value: '', label: 'Todos' }, ...serviceOptions]}
                  />
                )}

                {activeDefinition.filters.includes('customer') && (
                  <Select
                    label="Cliente"
                    value={filters.customerId ?? ''}
                    onChange={(e) => {
                      setFilters((prev) => ({
                        ...prev,
                        customerId: e.target.value || undefined,
                      }));
                      setPage(1);
                    }}
                    options={[{ value: '', label: 'Todos' }, ...customerOptions]}
                  />
                )}

                {activeDefinition.filters.includes('professional') && (
                  <Select
                    label="Profissional"
                    value={filters.professionalId ?? ''}
                    onChange={(e) => {
                      setFilters((prev) => ({
                        ...prev,
                        professionalId: e.target.value || undefined,
                      }));
                      setPage(1);
                    }}
                    options={[{ value: '', label: 'Todos' }, ...professionalOptions]}
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {hasActiveFilters && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setFilters({});
                      setPage(1);
                    }}
                  >
                    Limpar filtros
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void loadReport()}
                  disabled={loading}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Atualizar</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleExportCsv()}
                  disabled={!report || !permissions.canExportReports || exporting}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Exportar CSV</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handlePrintPdf()}
                  disabled={!report || !permissions.canExportReports || exporting}
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Imprimir / PDF</span>
                </Button>
              </div>
            </div>
          </Card>

          {exportFeedback && (
            <Alert tone={exportFeedback.tone} className="print:hidden">
              {exportFeedback.message}
            </Alert>
          )}

          {error && (
            <Alert tone={isConfigured ? 'danger' : 'warning'} title={isConfigured ? 'Erro ao gerar relatório' : 'Ambiente sem conexão Supabase'}>
              {error}
            </Alert>
          )}

          {loading ? (
            <div className="flex min-h-[220px] items-center justify-center rounded-xl border border-[#262A33] bg-[#14161B]">
              <Spinner label="Consolidando dados no servidor..." />
            </div>
          ) : report ? (
            <div className="space-y-6">
              {/* Cabeçalho visível em tela e na impressão PDF */}
              <div className="border-b border-[#262A33] pb-4">
                <h2 className="font-display text-lg font-semibold text-[#F4F4F5]">
                  {activeDefinition.label}
                </h2>
                <p className="mt-1 text-xs text-[#B5BAC4]">{activeDefinition.description}</p>
                <p className="mt-2 text-xs text-[#9BA2B0]">
                  Período: {formatIsoDateBr(report.period.startDate)} a{' '}
                  {formatIsoDateBr(report.period.endDate)} ({report.period.days} dia(s))
                  {activeDefinition.supportsComparison &&
                    ` · Comparado com ${formatIsoDateBr(report.comparisonPeriod.startDate)} a ${formatIsoDateBr(report.comparisonPeriod.endDate)}`}
                </p>
              </div>

              {/* KPIs consolidados */}
              {summaryEntries.length > 0 && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {summaryEntries.map(([key, value]) => {
                    const meta = SUMMARY_METRIC_LABELS[key];
                    const delta =
                      key === 'recordedRevenueCents' ? report.comparison.revenueDeltaPercent : null;
                    return (
                      <Card key={key} padded={false} className="p-4 sm:p-5">
                        <p className="text-xs text-[#9BA2B0]">{meta.label}</p>
                        <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-[#F4F4F5]">
                          {formatSummaryValue(key, value)}
                        </p>
                        {delta !== null && delta !== undefined && (
                          <p
                            className={`mt-1 text-xs tabular-nums ${
                              delta > 0
                                ? 'text-[#34D399]'
                                : delta < 0
                                  ? 'text-[#F87171]'
                                  : 'text-[#9BA2B0]'
                            }`}
                          >
                            {delta > 0 ? '+' : ''}
                            {String(delta).replace('.', ',')}% vs. período anterior
                          </p>
                        )}
                      </Card>
                    );
                  })}
                </div>
              )}

              {/* Gráfico de barras simples com Tailwind (sem dependências extras) */}
              {report.series.length > 0 && (
                <ChartFrame
                  title="Evolução diária no período"
                  subtitle="Entradas registradas em barra clara e saídas em barra cinza (valores em R$)."
                >
                  <div className="flex h-52 items-end gap-2 overflow-x-auto pb-6 pt-2">
                    {report.series.map((point) => {
                      const primaryPct = Math.max(
                        4,
                        Math.round(((point.valueCents || 0) / maxSeriesValue) * 100)
                      );
                      const hasSecondary = typeof point.secondaryCents === 'number';
                      const secondaryPct = hasSecondary
                        ? Math.max(
                            point.secondaryCents ? 4 : 0,
                            Math.round(((point.secondaryCents || 0) / maxSeriesValue) * 100)
                          )
                        : 0;
                      return (
                        <div
                          key={point.date}
                          className="flex min-w-[36px] flex-1 flex-col items-center justify-end gap-1.5"
                          title={`${formatIsoDateBr(point.date)}: ${formatCentsToBrl(point.valueCents)}${
                            hasSecondary ? ` | Saídas: ${formatCentsToBrl(point.secondaryCents ?? 0)}` : ''
                          }`}
                        >
                          <div className="flex h-36 w-full items-end justify-center gap-1">
                            <div
                              className="w-3 rounded-t-sm bg-[#F4F4F5]"
                              style={{ height: `${primaryPct}%` }}
                            />
                            {hasSecondary && secondaryPct > 0 && (
                              <div
                                className="w-3 rounded-t-sm bg-[#525A6A]"
                                style={{ height: `${secondaryPct}%` }}
                              />
                            )}
                          </div>
                          <span className="text-[11px] tabular-nums text-[#9BA2B0]">
                            {point.date.slice(8, 10)}/{point.date.slice(5, 7)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </ChartFrame>
              )}

              {/* Quebra / ranking complementar */}
              {report.breakdowns.length > 0 && (
                <Card>
                  <CardHeader
                    title="Distribuição consolidada"
                    description="Agrupamento do período selecionado."
                  />
                  <ul className="mt-4 divide-y divide-[#262A33]">
                    {report.breakdowns.map((item, index) => (
                      <li
                        key={`${item.label}-${index}`}
                        className="flex items-center justify-between gap-4 py-2.5 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#F4F4F5]">{item.label}</p>
                          <p className="text-xs text-[#9BA2B0]">
                            {formatQuantityBr(item.count)} registro(s)
                          </p>
                        </div>
                        <p className="shrink-0 font-medium tabular-nums text-[#F4F4F5]">
                          {formatCentsToBrl(item.valueCents)}
                        </p>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}

              {/* Tabela detalhada paginada */}
              {activeDefinition.key !== 'operations_summary' && (
                <Card padded={false}>
                  <div className="flex items-center justify-between border-b border-[#262A33] px-5 py-4">
                    <div>
                      <h3 className="text-sm font-semibold text-[#F4F4F5]">Detalhamento</h3>
                      <p className="mt-0.5 text-xs text-[#9BA2B0]">
                        {report.totalRows} registro(s) encontrado(s). A exportação CSV inclui os
                        registros exibidos nesta página.
                      </p>
                    </div>
                    {totalPages > 1 && (
                      <div className="flex items-center gap-2 print:hidden">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          disabled={page <= 1}
                          aria-label="Página anterior"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <span className="text-xs tabular-nums text-[#B5BAC4]">
                          {page} / {totalPages}
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                          disabled={page >= totalPages}
                          aria-label="Próxima página"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                  </div>

                  {report.rows.length === 0 ? (
                    <div className="p-6">
                      <EmptyState
                        title="Sem registros no período"
                        description="Nenhuma movimentação corresponde aos filtros e datas informados."
                      />
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-[#262A33] bg-[#14171D] text-xs text-[#9BA2B0]">
                          <tr>
                            <th className="px-5 py-3 font-medium">Nome</th>
                            {activeDefinition.columns.detail && (
                              <th className="px-4 py-3 font-medium">
                                {activeDefinition.columns.detail}
                              </th>
                            )}
                            {activeDefinition.columns.category && (
                              <th className="px-4 py-3 font-medium">Categoria</th>
                            )}
                            {activeDefinition.columns.status && (
                              <th className="px-4 py-3 font-medium">Status</th>
                            )}
                            {activeDefinition.columns.paymentMethod && (
                              <th className="px-4 py-3 font-medium">Pagamento</th>
                            )}
                            {activeDefinition.columns.actorName && (
                              <th className="px-4 py-3 font-medium">Responsável</th>
                            )}
                            {activeDefinition.columns.operationsCount && (
                              <th className="px-4 py-3 text-right font-medium">Operações</th>
                            )}
                            {activeDefinition.columns.quantity && (
                              <th className="px-4 py-3 text-right font-medium">
                                {activeDefinition.columns.quantity}
                              </th>
                            )}
                            {activeDefinition.columns.minQuantity && (
                              <th className="px-4 py-3 text-right font-medium">
                                {activeDefinition.columns.minQuantity}
                              </th>
                            )}
                            {activeDefinition.columns.outQty && (
                              <th className="px-4 py-3 text-right font-medium">Saídas</th>
                            )}
                            {activeDefinition.columns.valueCents && (
                              <th className="px-4 py-3 text-right font-medium">
                                {activeDefinition.columns.valueCents}
                              </th>
                            )}
                            {activeDefinition.columns.date && (
                              <th className="px-5 py-3 text-right font-medium">Data</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#262A33]">
                          {report.rows.map((row, index) => {
                            const displayName =
                              activeDefinition.key === 'activities'
                                ? (AUDIT_ACTION_LABELS[row.name] ?? row.name)
                                : row.name;
                            const displayDetail =
                              activeDefinition.key === 'activities' && row.detail
                                ? (AUDIT_ENTITY_LABELS[row.detail] ?? row.detail)
                                : (row.detail ?? '—');
                            return (
                              <tr key={`${row.id ?? row.name}-${index}`} className="hover:bg-[#14161B]">
                                <td className="px-5 py-3 font-medium text-[#F4F4F5]">
                                  {displayName}
                                </td>
                                {activeDefinition.columns.detail && (
                                  <td className="px-4 py-3 text-[#B5BAC4]">{displayDetail}</td>
                                )}
                                {activeDefinition.columns.category && (
                                  <td className="px-4 py-3 text-[#B5BAC4]">
                                    {row.category ?? '—'}
                                  </td>
                                )}
                                {activeDefinition.columns.status && (
                                  <td className="px-4 py-3 text-[#B5BAC4]">
                                    {row.status ? (STATUS_LABELS[row.status] ?? row.status) : '—'}
                                  </td>
                                )}
                                {activeDefinition.columns.paymentMethod && (
                                  <td className="px-4 py-3 text-[#B5BAC4]">
                                    {row.paymentMethod
                                      ? (PAYMENT_METHOD_LABELS[row.paymentMethod] ??
                                        row.paymentMethod)
                                      : '—'}
                                  </td>
                                )}
                                {activeDefinition.columns.actorName && (
                                  <td className="px-4 py-3 text-[#B5BAC4]">
                                    {row.actorName ?? '—'}
                                  </td>
                                )}
                                {activeDefinition.columns.operationsCount && (
                                  <td className="px-4 py-3 text-right tabular-nums text-[#F4F4F5]">
                                    {row.operationsCount ?? 0}
                                  </td>
                                )}
                                {activeDefinition.columns.quantity && (
                                  <td className="px-4 py-3 text-right tabular-nums text-[#F4F4F5]">
                                    {row.quantity !== null && row.quantity !== undefined
                                      ? formatQuantityBr(row.quantity)
                                      : '—'}
                                  </td>
                                )}
                                {activeDefinition.columns.minQuantity && (
                                  <td className="px-4 py-3 text-right tabular-nums text-[#B5BAC4]">
                                    {row.minQuantity !== null && row.minQuantity !== undefined
                                      ? formatQuantityBr(row.minQuantity)
                                      : '—'}
                                  </td>
                                )}
                                {activeDefinition.columns.outQty && (
                                  <td className="px-4 py-3 text-right tabular-nums text-[#B5BAC4]">
                                    {row.outQty !== null && row.outQty !== undefined
                                      ? formatQuantityBr(row.outQty)
                                      : '—'}
                                  </td>
                                )}
                                {activeDefinition.columns.valueCents && (
                                  <td className="px-4 py-3 text-right tabular-nums font-medium text-[#F4F4F5]">
                                    {row.valueCents !== null && row.valueCents !== undefined
                                      ? formatCentsToBrl(row.valueCents)
                                      : '—'}
                                  </td>
                                )}
                                {activeDefinition.columns.date && (
                                  <td className="px-5 py-3 text-right tabular-nums text-xs text-[#9BA2B0]">
                                    {row.date ? formatDateTimeBr(row.date) : '—'}
                                  </td>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              )}

              {/* Notas explícitas de cálculo e transparência */}
              {report.formulaNotes.length > 0 && (
                <div className="rounded-xl border border-[#262A33] bg-[#14161B] p-4">
                  <div className="flex items-start gap-2.5">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#9BA2B0]" aria-hidden="true" />
                    <div className="space-y-1 text-xs text-[#B5BAC4]">
                      <p className="font-medium text-[#F4F4F5]">Notas de cálculo e escopo</p>
                      <ul className="list-disc space-y-1 pl-4">
                        {report.formulaNotes.map((note, idx) => (
                          <li key={idx}>{note}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}
    </AppShell>
  );
}
