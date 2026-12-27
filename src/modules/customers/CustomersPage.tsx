import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import { AppShell } from '@/src/components/layout/AppShell';
import { PageMeta } from '@/src/components/seo/PageMeta';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  SegmentedTabs,
  Spinner,
  type TabItem,
} from '@/src/components/ui';
import { useAuth } from '@/src/hooks/useAuth';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import { useCustomersList } from '@/src/hooks/useCustomers';
import {
  createCustomer,
  setCustomerActiveStatus,
  updateCustomer,
} from '@/src/services/customers/customersService';
import {
  BUSINESS_ROLE_LABELS,
  type BusinessRole,
  type CustomerFormInput,
  type CustomerRecord,
  type CustomerStatusFilter,
} from '@/src/types/domain';
import { APP_ROUTES, getCustomerDetailPath } from '@/src/types/routes';
import { CustomerFormModal } from './CustomerFormModal';

const STATUS_TABS: TabItem<CustomerStatusFilter>[] = [
  { value: 'active', label: 'Ativos' },
  { value: 'archived', label: 'Arquivados' },
  { value: 'all', label: 'Todos' },
];

function formatDateBr(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(new Date(isoDate));
  } catch {
    return '—';
  }
}

function CustomersWorkspace({
  businessId,
  businessName,
  role,
}: {
  businessId: string;
  businessName: string;
  role: BusinessRole;
}) {
  const { permissions } = useActiveBusiness();
  const {
    items,
    totalCount,
    page,
    totalPages,
    loading,
    error,
    searchInput,
    appliedSearch,
    statusFilter,
    setSearchInput,
    submitSearchNow,
    setStatusFilter,
    setPage,
    refresh,
  } = useCustomersList({ businessId, enabled: true, pageSize: 20 });

  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; message: string } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRecord | null>(null);
  const [statusTarget, setStatusTarget] = useState<CustomerRecord | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const handleSearchSubmit = (event: FormEvent) => {
    event.preventDefault();
    submitSearchNow();
  };

  const handleCreateSubmit = async (input: CustomerFormInput) => {
    setFeedback(null);
    const result = await createCustomer({ businessId, role, input });
    if (!result.ok || !result.data) {
      return { ok: false, error: result.error ?? 'Não foi possível cadastrar o cliente.' };
    }
    setCreateOpen(false);
    setFeedback({
      tone: 'success',
      message: `Cliente "${result.data.fullName}" cadastrado com sucesso.`,
    });
    await refresh();
    return { ok: true };
  };

  const handleEditSubmit = async (input: CustomerFormInput) => {
    if (!editingCustomer) {
      return { ok: false, error: 'Cliente inválido para edição.' };
    }
    setFeedback(null);
    const result = await updateCustomer({
      businessId,
      customerId: editingCustomer.id,
      role,
      input,
    });
    if (!result.ok || !result.data) {
      return { ok: false, error: result.error ?? 'Não foi possível atualizar o cliente.' };
    }
    setEditingCustomer(null);
    setFeedback({
      tone: 'success',
      message: `Dados de "${result.data.fullName}" atualizados.`,
    });
    await refresh();
    return { ok: true };
  };

  const handleConfirmStatusToggle = async () => {
    if (!statusTarget || updatingStatus) return;
    setUpdatingStatus(true);
    setStatusError(null);
    setFeedback(null);

    const nextActive = !statusTarget.isActive;
    const result = await setCustomerActiveStatus({
      businessId,
      customerId: statusTarget.id,
      role,
      isActive: nextActive,
    });

    setUpdatingStatus(false);

    if (!result.ok || !result.data) {
      setStatusError(result.error ?? 'Não foi possível atualizar o status do cliente.');
      return;
    }

    setStatusTarget(null);
    setFeedback({
      tone: 'success',
      message: nextActive
        ? `Cliente "${result.data.fullName}" reativado.`
        : `Cliente "${result.data.fullName}" arquivado.`,
    });
    await refresh();
  };

  const emptyMessage = appliedSearch
    ? 'Nenhum cliente encontrado para a pesquisa e o filtro atuais.'
    : statusFilter === 'archived'
      ? 'Nenhum cliente arquivado neste estabelecimento.'
      : 'Nenhum cliente cadastrado ainda neste estabelecimento.';

  return (
    <div className="flex flex-col gap-6">
      {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

      {!permissions.canEditCustomers && (
        <Alert tone="neutral">
          Seu papel atual é <strong>{BUSINESS_ROLE_LABELS[role]}</strong>. Você pode visualizar e
          cadastrar clientes; edição e arquivamento são restritos a proprietários e gerentes.
        </Alert>
      )}

      {/* Barra de busca, filtros e ação principal */}
      <Card padded={false} className="p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <form onSubmit={handleSearchSubmit} className="flex flex-1 gap-2" role="search">
            <div className="relative flex-1 max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9BA2B0]"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Pesquisar clientes por nome, telefone ou e-mail"
                placeholder="Buscar por nome, telefone ou e-mail..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-9"
              />
            </div>
            <Button type="submit" variant="secondary" size="md">
              Buscar
            </Button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedTabs
              items={STATUS_TABS}
              value={statusFilter}
              onChange={setStatusFilter}
            />
            {permissions.canCreateCustomers && (
              <Button
                size="md"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => setCreateOpen(true)}
              >
                Cadastrar cliente
              </Button>
            )}
          </div>
        </div>
      </Card>

      {error && (
        <Alert tone="danger" title="Não foi possível carregar os clientes">
          <p>{error}</p>
          <div className="mt-3">
            <Button size="sm" variant="secondary" onClick={() => void refresh()}>
              Tentar novamente
            </Button>
          </div>
        </Alert>
      )}

      {loading && (
        <div className="flex justify-center py-12">
          <Spinner label={`Carregando clientes de ${businessName}...`} />
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <EmptyState
          title="Nenhum registro exibido"
          description={emptyMessage}
          action={
            permissions.canCreateCustomers && !appliedSearch && statusFilter !== 'archived' ? (
              <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
                Cadastrar primeiro cliente
              </Button>
            ) : undefined
          }
        />
      )}

      {!loading && !error && items.length > 0 && (
        <>
          {/* Lista em cartões no celular */}
          <div className="flex flex-col gap-3 md:hidden">
            {items.map((customer) => (
              <Card key={customer.id} padded={false} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      to={getCustomerDetailPath(customer.id)}
                      className="inline-flex min-h-[44px] max-w-full items-center truncate text-base font-semibold text-[#F4F4F5] hover:underline"
                    >
                      {customer.fullName}
                    </Link>
                    <p className="mt-1 text-xs text-[#9BA2B0]">
                      Cadastro em {formatDateBr(customer.createdAt)}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-[#B5BAC4]">
                    {customer.isActive ? 'Ativo' : 'Arquivado'}
                  </span>
                </div>

                <dl className="mt-3 space-y-1 text-xs text-[#B5BAC4]">
                  <div>
                    <dt className="inline text-[#9BA2B0]">Telefone: </dt>
                    <dd className="inline">{customer.phone ?? '—'}</dd>
                  </div>
                  <div className="truncate">
                    <dt className="inline text-[#9BA2B0]">E-mail: </dt>
                    <dd className="inline">{customer.email ?? '—'}</dd>
                  </div>
                </dl>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#262A33] pt-3">
                  <Link
                    to={getCustomerDetailPath(customer.id)}
                    className="inline-flex min-h-[44px] h-11 sm:h-9 sm:min-h-0 items-center gap-1.5 rounded-md border border-[#262A33] bg-[#14161B] px-3 text-xs font-medium text-[#F4F4F5] hover:border-[#363C49]"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Detalhes
                  </Link>

                  {permissions.canEditCustomers && (
                    <Button
                      size="sm"
                      variant="secondary"
                      leftIcon={<Pencil className="h-3.5 w-3.5" />}
                      onClick={() => setEditingCustomer(customer)}
                    >
                      Editar
                    </Button>
                  )}

                  {permissions.canArchiveCustomers && (
                    <Button
                      size="sm"
                      variant={customer.isActive ? 'danger' : 'secondary'}
                      leftIcon={
                        customer.isActive ? (
                          <Archive className="h-3.5 w-3.5" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )
                      }
                      onClick={() => {
                        setStatusError(null);
                        setStatusTarget(customer);
                      }}
                    >
                      {customer.isActive ? 'Arquivar' : 'Reativar'}
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>

          {/* Tabela no desktop */}
          <Card padded={false} className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#262A33] bg-[#14161B] text-xs font-medium text-[#9BA2B0]">
                  <tr>
                    <th scope="col" className="px-5 py-3.5">Nome</th>
                    <th scope="col" className="px-5 py-3.5">Telefone</th>
                    <th scope="col" className="px-5 py-3.5">E-mail</th>
                    <th scope="col" className="px-5 py-3.5">Status</th>
                    <th scope="col" className="px-5 py-3.5">Cadastro</th>
                    <th scope="col" className="px-5 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262A33]">
                  {items.map((customer) => (
                    <tr key={customer.id} className="hover:bg-[#191C22]/70 transition-colors">
                      <td className="px-5 py-3.5 font-medium text-[#F4F4F5]">
                        <Link
                          to={getCustomerDetailPath(customer.id)}
                          className="inline-flex min-h-[44px] items-center hover:underline"
                        >
                          {customer.fullName}
                        </Link>
                      </td>
                      <td className="px-5 py-3.5 text-[#B5BAC4] tabular-nums whitespace-nowrap">
                        {customer.phone ?? '—'}
                      </td>
                      <td className="px-5 py-3.5 text-[#B5BAC4] max-w-[220px] truncate">
                        {customer.email ?? '—'}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#B5BAC4] whitespace-nowrap">
                        {customer.isActive ? 'Ativo' : 'Arquivado'}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#9BA2B0] tabular-nums whitespace-nowrap">
                        {formatDateBr(customer.createdAt)}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            to={getCustomerDetailPath(customer.id)}
                            aria-label={`Ver detalhes de ${customer.fullName}`}
                            className="inline-flex min-h-[44px] h-11 md:h-9 md:min-h-0 items-center gap-1 rounded px-2.5 text-xs text-[#B5BAC4] hover:bg-[#191C22] hover:text-[#F4F4F5]"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            Detalhes
                          </Link>
                          {permissions.canEditCustomers && (
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Editar ${customer.fullName}`}
                              leftIcon={<Pencil className="h-3.5 w-3.5" />}
                              onClick={() => setEditingCustomer(customer)}
                            >
                              Editar
                            </Button>
                          )}
                          {permissions.canArchiveCustomers && (
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={
                                customer.isActive
                                  ? `Arquivar ${customer.fullName}`
                                  : `Reativar ${customer.fullName}`
                              }
                              onClick={() => {
                                setStatusError(null);
                                setStatusTarget(customer);
                              }}
                            >
                              {customer.isActive ? 'Arquivar' : 'Reativar'}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Paginação server-side */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#9BA2B0]">
            <p className="tabular-nums">
              {totalCount} cliente{totalCount === 1 ? '' : 's'} encontrado
              {totalCount === 1 ? '' : 's'} · Página {page} de {totalPages}
            </p>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Anterior
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= totalPages}
                rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Próxima
              </Button>
            </div>
          </div>
        </>
      )}

      <CustomerFormModal
        open={createOpen}
        mode="create"
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreateSubmit}
      />

      <CustomerFormModal
        open={Boolean(editingCustomer)}
        mode="edit"
        initialCustomer={editingCustomer}
        onClose={() => setEditingCustomer(null)}
        onSubmit={handleEditSubmit}
      />

      <Modal
        open={Boolean(statusTarget)}
        onClose={() => {
          if (!updatingStatus) {
            setStatusTarget(null);
            setStatusError(null);
          }
        }}
        title={statusTarget?.isActive ? 'Arquivar cliente' : 'Reativar cliente'}
        description={
          statusTarget?.isActive
            ? 'O cadastro ficará arquivado sem apagar futuras referências históricas. Você poderá reativá-lo quando precisar.'
            : 'O cliente voltará a aparecer na listagem de ativos.'
        }
        footer={
          <>
            <Button
              variant="secondary"
              disabled={updatingStatus}
              onClick={() => {
                setStatusTarget(null);
                setStatusError(null);
              }}
            >
              Cancelar
            </Button>
            <Button
              variant={statusTarget?.isActive ? 'danger' : 'primary'}
              loading={updatingStatus}
              onClick={() => void handleConfirmStatusToggle()}
            >
              {statusTarget?.isActive ? 'Confirmar arquivamento' : 'Confirmar reativação'}
            </Button>
          </>
        }
      >
        {statusError && (
          <Alert tone="danger" className="mb-4">
            {statusError}
          </Alert>
        )}
        <p className="text-sm text-[#B5BAC4]">
          Cliente:{' '}
          <span className="font-medium text-[#F4F4F5]">{statusTarget?.fullName}</span>
        </p>
      </Modal>
    </div>
  );
}

export function CustomersPage() {
  const navigate = useNavigate();
  const { supabaseStatus } = useAuth();
  const { activeBusiness, loading, switchVersion } = useActiveBusiness();

  return (
    <AppShell
      breadcrumb={activeBusiness ? activeBusiness.name : 'Núcleo operacional'}
      title="Clientes"
    >
      <PageMeta
        title="Clientes — BREVIO"
        description="Cadastro, pesquisa, filtros e arquivamento de clientes do estabelecimento ativo."
        noindex={true}
        canonicalPath={APP_ROUTES.customers}
      />

      <div className="mx-auto max-w-6xl">
        {!supabaseStatus.configured ? (
          <Alert tone="warning" title="Banco de dados Supabase não conectado">
            O módulo de clientes utiliza a tabela{' '}
            <span className="font-mono text-xs text-[#F4F4F5]">public.customers</span> e a RPC{' '}
            <span className="font-mono text-xs text-[#F4F4F5]">search_business_customers</span>.
            Nenhum cliente fictício é exibido enquanto o Supabase não estiver configurado.
          </Alert>
        ) : loading && !activeBusiness ? (
          <div className="flex justify-center py-12">
            <Spinner label="Carregando contexto do estabelecimento..." />
          </div>
        ) : !activeBusiness ? (
          <EmptyState
            title="Nenhum estabelecimento selecionado"
            description="Cadastre ou selecione um estabelecimento para gerenciar sua base de clientes."
            action={
              <Button onClick={() => navigate(APP_ROUTES.onboardingSegment)}>
                Cadastrar estabelecimento
              </Button>
            }
          />
        ) : (
          // key força desmontagem ao trocar estabelecimento, impedindo dados residuais na tela
          <CustomersWorkspace
            key={`${activeBusiness.id}:${switchVersion}`}
            businessId={activeBusiness.id}
            businessName={activeBusiness.name}
            role={activeBusiness.role}
          />
        )}
      </div>
    </AppShell>
  );
}
