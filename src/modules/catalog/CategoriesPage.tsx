import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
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
import { useCategoriesList } from '@/src/hooks/useCatalog';
import {
  createCategory,
  setCategoryActiveStatus,
  updateCategory,
} from '@/src/services/catalog/catalogCategoriesService';
import {
  BUSINESS_ROLE_LABELS,
  CATEGORY_SCOPE_LABELS,
  type BusinessRole,
  type CatalogCategoryFormInput,
  type CatalogCategoryRecord,
  type CatalogCategoryScope,
  type CatalogStatusFilter,
} from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';
import { CategoryFormModal } from './CategoryFormModal';

const STATUS_TABS: TabItem<CatalogStatusFilter>[] = [
  { value: 'active', label: 'Ativas' },
  { value: 'inactive', label: 'Inativas' },
  { value: 'all', label: 'Todas' },
];

const SCOPE_FILTER_OPTIONS: SelectOption[] = [
  { value: 'all', label: 'Todos os escopos' },
  { value: 'both', label: 'Serviços e produtos' },
  { value: 'service', label: 'Apenas serviços' },
  { value: 'product', label: 'Apenas produtos' },
];

function CategoriesWorkspace({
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
    scopeFilter,
    statusFilter,
    setSearchInput,
    submitSearchNow,
    setScopeFilter,
    setStatusFilter,
    setPage,
    refresh,
  } = useCategoriesList({ businessId, enabled: true, pageSize: 20 });

  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; message: string } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<CatalogCategoryRecord | null>(null);
  const [statusTarget, setStatusTarget] = useState<CatalogCategoryRecord | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitSearchNow();
  };

  const handleCreate = async (input: CatalogCategoryFormInput) => {
    setFeedback(null);
    const result = await createCategory({ businessId, role, input });
    if (!result.ok || !result.data) {
      return { ok: false, error: result.error ?? 'Não foi possível criar a categoria.' };
    }
    setCreateOpen(false);
    setFeedback({ tone: 'success', message: `Categoria "${result.data.name}" criada.` });
    await refresh();
    return { ok: true };
  };

  const handleEdit = async (input: CatalogCategoryFormInput) => {
    if (!editing) return { ok: false, error: 'Categoria inválida.' };
    setFeedback(null);
    const result = await updateCategory({ businessId, categoryId: editing.id, role, input });
    if (!result.ok || !result.data) {
      return { ok: false, error: result.error ?? 'Não foi possível atualizar a categoria.' };
    }
    setEditing(null);
    setFeedback({ tone: 'success', message: `Categoria "${result.data.name}" atualizada.` });
    await refresh();
    return { ok: true };
  };

  const handleToggleStatus = async () => {
    if (!statusTarget || updatingStatus) return;
    setUpdatingStatus(true);
    setStatusError(null);
    setFeedback(null);

    const nextActive = !statusTarget.isActive;
    const result = await setCategoryActiveStatus({
      businessId,
      categoryId: statusTarget.id,
      role,
      isActive: nextActive,
    });
    setUpdatingStatus(false);

    if (!result.ok || !result.data) {
      setStatusError(result.error ?? 'Não foi possível alterar o status da categoria.');
      return;
    }

    setStatusTarget(null);
    setFeedback({
      tone: 'success',
      message: nextActive
        ? `Categoria "${result.data.name}" reativada.`
        : `Categoria "${result.data.name}" desativada.`,
    });
    await refresh();
  };

  const emptyMessage = appliedSearch
    ? 'Nenhuma categoria encontrada para a pesquisa e filtros atuais.'
    : statusFilter === 'inactive'
      ? 'Nenhuma categoria inativa neste estabelecimento.'
      : 'Nenhuma categoria cadastrada ainda neste estabelecimento.';

  return (
    <div className="flex flex-col gap-6">
      {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

      {!permissions.canManageCatalog && (
        <Alert tone="neutral">
          Seu papel atual é <strong>{BUSINESS_ROLE_LABELS[role]}</strong>. A consulta de categorias é liberada; criação, edição e desativação são restritas a proprietários e gerentes.
        </Alert>
      )}

      <Card padded={false} className="p-4 sm:p-5">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <form onSubmit={handleSearchSubmit} className="flex flex-1 gap-2" role="search">
              <div className="relative flex-1 max-w-md">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E95A2]"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  aria-label="Pesquisar categorias"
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

            {permissions.canManageCatalog && (
              <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
                Nova categoria
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#292E38] pt-4">
            <div className="w-full sm:w-56">
              <Select
                aria-label="Filtrar por escopo"
                options={SCOPE_FILTER_OPTIONS}
                value={scopeFilter}
                onChange={(e) => setScopeFilter(e.target.value as 'all' | CatalogCategoryScope)}
              />
            </div>
            <SegmentedTabs items={STATUS_TABS} value={statusFilter} onChange={setStatusFilter} />
          </div>
        </div>
      </Card>

      {error && (
        <Alert tone="danger" title="Não foi possível carregar as categorias">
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
          <Spinner label={`Carregando categorias de ${businessName}...`} />
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <EmptyState
          title="Nenhuma categoria exibida"
          description={emptyMessage}
          action={
            permissions.canManageCatalog && !appliedSearch && statusFilter !== 'inactive' ? (
              <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
                Criar primeira categoria
              </Button>
            ) : undefined
          }
        />
      )}

      {!loading && !error && items.length > 0 && (
        <>
          <div className="flex flex-col gap-3 md:hidden">
            {items.map((cat) => (
              <Card key={cat.id} padded={false} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-[#F4F4F5]">{cat.name}</p>
                    <p className="mt-1 text-xs text-[#8E95A2]">{CATEGORY_SCOPE_LABELS[cat.scope]}</p>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-[#B5BAC4]">
                    {cat.isActive ? 'Ativa' : 'Inativa'}
                  </span>
                </div>
                {cat.description && (
                  <p className="mt-2 text-xs text-[#B5BAC4]">{cat.description}</p>
                )}
                {permissions.canManageCatalog && (
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-[#292E38] pt-3">
                    <Button
                      size="sm"
                      variant="secondary"
                      leftIcon={<Pencil className="h-3.5 w-3.5" />}
                      onClick={() => setEditing(cat)}
                    >
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      variant={cat.isActive ? 'danger' : 'secondary'}
                      leftIcon={
                        cat.isActive ? (
                          <Archive className="h-3.5 w-3.5" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )
                      }
                      onClick={() => {
                        setStatusError(null);
                        setStatusTarget(cat);
                      }}
                    >
                      {cat.isActive ? 'Desativar' : 'Reativar'}
                    </Button>
                  </div>
                )}
              </Card>
            ))}
          </div>

          <Card padded={false} className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#292E38] bg-[#14171C] text-xs font-medium text-[#8E95A2]">
                  <tr>
                    <th scope="col" className="px-5 py-3.5">Nome</th>
                    <th scope="col" className="px-5 py-3.5">Aplicável a</th>
                    <th scope="col" className="px-5 py-3.5">Descrição</th>
                    <th scope="col" className="px-5 py-3.5">Status</th>
                    <th scope="col" className="px-5 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#292E38]">
                  {items.map((cat) => (
                    <tr key={cat.id} className="hover:bg-[#1D2027]/70 transition-colors">
                      <td className="px-5 py-3.5 font-medium text-[#F4F4F5]">{cat.name}</td>
                      <td className="px-5 py-3.5 text-xs text-[#B5BAC4] whitespace-nowrap">
                        {CATEGORY_SCOPE_LABELS[cat.scope]}
                      </td>
                      <td className="px-5 py-3.5 text-[#8E95A2] max-w-xs truncate">
                        {cat.description ?? '—'}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#B5BAC4] whitespace-nowrap">
                        {cat.isActive ? 'Ativa' : 'Inativa'}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {permissions.canManageCatalog ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Editar ${cat.name}`}
                              leftIcon={<Pencil className="h-3.5 w-3.5" />}
                              onClick={() => setEditing(cat)}
                            >
                              Editar
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={cat.isActive ? `Desativar ${cat.name}` : `Reativar ${cat.name}`}
                              onClick={() => {
                                setStatusError(null);
                                setStatusTarget(cat);
                              }}
                            >
                              {cat.isActive ? 'Desativar' : 'Reativar'}
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-[#8E95A2]">Somente leitura</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#8E95A2]">
            <p className="tabular-nums">
              {totalCount} categoria{totalCount === 1 ? '' : 's'} · Página {page} de {totalPages}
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

      <CategoryFormModal
        open={createOpen}
        mode="create"
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreate}
      />

      <CategoryFormModal
        open={Boolean(editing)}
        mode="edit"
        initialCategory={editing}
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
        title={statusTarget?.isActive ? 'Desativar categoria' : 'Reativar categoria'}
        description={
          statusTarget?.isActive
            ? 'Itens já vinculados permanecem preservados. A categoria deixará de aparecer nas listas ativas.'
            : 'A categoria voltará a ficar disponível para serviços e produtos.'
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
          Categoria: <span className="font-medium text-[#F4F4F5]">{statusTarget?.name}</span>
        </p>
      </Modal>
    </div>
  );
}

export function CategoriesPage() {
  const navigate = useNavigate();
  const { supabaseStatus } = useAuth();
  const { activeBusiness, loading, switchVersion } = useActiveBusiness();

  return (
    <AppShell
      breadcrumb={activeBusiness ? activeBusiness.name : 'Catálogo'}
      title="Categorias"
    >
      <PageMeta
        title="Categorias — BREVIO"
        description="Organização de categorias privadas de serviços e produtos do estabelecimento ativo."
        noindex={true}
        canonicalPath={APP_ROUTES.categories}
      />
      <div className="mx-auto max-w-6xl">
        {!supabaseStatus.configured ? (
          <Alert tone="warning" title="Banco de dados Supabase não conectado">
            O módulo de categorias utiliza a tabela{' '}
            <span className="font-mono text-xs text-[#F4F4F5]">public.catalog_categories</span>.
            Nenhuma categoria fictícia é exibida enquanto o Supabase não estiver configurado.
          </Alert>
        ) : loading && !activeBusiness ? (
          <div className="flex justify-center py-12">
            <Spinner label="Carregando contexto do estabelecimento..." />
          </div>
        ) : !activeBusiness ? (
          <EmptyState
            title="Nenhum estabelecimento selecionado"
            description="Cadastre ou selecione um estabelecimento para gerenciar suas categorias."
            action={
              <Button onClick={() => navigate(APP_ROUTES.onboardingSegment)}>
                Cadastrar estabelecimento
              </Button>
            }
          />
        ) : (
          <CategoriesWorkspace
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
