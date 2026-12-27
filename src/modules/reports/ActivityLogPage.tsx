import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { AppShell } from '@/src/components/layout/AppShell';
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
import { formatDateTimeBr } from '@/src/lib/operationsValidation';
import { AUDIT_ACTION_LABELS, AUDIT_ENTITY_LABELS } from '@/src/lib/reportCatalog';
import { useAuth } from '@/src/hooks/useAuth';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import {
  fetchBusinessAuditLogs,
  fetchOperationalAlerts,
} from '@/src/services/reports/reportsService';
import type { AuditLogEntry, OperationalAlertItem } from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';

const ACTION_OPTIONS: SelectOption[] = [
  { value: '', label: 'Todas as ações' },
  ...Object.entries(AUDIT_ACTION_LABELS).map(([value, label]) => ({ value, label })),
];

const ENTITY_OPTIONS: SelectOption[] = [
  { value: '', label: 'Todas as áreas' },
  ...Object.entries(AUDIT_ENTITY_LABELS).map(([value, label]) => ({ value, label })),
];

const PAGE_SIZE = 25;

function summarizeMetadata(metadata: Record<string, unknown>): string {
  const keys = Object.keys(metadata);
  if (keys.length === 0) return '—';
  const safeParts: string[] = [];
  for (const key of keys.slice(0, 4)) {
    const val = metadata[key];
    if (val === null || val === undefined || typeof val === 'object') continue;
    safeParts.push(`${key}: ${String(val)}`);
  }
  return safeParts.length > 0 ? safeParts.join(' · ') : '—';
}

export function ActivityLogPage() {
  const { supabaseStatus } = useAuth();
  const isConfigured = supabaseStatus.configured;
  const { activeBusiness, permissions, loading: businessLoading } =
    useActiveBusiness();

  const [alerts, setAlerts] = useState<OperationalAlertItem[]>([]);
  const [alertsError, setAlertsError] = useState<string | null>(null);
  const [alertsLoading, setAlertsLoading] = useState(false);

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [logsLoading, setLogsLoading] = useState(false);

  const [actionFilter, setActionFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const timezone = activeBusiness?.timezone || 'America/Sao_Paulo';

  const loadAlerts = useCallback(async () => {
    if (!activeBusiness || !isConfigured) return;
    setAlertsLoading(true);
    setAlertsError(null);
    const res = await fetchOperationalAlerts({ businessId: activeBusiness.id, timezone });
    setAlertsLoading(false);
    if (!res.ok || !res.data) {
      setAlertsError(res.error ?? 'Não foi possível carregar os alertas operacionais.');
      setAlerts([]);
      return;
    }
    setAlerts(res.data.alerts);
  }, [activeBusiness, isConfigured, timezone]);

  const loadLogs = useCallback(async () => {
    if (!activeBusiness || !permissions.canViewAuditLogs || !isConfigured) return;
    setLogsLoading(true);
    setLogsError(null);
    const res = await fetchBusinessAuditLogs({
      businessId: activeBusiness.id,
      action: actionFilter || undefined,
      entityType: entityFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      page,
      pageSize: PAGE_SIZE,
    });
    setLogsLoading(false);
    if (!res.ok || !res.data) {
      setLogsError(res.error ?? 'Não foi possível carregar o histórico de atividades.');
      setLogs([]);
      setTotalCount(0);
      return;
    }
    setLogs(res.data.items);
    setTotalCount(res.data.totalCount);
  }, [
    actionFilter,
    activeBusiness,
    endDate,
    entityFilter,
    isConfigured,
    page,
    permissions.canViewAuditLogs,
    startDate,
  ]);

  useEffect(() => {
    if (!activeBusiness || !isConfigured) return;
    void loadAlerts();
  }, [activeBusiness, isConfigured, loadAlerts]);

  useEffect(() => {
    if (!activeBusiness || !permissions.canViewAuditLogs || !isConfigured) return;
    void loadLogs();
  }, [activeBusiness, isConfigured, loadLogs, permissions.canViewAuditLogs]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <AppShell
      title="Alertas e atividades"
      breadcrumb={`Painel · ${activeBusiness?.name ?? 'Estabelecimento'} · Atividades`}
      headerAction={
        permissions.canViewReports ? (
          <Link
            to={APP_ROUTES.reports}
            className="inline-flex min-h-[44px] h-11 sm:h-9 sm:min-h-0 items-center gap-2 rounded-md border border-[#262A33] bg-[#191C22] px-3 text-xs font-medium text-[#F4F4F5] hover:bg-[#191C22] transition-colors whitespace-nowrap"
          >
            <span>Abrir relatórios</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : undefined
      }
    >
      <PageMeta
        title="Alertas e atividades | BREVIO"
        description="Alertas operacionais reais e histórico imutável de auditoria do estabelecimento."
        canonicalPath={APP_ROUTES.activity}
        noindex={true}
      />

      {businessLoading ? (
        <div className="flex min-h-[240px] items-center justify-center">
          <Spinner label="Carregando estabelecimento ativo..." />
        </div>
      ) : !activeBusiness ? (
        <EmptyState
          title="Nenhum estabelecimento selecionado"
          description="Selecione um estabelecimento para visualizar alertas operacionais e auditoria."
        />
      ) : !isConfigured ? (
        <Alert tone="warning" title="Ambiente sem conexão Supabase">
          Banco de dados Supabase não conectado neste ambiente. Configure VITE_SUPABASE_URL e
          VITE_SUPABASE_ANON_KEY para consultar alertas operacionais e histórico de auditoria reais.
        </Alert>
      ) : (
        <div className="space-y-6">
          {/* Alertas operacionais reais (sem notificações fictícias) */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardHeader
                title="Alertas operacionais atuais"
                description="Calculados em tempo real a partir de estoque, agenda, ordens de serviço e pedidos."
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void loadAlerts()}
                disabled={alertsLoading}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Verificar agora</span>
              </Button>
            </div>

            <div className="mt-4">
              {alertsLoading ? (
                <div className="py-6">
                  <Spinner label="Verificando pendências operacionais..." />
                </div>
              ) : alertsError ? (
                <Alert tone="danger">{alertsError}</Alert>
              ) : alerts.length === 0 ? (
                <EmptyState
                  title="Nenhum alerta ativo"
                  description="Não há produtos zerados/abaixo do mínimo, agendamentos pendentes ou ordens e pedidos atrasados no momento."
                />
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {alerts.map((item) => (
                    <div
                      key={item.id}
                      className={`flex items-start justify-between gap-3 rounded-xl border p-4 ${
                        item.severity === 'danger'
                          ? 'border-[#7F1D1D] bg-[#1F1214]'
                          : 'border-[#78350F] bg-[#1E1912]'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <AlertTriangle
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            item.severity === 'danger' ? 'text-[#F87171]' : 'text-[#FBBF24]'
                          }`}
                          aria-hidden="true"
                        />
                        <div>
                          <p className="text-sm font-semibold text-[#F4F4F5]">{item.title}</p>
                          <p className="mt-1 text-xs text-[#B5BAC4]">{item.description}</p>
                        </div>
                      </div>
                      <Link
                        to={item.actionPath}
                        className="inline-flex min-h-[44px] shrink-0 items-center px-2 -my-2 text-xs font-medium text-[#F4F4F5] underline underline-offset-4 hover:text-[#D4D4D8]"
                      >
                        Abrir
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>

          {/* Trilha imutável de auditoria (owner/manager) */}
          {!permissions.canViewAuditLogs ? (
            <Alert tone="warning" title="Histórico de auditoria restrito">
              O histórico administrativo de atividades é acessível apenas por proprietários e
              gerentes deste estabelecimento.
            </Alert>
          ) : (
            <Card padded={false}>
              <div className="border-b border-[#262A33] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-[#B5BAC4]" aria-hidden="true" />
                      <h2 className="text-sm font-semibold text-[#F4F4F5]">
                        Histórico de atividades (imutável)
                      </h2>
                    </div>
                    <p className="mt-1 text-xs text-[#9BA2B0]">
                      Eventos críticos não podem ser editados nem excluídos. Senhas, tokens e
                      segredos não são gravados na auditoria.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void loadLogs()}
                    disabled={logsLoading}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Atualizar</span>
                  </Button>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Select
                    label="Ação"
                    value={actionFilter}
                    onChange={(e) => {
                      setActionFilter(e.target.value);
                      setPage(1);
                    }}
                    options={ACTION_OPTIONS}
                  />
                  <Select
                    label="Área"
                    value={entityFilter}
                    onChange={(e) => {
                      setEntityFilter(e.target.value);
                      setPage(1);
                    }}
                    options={ENTITY_OPTIONS}
                  />
                  <Input
                    type="date"
                    label="De"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setPage(1);
                    }}
                  />
                  <Input
                    type="date"
                    label="Até"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
              </div>

              {logsLoading ? (
                <div className="flex min-h-[180px] items-center justify-center">
                  <Spinner label="Carregando histórico de auditoria..." />
                </div>
              ) : logsError ? (
                <div className="p-5">
                  <Alert tone="danger">{logsError}</Alert>
                </div>
              ) : logs.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title="Nenhum evento registrado"
                    description="Não há registros de auditoria correspondentes aos filtros atuais."
                  />
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#262A33] bg-[#14171D] text-xs text-[#9BA2B0]">
                        <tr>
                          <th className="px-5 py-3 font-medium">Ação</th>
                          <th className="px-4 py-3 font-medium">Área</th>
                          <th className="px-4 py-3 font-medium">Responsável</th>
                          <th className="px-4 py-3 font-medium">Detalhes</th>
                          <th className="px-5 py-3 text-right font-medium">Data e hora</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#262A33]">
                        {logs.map((entry) => (
                          <tr key={entry.id} className="hover:bg-[#14161B]">
                            <td className="px-5 py-3 font-medium text-[#F4F4F5]">
                              {AUDIT_ACTION_LABELS[entry.action] ?? entry.action}
                            </td>
                            <td className="px-4 py-3 text-[#B5BAC4]">
                              {AUDIT_ENTITY_LABELS[entry.entityType] ?? entry.entityType}
                            </td>
                            <td className="px-4 py-3 text-[#B5BAC4]">{entry.actorName}</td>
                            <td className="px-4 py-3 text-xs text-[#9BA2B0]">
                              {summarizeMetadata(entry.metadata)}
                            </td>
                            <td className="px-5 py-3 text-right text-xs tabular-nums text-[#9BA2B0]">
                              {formatDateTimeBr(entry.createdAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {totalPages > 1 && (
                    <div className="flex items-center justify-between border-t border-[#262A33] px-5 py-3">
                      <p className="text-xs text-[#9BA2B0]">{totalCount} evento(s)</p>
                      <div className="flex items-center gap-2">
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
                    </div>
                  )}
                </>
              )}
            </Card>
          )}
        </div>
      )}
    </AppShell>
  );
}
