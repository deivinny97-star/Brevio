import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Archive, ChevronLeft, ChevronRight, Pencil, Plus, RotateCcw, Search } from 'lucide-react';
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
  Select,
  Spinner,
  type SelectOption,
  type TabItem,
} from '@/src/components/ui';
import { useAuth } from '@/src/hooks/useAuth';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import { useCategoryOptions, useServicesList } from '@/src/hooks/useCatalog';
import { formatCentsToBrl } from '@/src/lib/catalogValidation';
import {
  createService,
  setServiceActiveStatus,
  updateService,
} from '@/src/services/catalog/servicesService';
import {
  BUSINESS_ROLE_LABELS,
  type BusinessRole,
  type CatalogStatusFilter,
  type ServiceFormInput,
  type ServiceRecord,
} from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';
import { ServiceFormModal } from './ServiceFormModal';

const STATUS_TABS: TabItem<CatalogStatusFilter>[] = [
  { value: 'active', label: 'Ativos' },
  { value: 'inactive', label: 'Inativos' },
  { value: 'all', label: 'Todos' },
];

function ServicesWorkspace({
  businessId,
  businessName,
  role,
}: {
  businessId: string;
  businessName: string;
  role: BusinessRole;
}) {
  const { permissions } = useActiveBusiness();
  const { options: categories } = useCategoryOptions({ businessId, scope: 'service', enabled: true });
  const {
    items,
    totalCount,
    page,
    totalPages,
    loading,
    error,
    searchInput,
    appliedSearch,
    categoryId,
    statusFilter,
    setSearchInput,
    submitSearchNow,
    setCategoryId,
    setStatusFilter,
    setPage,
    refresh,
  } = useServicesList({ businessId, enabled: true, pageSize: 20 });

  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; message: string } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceRecord | null>(null);
  const [statusTarget, setStatusTarget] = useState<ServiceRecord | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const categoryFilterOptions: SelectOption[] = [
    { value: '', label: 'Todas as categorias' },
    ...categories.map((cat) => ({ value: cat.id, label: cat.name })),
  ];

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitSearchNow();
  };

  const handleCreate = async (input: ServiceFormInput) => {
    setFeedback(null);
    const result = await createService({ businessId, role, input });
    if (!result.ok || !result.data) {
      return { ok: false, error: result.error ?? 'Não foi possível cadastrar o serviço.' };
    }
    setCreateOpen(false);
    setFeedback({ tone: 'success', message: `Serviço "${result.data.name}" cadastrado.` });
    await refresh();
    return { ok: true };
  };

  const handleEdit = async (input: ServiceFormInput) => {
    if (!editing) return { ok: false, error: 'Serviço inválido.' };
    setFeedback(null);
    const result = await updateService({ businessId, serviceId: editing.id, role, input });
    if (!result.ok || !result.data) {
      return { ok: false, error: result.error ?? 'Não foi possível atualizar o serviço.' };
    }
    setEditing(null);
    setFeedback({ tone: 'success', message: `Serviço "${result.data.name}" atualizado.` });
    await refresh();
    return { ok: true };
  };

  const handleToggleStatus = async () => {
    if (!statusTarget || updatingStatus) return;
    setUpdatingStatus(true);
    setStatusError(null);
    setFeedback(null);

    const nextActive = !statusTarget.isActive;
    const result = await setServiceActiveStatus({
      businessId,
      serviceId: statusTarget.id,
      role,
      isActive: nextActive,
    });
    setUpdatingStatus(false);

    if (!result.ok || !result.data) {
      setStatusError(result.error ?? 'Não foi possível alterar o status do serviço.');
      return;
    }

    setStatusTarget(null);
    setFeedback({
      tone: 'success',
      message: nextActive
        ? `Serviço "${result.data.name}" reativado.`
        : `Serviço "${result.data.name}" desativado.`,
    });
    await refresh();
  };

  const emptyMessage = appliedSearch || categoryId
    ? 'Nenhum serviço encontrado para a pesquisa e filtros atuais.'
    : statusFilter === 'inactive'
      ? 'Nenhum serviço inativo neste estabelecimento.'
      : 'Nenhum serviço cadastrado ainda neste estabelecimento.';

  return (
    <div className="flex flex-col gap-6">
      {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

      {!permissions.canManageCatalog && (
        <Alert tone="neutral">
          Seu papel atual é <strong>{BUSINESS_ROLE_LABELS[role]}</strong>. A consulta de serviços é liberada; cadastro, edição e desativação são restritos a proprietários e gerentes.
        </Alert>
      )}

      <Card padded={false} className="p-4 sm:p-5">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <form onSubmit={handleSearchSubmit} className="flex flex-1 gap-2" role="search">
              <div className="relative flex-1 max-w-md">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9BA2B0]"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  aria-label="Pesquisar serviços"
                  placeholder="Buscar por nome ou descrição..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Button type="submit" variant="secondary">
                Buscar
              </Button>
            </form>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={APP_ROUTES.categories}
                className="inline-flex min-h-[44px] h-11 sm:h-10 sm:min-h-0 items-center rounded-md border border-[#262A33] bg-[#14161B] px-3.5 text-sm font-medium text-[#F4F4F5] hover:border-[#363C49] transition-colors whitespace-nowrap"
              >
                Gerenciar categorias
              </Link>
              {permissions.canManageCatalog && (
                <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
                  Cadastrar serviço
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#262A33] pt-4">
            <div className="w-full sm:w-56">
              <Select
                aria-label="Filtrar por categoria"
                options={categoryFilterOptions}
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              />
            </div>
            <SegmentedTabs items={STATUS_TABS} value={statusFilter} onChange={setStatusFilter} />
          </div>
        </div>
      </Card>

      {error && (
        <Alert tone="danger" title="Não foi possível carregar os serviços">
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
          <Spinner label={`Carregando serviços de ${businessName}...`} />
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <EmptyState
          title="Nenhum serviço exibido"
          description={emptyMessage}
          action={
            permissions.canManageCatalog && !appliedSearch && !categoryId && statusFilter !== 'inactive' ? (
              <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
                Cadastrar primeiro serviço
              </Button>
            ) : undefined
          }
        />
      )}

      {!loading && !error && items.length > 0 && (
        <>
          <div className="flex flex-col gap-3 md:hidden">
            {items.map((svc) => (
              <Card key={svc.id} padded={false} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-[#F4F4F5]">{svc.name}</p>
                    <p className="mt-1 text-xs text-[#9BA2B0]">
                      {svc.categoryName ?? 'Sem categoria'}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-[#B5BAC4]">
                    {svc.isActive ? 'Ativo' : 'Inativo'}
                  </span>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-[#9BA2B0]">Preço</dt>
                    <dd className="mt-0.5 font-mono font-medium text-[#F4F4F5] tabular-nums">
                      {formatCentsToBrl(svc.priceCents)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#9BA2B0]">Duração</dt>
                    <dd className="mt-0.5 text-[#B5BAC4] tabular-nums">
                      {svc.durationMinutes ? `${svc.durationMinutes} min` : '—'}
                    </dd>
                  </div>
                </dl>

                {permissions.canManageCatalog && (
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-[#262A33] pt-3">
                    <Button
                      size="sm"
                      variant="secondary"
                      leftIcon={<Pencil className="h-3.5 w-3.5" />}
                      onClick={() => setEditing(svc)}
                    >
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      variant={svc.isActive ? 'danger' : 'secondary'}
                      leftIcon={
                        svc.isActive ? (
                          <Archive className="h-3.5 w-3.5" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )
                      }
                      onClick={() => {
                        setStatusError(null);
                        setStatusTarget(svc);
                      }}
                    >
                      {svc.isActive ? 'Desativar' : 'Reativar'}
                    </Button>
                  </div>
                )}
              </Card>
            ))}
          </div>

          <Card padded={false} className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#262A33] bg-[#14161B] text-xs font-medium text-[#9BA2B0]">
                  <tr>
                    <th scope="col" className="px-5 py-3.5">Serviço</th>
                    <th scope="col" className="px-5 py-3.5">Categoria</th>
                    <th scope="col" className="px-5 py-3.5">Preço</th>
                    <th scope="col" className="px-5 py-3.5">Duração</th>
                    <th scope="col" className="px-5 py-3.5">Status</th>
                    <th scope="col" className="px-5 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262A33]">
                  {items.map((svc) => (
                    <tr key={svc.id} className="hover:bg-[#191C22]/70 transition-colors">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-[#F4F4F5]">{svc.name}</p>
                        {svc.description && (
                          <p className="mt-0.5 max-w-xs truncate text-xs text-[#9BA2B0]">
                            {svc.description}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#B5BAC4] whitespace-nowrap">
                        {svc.categoryName ?? '—'}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-[#F4F4F5] tabular-nums whitespace-nowrap">
                        {formatCentsToBrl(svc.priceCents)}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#B5BAC4] tabular-nums whitespace-nowrap">
                        {svc.durationMinutes ? `${svc.durationMinutes} min` : '—'}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#B5BAC4] whitespace-nowrap">
                        {svc.isActive ? 'Ativo' : 'Inativo'}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {permissions.canManageCatalog ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Editar ${svc.name}`}
                              leftIcon={<Pencil className="h-3.5 w-3.5" />}
                              onClick={() => setEditing(svc)}
                            >
                              Editar
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={svc.isActive ? `Desativar ${svc.name}` : `Reativar ${svc.name}`}
                              onClick={() => {
                                setStatusError(null);
                                setStatusTarget(svc);
                              }}
                            >
                              {svc.isActive ? 'Desativar' : 'Reativar'}
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-[#9BA2B0]">Somente leitura</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#9BA2B0]">
            <p className="tabular-nums">
              {totalCount} serviço{totalCount === 1 ? '' : 's'} · Página {page} de {totalPages}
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

      <ServiceFormModal
        open={createOpen}
        mode="create"
        categories={categories}
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreate}
      />

      <ServiceFormModal
        open={Boolean(editing)}
        mode="edit"
        initialService={editing}
        categories={categories}
        onClose={() => setEditing(null)}
        onSubmit={handleEdit}
      />

      <Modal
        open={Boolean(statusTarget)}
        onClose={() => {
          if (!updatingStatus) {
            setStatusTarget(null);
            setStatusError(null);
          }
        }}
        title={statusTarget?.isActive ? 'Desativar serviço' : 'Reativar serviço'}
        description={
          statusTarget?.isActive
            ? 'O serviço será desativado sem apagar registros históricos futuros.'
            : 'O serviço voltará a aparecer na lista de ativos.'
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
              onClick={() => void handleToggleStatus()}
            >
              {statusTarget?.isActive ? 'Confirmar desativação' : 'Confirmar reativação'}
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
          Serviço: <span className="font-medium text-[#F4F4F5]">{statusTarget?.name}</span>
        </p>
      </Modal>
    </div>
  );
}

export function ServicesPage() {
  const navigate = useNavigate();
  const { supabaseStatus } = useAuth();
  const { activeBusiness, loading, switchVersion } = useActiveBusiness();

  return (
    <AppShell breadcrumb={activeBusiness ? activeBusiness.name : 'Catálogo'} title="Serviços">
      <PageMeta
        title="Serviços — BREVIO"
        description="Cadastro, edição, pesquisa, filtros e desativação de serviços do estabelecimento ativo."
        noindex={true}
        canonicalPath={APP_ROUTES.services}
      />
      <div className="mx-auto max-w-6xl">
        {!supabaseStatus.configured ? (
          <Alert tone="warning" title="Banco de dados Supabase não conectado">
            O módulo de serviços utiliza a tabela{' '}
            <span className="font-mono text-xs text-[#F4F4F5]">public.services</span>. Nenhum
            serviço fictício é exibido enquanto o Supabase não estiver configurado.
          </Alert>
        ) : loading && !activeBusiness ? (
          <div className="flex justify-center py-12">
            <Spinner label="Carregando contexto do estabelecimento..." />
          </div>
        ) : !activeBusiness ? (
          <EmptyState
            title="Nenhum estabelecimento selecionado"
            description="Cadastre ou selecione um estabelecimento para gerenciar seu catálogo de serviços."
            action={
              <Button onClick={() => navigate(APP_ROUTES.onboardingSegment)}>
                Cadastrar estabelecimento
              </Button>
            }
          />
        ) : (
          <ServicesWorkspace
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
