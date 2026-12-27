import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Briefcase,
  Building2,
  CalendarDays,
  Contact2,
  Package,
  Plus,
  RefreshCw,
  ShoppingCart,
  Tags,
  Users,
  UtensilsCrossed,
  Wrench,
} from 'lucide-react';
import { AppShell } from '@/src/components/layout/AppShell';
import { ChartFrame } from '@/src/components/charts/ChartFrame';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { Alert, Button, Card, CardHeader, EmptyState, Input, Select, Spinner, type SelectOption } from '@/src/components/ui';
import { formatCentsToBrl, formatQuantityBr } from '@/src/lib/catalogValidation';
import {
  formatDateTimeBr,
  formatIsoDateBr,
  getSegmentOperationalModule,
  getTodayIsoDate,
  resolveDashboardDateRange,
} from '@/src/lib/operationsValidation';
import { getSegmentOperationalCategory } from '@/src/lib/permissions';
import { useAuth } from '@/src/hooks/useAuth';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import { fetchBusinessDashboardSummary } from '@/src/services/dashboard/dashboardService';
import { listAppointments } from '@/src/services/operations/appointmentsService';
import { APPOINTMENT_STATUS_CHIP_CLASSES, formatTimeBr } from '@/src/modules/operations/appointmentDisplay';
import {
  APPOINTMENT_STATUS_LABELS,
  BUSINESS_ROLE_LABELS,
  type AppointmentRecord,
  type DashboardPeriodPreset,
  type DashboardRankingItem,
  type DashboardSummary,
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

const AUDIT_ACTION_LABELS: Record<string, string> = {
  business_created: 'Estabelecimento criado',
  business_sensitive_update: 'Dados sensíveis atualizados',
  member_added: 'Membro adicionado',
  member_updated: 'Papel de membro atualizado',
  customer_archived: 'Cliente arquivado',
  customer_reactivated: 'Cliente reativado',
  category_deactivated: 'Categoria desativada',
  service_price_updated: 'Preço de serviço atualizado',
  product_price_updated: 'Preço de produto atualizado',
  inventory_adjusted: 'Ajuste de estoque',
  appointment_created: 'Agendamento criado',
  appointment_rescheduled: 'Agendamento reagendado',
  appointment_status_changed: 'Status de agendamento atualizado',
  sale_completed: 'Venda concluída',
  sale_canceled: 'Venda cancelada',
  work_order_created: 'Ordem de serviço aberta',
  work_order_status_changed: 'Status de ordem atualizado',
  food_order_created: 'Pedido registrado',
  food_order_status_changed: 'Status de pedido atualizado',
};

function MetricTile({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'default' | 'warning';
}) {
  return (
    <Card padded={false} className="p-4 sm:p-5">
      <p className="text-xs text-[#9BA2B0]">{label}</p>
      <p
        className={`mt-2 font-display text-2xl font-semibold tabular-nums ${
          tone === 'warning' ? 'text-[#FBBF24]' : 'text-[#F4F4F5]'
        }`}
      >
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-[#B5BAC4]">{hint}</p>}
    </Card>
  );
}

function RankingCard({
  title,
  emptyText,
  items,
  valueType = 'currency',
}: {
  title: string;
  emptyText: string;
  items: DashboardRankingItem[];
  valueType?: 'currency' | 'qty';
}) {
  return (
    <Card padded={false} className="p-5">
      <h3 className="text-sm font-semibold text-[#F4F4F5]">{title}</h3>
      {items.length === 0 ? (
        <p className="mt-4 text-xs text-[#9BA2B0]">{emptyText}</p>
      ) : (
        <ul className="mt-4 divide-y divide-[#262A33]">
          {items.map((item, idx) => (
            <li key={`${item.name}-${idx}`} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium text-[#F4F4F5]">{item.name}</p>
                <p className="text-xs text-[#9BA2B0] tabular-nums">
                  {formatQuantityBr(item.quantity)} un./vezes
                </p>
              </div>
              <span className="shrink-0 font-mono text-xs text-[#F4F4F5] tabular-nums">
                {valueType === 'currency' ? formatCentsToBrl(item.revenueCents) : formatQuantityBr(item.quantity)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { supabaseStatus, user } = useAuth();
  const {
    businesses,
    activeBusiness,
    activeSegment,
    loading,
    error,
    refreshBusinesses,
  } = useActiveBusiness();

  const tz = activeBusiness?.timezone || 'America/Sao_Paulo';
  const [preset, setPreset] = useState<DashboardPeriodPreset>('last30');
  const [customStart, setCustomStart] = useState(() => getTodayIsoDate(tz));
  const [customEnd, setCustomEnd] = useState(() => getTodayIsoDate(tz));
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [dashLoading, setDashLoading] = useState(false);
  const [dashError, setDashError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);
  const todayRequestSeqRef = useRef(0);
  const [todayAppointments, setTodayAppointments] = useState<AppointmentRecord[]>([]);
  const [todayRevenueCents, setTodayRevenueCents] = useState<number | null>(null);
  const [todayLoading, setTodayLoading] = useState(false);
  const [todayError, setTodayError] = useState<string | null>(null);

  const category = getSegmentOperationalCategory(activeSegment);
  const opModule = getSegmentOperationalModule(activeBusiness?.segmentSlug ?? activeSegment?.slug);
  const slug = activeBusiness?.segmentSlug ?? activeSegment?.slug;
  const isBarbershop = slug === 'barbershop';
  const todayIso = useMemo(() => getTodayIsoDate(tz), [tz]);

  const range = useMemo(
    () => resolveDashboardDateRange(preset, tz, customStart, customEnd),
    [preset, tz, customStart, customEnd]
  );

  const loadSummary = useCallback(async () => {
    if (!supabaseStatus.configured || !activeBusiness) {
      setSummary(null);
      setDashError(null);
      return;
    }

    const seq = ++requestSeqRef.current;
    setDashLoading(true);
    setDashError(null);

    const res = await fetchBusinessDashboardSummary({
      businessId: activeBusiness.id,
      startDate: range.startDate,
      endDate: range.endDate,
      timezone: tz,
    });

    if (seq !== requestSeqRef.current) return;
    setDashLoading(false);

    if (!res.ok || !res.data) {
      setSummary(null);
      setDashError(res.error ?? 'Não foi possível carregar os indicadores do painel.');
      return;
    }

    setSummary(res.data);
  }, [supabaseStatus.configured, activeBusiness, range.startDate, range.endDate, tz]);

  const loadBarbershopToday = useCallback(async () => {
    if (!supabaseStatus.configured || !activeBusiness || !isBarbershop) {
      setTodayAppointments([]);
      setTodayRevenueCents(null);
      setTodayError(null);
      return;
    }

    const seq = ++todayRequestSeqRef.current;
    setTodayLoading(true);
    setTodayError(null);
    const startIso = new Date(`${todayIso}T00:00:00`).toISOString();
    const endIso = new Date(`${todayIso}T23:59:59`).toISOString();

    const [apptRes, revRes] = await Promise.all([
      listAppointments({ businessId: activeBusiness.id, startIso, endIso }),
      fetchBusinessDashboardSummary({
        businessId: activeBusiness.id,
        startDate: todayIso,
        endDate: todayIso,
        timezone: tz,
      }),
    ]);

    if (seq !== todayRequestSeqRef.current) return;
    setTodayLoading(false);

    if (apptRes.ok && apptRes.data) {
      setTodayAppointments(apptRes.data);
    } else {
      setTodayAppointments([]);
      setTodayError(apptRes.error ?? 'Não foi possível carregar os horários de hoje.');
    }

    if (revRes.ok && revRes.data) {
      setTodayRevenueCents(revRes.data.financial.revenueCents);
    } else {
      setTodayRevenueCents(null);
    }
  }, [supabaseStatus.configured, activeBusiness, isBarbershop, todayIso, tz]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    void loadBarbershopToday();
  }, [loadBarbershopToday]);

  const upcomingBarbershopAppointments = useMemo(() => {
    return [...todayAppointments]
      .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
      .filter((a) => !['completed', 'canceled', 'no_show'].includes(a.status))
      .slice(0, 5);
  }, [todayAppointments]);

  const operationalAlerts = useMemo(() => {
    if (!summary) return [] as Array<{ label: string; to: string }>;
    const list: Array<{ label: string; to: string }> = [];
    if (summary.counts.outOfStockProducts > 0) {
      list.push({
        label: `${summary.counts.outOfStockProducts} produto(s) sem saldo em estoque`,
        to: APP_ROUTES.inventory,
      });
    } else if (summary.counts.lowStockProducts > 0) {
      list.push({
        label: `${summary.counts.lowStockProducts} produto(s) abaixo do estoque mínimo`,
        to: APP_ROUTES.inventory,
      });
    }
    if (opModule === 'appointments' && summary.appointments.scheduled > 0) {
      list.push({
        label: `${summary.appointments.scheduled} agendamento(s) aguardando confirmação`,
        to: APP_ROUTES.appointments,
      });
    }
    if (opModule === 'workOrders' && summary.workOrders.awaitingApprovalCount > 0) {
      list.push({
        label: `${summary.workOrders.awaitingApprovalCount} ordem(ns) aguardando aprovação`,
        to: APP_ROUTES.workOrders,
      });
    }
    if (opModule === 'workOrders' && summary.workOrders.awaitingPartsCount > 0) {
      list.push({
        label: `${summary.workOrders.awaitingPartsCount} ordem(ns) aguardando peças`,
        to: APP_ROUTES.workOrders,
      });
    }
    if (opModule === 'foodOrders' && summary.foodOrders.preparingCount + summary.foodOrders.receivedCount > 0) {
      list.push({
        label: `${summary.foodOrders.preparingCount + summary.foodOrders.receivedCount} pedido(s) em andamento na cozinha`,
        to: APP_ROUTES.foodOrders,
      });
    }
    return list;
  }, [summary, opModule]);

  const maxDailyRev = useMemo(() => {
    if (!summary || summary.revenueByDay.length === 0) return 0;
    return Math.max(...summary.revenueByDay.map((d) => d.revenueCents), 1);
  }, [summary]);

  const operationalShortcut = useMemo(() => {
    if (opModule === 'sales') {
      return { label: 'Vendas e caixa', desc: 'PDV, variações e histórico', to: APP_ROUTES.sales, Icon: ShoppingCart };
    }
    if (opModule === 'workOrders') {
      return { label: 'Ordens de serviço', desc: 'Veículos, peças e status', to: APP_ROUTES.workOrders, Icon: Wrench };
    }
    if (opModule === 'foodOrders') {
      return { label: 'Pedidos e cozinha', desc: 'Preparo, mesas e adicionais', to: APP_ROUTES.foodOrders, Icon: UtensilsCrossed };
    }
    return { label: 'Agenda e atendimentos', desc: 'Horários, profissionais e fila', to: APP_ROUTES.appointments, Icon: CalendarDays };
  }, [opModule]);

  return (
    <AppShell
      breadcrumb={activeBusiness ? activeBusiness.segmentName : 'Plataforma'}
      title={activeBusiness ? activeBusiness.name : 'Painel de gestão'}
      headerAction={
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => navigate(APP_ROUTES.onboardingSegment)}
        >
          Novo estabelecimento
        </Button>
      }
    >
      <PageMeta
        title="Painel — BREVIO"
        description="Dashboard operacional com indicadores reais do seu estabelecimento na BREVIO."
        noindex={true}
        canonicalPath={APP_ROUTES.dashboard}
      />

      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        {!supabaseStatus.configured && (
          <Alert tone="warning" title="Banco de dados Supabase não conectado">
            Nenhum estabelecimento, venda, agendamento ou indicador fictício é exibido. Configure{' '}
            <span className="font-mono text-xs text-[#F4F4F5]">VITE_SUPABASE_URL</span> e{' '}
            <span className="font-mono text-xs text-[#F4F4F5]">VITE_SUPABASE_ANON_KEY</span> e aplique as
            migrations em <span className="font-mono text-xs text-[#F4F4F5]">supabase/migrations/</span>{' '}
            para ativar os dashboards e módulos operacionais reais.
          </Alert>
        )}

        {error && (
          <Alert tone="danger" title="Falha ao sincronizar estabelecimentos">
            <p>{error}</p>
            <div className="mt-3">
              <Button size="sm" variant="secondary" onClick={() => void refreshBusinesses()}>
                Tentar novamente
              </Button>
            </div>
          </Alert>
        )}

        {loading && !activeBusiness && (
          <div className="flex justify-center py-12">
            <Spinner label="Carregando contexto do estabelecimento ativo..." />
          </div>
        )}

        {supabaseStatus.configured && !loading && !error && !activeBusiness && (
          <EmptyState
            title="Sua conta ainda não possui estabelecimentos"
            description="Cadastre seu primeiro estabelecimento escolhendo um dos 12 segmentos disponíveis."
            action={
              <Button
                rightIcon={<ArrowRight className="h-4 w-4" />}
                onClick={() => navigate(APP_ROUTES.onboardingSegment)}
              >
                Cadastrar estabelecimento
              </Button>
            }
          />
        )}

        {activeBusiness && (
          <>
            {isBarbershop && (
              <section aria-label="Resumo de hoje" className="flex flex-col gap-4">
                <Card padded={false} className="p-5 sm:p-6">
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-[0.06em] text-[#9DB38F]">
                        Hoje · {formatIsoDateBr(todayIso)}
                      </p>
                      <h2 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-[#F4F4F5] tabular-nums">
                        {todayRevenueCents !== null
                          ? formatCentsToBrl(todayRevenueCents)
                          : todayLoading
                            ? 'Carregando...'
                            : '—'}
                      </h2>
                      <p className="mt-1 text-xs text-[#9BA2B0]">
                        Faturamento do dia · {todayAppointments.length} atendimento(s) na agenda
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:w-auto">
                      <Button
                        size="lg"
                        onClick={() => navigate(APP_ROUTES.appointments)}
                        leftIcon={<CalendarDays className="h-5 w-5" aria-hidden="true" />}
                        className="w-full sm:w-auto bg-[#9DB38F] text-[#0B0C0F] hover:bg-[#B0C5A2] min-h-[48px]"
                      >
                        Novo agendamento
                      </Button>
                      <Button
                        size="lg"
                        variant="secondary"
                        onClick={() => navigate(APP_ROUTES.sales)}
                        leftIcon={<ShoppingCart className="h-5 w-5" aria-hidden="true" />}
                        className="w-full sm:w-auto min-h-[48px]"
                      >
                        Nova venda
                      </Button>
                    </div>
                  </div>

                  <div className="mt-6 border-t border-[#262A33] pt-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#F4F4F5]">Próximos agendamentos</h3>
                      <Link
                        to={APP_ROUTES.appointments}
                        className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-[#9DB38F] hover:text-[#C7D7BC] transition-colors"
                      >
                        Ver agenda completa
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>

                    {todayError && (
                      <Alert tone="danger" className="mt-3">
                        {todayError}
                      </Alert>
                    )}

                    {todayLoading && todayAppointments.length === 0 ? (
                      <div className="py-6">
                        <Spinner label="Carregando horários de hoje..." />
                      </div>
                    ) : upcomingBarbershopAppointments.length === 0 ? (
                      <div className="mt-3 rounded-lg border border-[#262A33] bg-[#0B0C0F] p-5 text-center sm:text-left sm:flex sm:items-center sm:justify-between sm:gap-4">
                        <div>
                          <p className="text-sm font-medium text-[#F4F4F5]">
                            {todayAppointments.length === 0
                              ? 'Nenhum horário marcado para hoje'
                              : 'Todos os atendimentos de hoje foram finalizados'}
                          </p>
                          <p className="mt-1 text-xs text-[#9BA2B0]">
                            Abra a agenda para marcar um novo corte ou barba.
                          </p>
                        </div>
                        <Button
                          variant="secondary"
                          onClick={() => navigate(APP_ROUTES.appointments)}
                          leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                          className="mt-3 sm:mt-0 shrink-0 min-h-[44px]"
                        >
                          Agendar horário
                        </Button>
                      </div>
                    ) : (
                      <div className="mt-3 flex flex-col gap-2.5">
                        {upcomingBarbershopAppointments.map((appt) => (
                          <div
                            key={appt.id}
                            className="flex flex-col gap-3 rounded-lg border border-[#262A33] bg-[#0B0C0F] p-4 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <span className="shrink-0 rounded-md border border-[#262A33] bg-[#14161B] px-2.5 py-1.5 font-display text-base font-semibold tabular-nums text-[#F4F4F5]">
                                {formatTimeBr(appt.startsAt, tz)}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[#F4F4F5]">
                                  {appt.customerName}
                                </p>
                                <p className="mt-0.5 truncate text-xs text-[#B5BAC4]">
                                  {appt.items.map((i) => i.serviceName).join(', ') || 'Atendimento'}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`inline-flex w-fit shrink-0 items-center rounded-md border px-2.5 py-1 text-xs font-medium ${APPOINTMENT_STATUS_CHIP_CLASSES[appt.status]}`}
                            >
                              {APPOINTMENT_STATUS_LABELS[appt.status]}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </Card>
              </section>
            )}

            {/* Filtro de período dos indicadores secundários */}
            <Card padded={false} className="p-4 sm:p-5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <p className="text-xs text-[#9BA2B0]">
                    {activeBusiness.segmentName}
                    {category ? ` · ${category}` : ''} · {BUSINESS_ROLE_LABELS[activeBusiness.role]}
                  </p>
                  <p className="mt-1 text-sm font-medium text-[#F4F4F5]">
                    Período: {range.label}{' '}
                    <span className="text-xs font-normal text-[#9BA2B0]">
                      ({formatIsoDateBr(range.startDate)} a {formatIsoDateBr(range.endDate)})
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-end gap-2">
                  <div className="w-48">
                    <Select
                      aria-label="Período dos indicadores"
                      options={PERIOD_OPTIONS}
                      value={preset}
                      onChange={(e) => setPreset(e.target.value as DashboardPeriodPreset)}
                    />
                  </div>
                  {preset === 'custom' && (
                    <>
                      <div className="w-36">
                        <Input
                          type="date"
                          aria-label="Data inicial"
                          value={customStart}
                          onChange={(e) => setCustomStart(e.target.value)}
                        />
                      </div>
                      <div className="w-36">
                        <Input
                          type="date"
                          aria-label="Data final"
                          value={customEnd}
                          onChange={(e) => setCustomEnd(e.target.value)}
                        />
                      </div>
                    </>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      void loadSummary();
                      if (isBarbershop) void loadBarbershopToday();
                    }}
                    disabled={dashLoading || todayLoading}
                    leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${dashLoading || todayLoading ? 'animate-spin' : ''}`} />}
                  >
                    Atualizar
                  </Button>
                </div>
              </div>
            </Card>

            {dashError && (
              <Alert tone="danger" title="Não foi possível carregar os indicadores reais">
                <p>{dashError}</p>
                <div className="mt-3">
                  <Button size="sm" variant="secondary" onClick={() => void loadSummary()}>
                    Tentar novamente
                  </Button>
                </div>
              </Alert>
            )}

            {dashLoading && !summary && (
              <div className="flex justify-center py-10">
                <Spinner label="Calculando indicadores do período..." />
              </div>
            )}

            {summary && (
              <>
                {/* Alertas operacionais reais */}
                {operationalAlerts.length > 0 && (
                  <Alert tone="warning" title="Alertas operacionais">
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                      {operationalAlerts.map((al) => (
                        <button
                          key={al.label}
                          type="button"
                          onClick={() => navigate(al.to)}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#FBBF24]/30 bg-[#191C22] px-3 py-2 text-left text-xs text-[#F4F4F5] hover:border-[#FBBF24]/60 cursor-pointer"
                        >
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#FBBF24]" aria-hidden="true" />
                          <span>{al.label}</span>
                        </button>
                      ))}
                    </div>
                  </Alert>
                )}

                {/* Indicadores compartilhados */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <MetricTile
                    label="Faturamento registrado"
                    value={formatCentsToBrl(summary.financial.revenueCents)}
                    hint={`${summary.financial.transactionCount} lançamento(s) no período`}
                  />
                  <MetricTile
                    label="Clientes ativos"
                    value={formatQuantityBr(summary.counts.activeCustomers)}
                    hint="Base do estabelecimento"
                  />
                  <MetricTile
                    label="Catálogo ativo"
                    value={`${formatQuantityBr(summary.counts.activeServices)} serv. · ${formatQuantityBr(summary.counts.activeProducts)} prod.`}
                    hint={`${summary.counts.trackedProducts} com controle de estoque`}
                  />
                  <MetricTile
                    label="Alertas de estoque"
                    value={formatQuantityBr(summary.counts.lowStockProducts)}
                    hint={`${summary.counts.outOfStockProducts} zerado(s)`}
                    tone={summary.counts.lowStockProducts > 0 ? 'warning' : 'default'}
                  />
                </div>

                {/* Indicadores adaptados por segmento */}
                {opModule === 'appointments' && (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <MetricTile
                      label={slug === 'car-wash' ? 'Atendimentos hoje' : 'Agendamentos hoje'}
                      value={formatQuantityBr(summary.appointments.todayCount)}
                      hint={`${summary.appointments.total} no período`}
                    />
                    <MetricTile
                      label="Concluídos no período"
                      value={formatQuantityBr(summary.appointments.completed)}
                      hint={`${summary.appointments.canceled} cancel. · ${summary.appointments.noShow} ausência(s)`}
                    />
                    <MetricTile
                      label={slug === 'car-wash' ? 'Veículos atendidos' : 'Em andamento / confirmados'}
                      value={formatQuantityBr(
                        slug === 'car-wash'
                          ? summary.appointments.vehiclesServed
                          : summary.appointments.confirmed + summary.appointments.inProgress
                      )}
                      hint={`${summary.appointments.scheduled} pendente(s)`}
                    />
                    <MetricTile
                      label="Receita de atendimentos"
                      value={formatCentsToBrl(summary.appointments.revenueCents)}
                      hint="Concluídos no período"
                    />
                  </div>
                )}

                {opModule === 'sales' && (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <MetricTile
                      label="Vendas concluídas"
                      value={formatQuantityBr(summary.sales.count)}
                      hint={`${summary.sales.canceledCount} cancelada(s)`}
                    />
                    <MetricTile
                      label="Itens vendidos"
                      value={formatQuantityBr(summary.sales.itemsSold)}
                      hint="Unidades no período"
                    />
                    <MetricTile
                      label="Receita de vendas"
                      value={formatCentsToBrl(summary.sales.revenueCents)}
                      hint="Valores registrados no servidor"
                    />
                    <MetricTile
                      label="Movimentações de estoque"
                      value={`${summary.inventoryMovements.inCount} ent. · ${summary.inventoryMovements.outCount} saí.`}
                      hint={`${summary.inventoryMovements.adjustmentCount} ajuste(s)`}
                    />
                  </div>
                )}

                {opModule === 'workOrders' && (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <MetricTile
                      label="Ordens em aberto"
                      value={formatQuantityBr(
                        summary.workOrders.openCount +
                          summary.workOrders.evaluatingCount +
                          summary.workOrders.awaitingApprovalCount +
                          summary.workOrders.awaitingPartsCount +
                          summary.workOrders.inProgressCount
                      )}
                      hint={`${summary.workOrders.awaitingApprovalCount} aguard. aprovação`}
                    />
                    <MetricTile
                      label="Veículos em atendimento"
                      value={formatQuantityBr(summary.workOrders.vehiclesInService)}
                      hint={`${summary.workOrders.awaitingPartsCount} aguard. peças`}
                    />
                    <MetricTile
                      label="Concluídas / entregues"
                      value={formatQuantityBr(summary.workOrders.completedCount + summary.workOrders.deliveredCount)}
                      hint={`${formatQuantityBr(summary.workOrders.partsUsedQty)} peça(s) usada(s)`}
                    />
                    <MetricTile
                      label="Receita de ordens"
                      value={formatCentsToBrl(summary.workOrders.revenueCents)}
                      hint="Concluídas/entregues no período"
                    />
                  </div>
                )}

                {opModule === 'foodOrders' && (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <MetricTile
                      label="Pedidos no período"
                      value={formatQuantityBr(summary.foodOrders.total)}
                      hint={`${summary.foodOrders.canceledCount} cancelado(s)`}
                    />
                    <MetricTile
                      label="Em preparação / prontos"
                      value={formatQuantityBr(
                        summary.foodOrders.receivedCount +
                          summary.foodOrders.confirmedCount +
                          summary.foodOrders.preparingCount +
                          summary.foodOrders.readyCount
                      )}
                      hint={`${summary.foodOrders.completedCount} concluído(s)`}
                    />
                    <MetricTile
                      label={slug === 'restaurant' ? 'Mesas ocupadas' : 'Prontos / entrega'}
                      value={
                        slug === 'restaurant'
                          ? `${summary.foodOrders.occupiedTables} / ${summary.foodOrders.totalTables}`
                          : formatQuantityBr(summary.foodOrders.readyCount + summary.foodOrders.outForDeliveryCount)
                      }
                      hint={slug === 'restaurant' ? 'Situação atual do salão' : 'Em saída ou retirada'}
                    />
                    <MetricTile
                      label="Receita de pedidos"
                      value={formatCentsToBrl(summary.foodOrders.revenueCents)}
                      hint="Concluídos no período"
                    />
                  </div>
                )}

                {/* Gráfico real de faturamento por dia */}
                <ChartFrame
                  title="Faturamento diário registrado"
                  subtitle={`Movimentações entre ${formatIsoDateBr(range.startDate)} e ${formatIsoDateBr(range.endDate)}`}
                >
                  {summary.revenueByDay.length === 0 ? (
                    <EmptyState
                      title="Nenhuma movimentação financeira neste período"
                      description="Ao concluir atendimentos, vendas, ordens de serviço ou pedidos, os valores reais aparecerão aqui automaticamente."
                    />
                  ) : (
                    <div className="flex flex-col gap-3">
                      <div className="flex h-44 items-end gap-2 overflow-x-auto pb-2" role="img" aria-label="Gráfico de barras de faturamento diário real">
                        {summary.revenueByDay.map((d) => {
                          const pct = Math.max(4, Math.round((d.revenueCents / maxDailyRev) * 100));
                          return (
                            <div key={d.date} className="flex min-w-[44px] flex-1 flex-col items-center gap-1.5">
                              <span className="text-[10px] font-mono text-[#B5BAC4] tabular-nums">
                                {formatCentsToBrl(d.revenueCents)}
                              </span>
                              <div className="flex h-28 w-full items-end justify-center rounded bg-[#14161B] px-1">
                                <div
                                  className="w-full max-w-[32px] rounded-t bg-[#F4F4F5]/85 transition-all"
                                  style={{ height: `${pct}%` }}
                                  title={`${formatIsoDateBr(d.date)}: ${formatCentsToBrl(d.revenueCents)}`}
                                />
                              </div>
                              <span className="text-[10px] text-[#9BA2B0] tabular-nums">
                                {d.date.slice(8, 10)}/{d.date.slice(5, 7)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                      <p className="text-xs text-[#9BA2B0] tabular-nums">
                        Receitas: <strong className="text-[#F4F4F5]">{formatCentsToBrl(summary.financial.revenueCents)}</strong> · Estornos/despesas:{' '}
                        <strong className="text-[#F4F4F5]">{formatCentsToBrl(summary.financial.expensesCents)}</strong> · Saldo líquido:{' '}
                        <strong className="text-[#F4F4F5]">{formatCentsToBrl(summary.financial.netCents)}</strong>
                      </p>
                    </div>
                  )}
                </ChartFrame>

                {/* Rankings reais por segmento */}
                <div className="grid gap-4 lg:grid-cols-2">
                  {opModule === 'appointments' && (
                    <RankingCard
                      title={slug === 'aesthetics-clinic' ? 'Procedimentos mais procurados' : 'Serviços mais realizados'}
                      emptyText="Conclua agendamentos no período para visualizar os serviços mais realizados."
                      items={summary.appointments.topServices}
                    />
                  )}
                  {opModule === 'sales' && (
                    <>
                      <RankingCard
                        title="Produtos mais vendidos"
                        emptyText="Finalize vendas no período para ver os produtos mais vendidos."
                        items={summary.sales.topProducts}
                      />
                      <RankingCard
                        title="Categorias mais vendidas"
                        emptyText="As categorias mais vendidas aparecerão assim que houver vendas concluídas."
                        items={summary.sales.topCategories}
                      />
                    </>
                  )}
                  {opModule === 'foodOrders' && (
                    <>
                      <RankingCard
                        title={slug === 'pizzeria' ? 'Pizzas e itens mais vendidos' : 'Produtos mais vendidos'}
                        emptyText="Registre pedidos no período para ver os itens mais vendidos."
                        items={summary.foodOrders.topProducts}
                      />
                      <RankingCard
                        title={slug === 'pizzeria' ? 'Sabores, bordas e adicionais' : 'Complementos mais escolhidos'}
                        emptyText="Nenhum adicional ou sabor registrado em pedidos neste período."
                        items={summary.foodOrders.topModifiers}
                      />
                    </>
                  )}

                  {/* Atividades recentes */}
                  <Card padded={false} className="p-5">
                    <h3 className="text-sm font-semibold text-[#F4F4F5]">Atividades recentes</h3>
                    {summary.recentActivities.length === 0 ? (
                      <p className="mt-4 text-xs text-[#9BA2B0]">Nenhuma atividade registrada ainda.</p>
                    ) : (
                      <ul className="mt-4 divide-y divide-[#262A33]">
                        {summary.recentActivities.map((act) => (
                          <li key={act.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                            <span className="font-medium text-[#F4F4F5]">
                              {AUDIT_ACTION_LABELS[act.action] ?? act.action}
                            </span>
                            <span className="shrink-0 text-[#9BA2B0] tabular-nums">
                              {formatDateTimeBr(act.createdAt, tz)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card>
                </div>
              </>
            )}
          </>
        )}

        {/* Atalhos rápidos */}
        <Card>
          <CardHeader
            title="Acesso rápido operacional"
            description={
              user?.email
                ? `Módulos compartilhados e fluxo diário do segmento (${businesses.length} estabelecimento${businesses.length === 1 ? '' : 's'}).`
                : 'Ações principais da plataforma.'
            }
          />
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 border-t border-[#262A33] pt-5">
            {(() => {
              const OpIcon = operationalShortcut.Icon;
              return (
                <button
                  type="button"
                  onClick={() => navigate(operationalShortcut.to)}
                  className="flex flex-col items-start rounded-md border border-[#363C49] bg-[#191C22] p-4 text-left transition-colors hover:bg-[#191C22] cursor-pointer"
                >
                  <OpIcon className="h-4 w-4 text-[#F4F4F5]" aria-hidden="true" />
                  <span className="mt-3 text-sm font-medium text-[#F4F4F5]">{operationalShortcut.label}</span>
                  <span className="mt-1 text-xs text-[#B5BAC4]">{operationalShortcut.desc}</span>
                </button>
              );
            })()}
            {[
              { label: 'Clientes', desc: 'Cadastro e histórico', to: APP_ROUTES.customers, Icon: Contact2 },
              { label: 'Serviços', desc: 'Preços e duração', to: APP_ROUTES.services, Icon: Briefcase },
              { label: 'Produtos', desc: 'Catálogo e SKU', to: APP_ROUTES.products, Icon: Package },
              { label: 'Categorias', desc: 'Organização do catálogo', to: APP_ROUTES.categories, Icon: Tags },
              { label: 'Estoque', desc: 'Entradas, saídas e ajustes', to: APP_ROUTES.inventory, Icon: Boxes },
              { label: 'Estabelecimentos', desc: 'Unidades e segmentos', to: APP_ROUTES.businesses, Icon: Building2 },
              { label: 'Equipe', desc: 'Papéis e permissões', to: APP_ROUTES.team, Icon: Users },
            ].map((item) => {
              const Icon = item.Icon;
              return (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => navigate(item.to)}
                  className="flex flex-col items-start rounded-md border border-[#262A33] bg-[#14161B] p-4 text-left transition-colors hover:border-[#363C49] hover:bg-[#191C22] cursor-pointer"
                >
                  <Icon className="h-4 w-4 text-[#F4F4F5]" aria-hidden="true" />
                  <span className="mt-3 text-sm font-medium text-[#F4F4F5]">{item.label}</span>
                  <span className="mt-1 text-xs text-[#9BA2B0]">{item.desc}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-5 text-xs text-[#9BA2B0]">
            Relatórios estão disponíveis no menu lateral. A cobrança recorrente ainda não está ativa.
          </p>
        </Card>
      </div>
    </AppShell>
  );
}
