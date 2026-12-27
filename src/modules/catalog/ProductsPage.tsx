import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Archive,
  Boxes,
  ChevronLeft,
  ChevronRight,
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
  Select,
  Spinner,
  type SelectOption,
  type TabItem,
} from '@/src/components/ui';
import { useAuth } from '@/src/hooks/useAuth';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import { useCategoryOptions, useProductsList } from '@/src/hooks/useCatalog';
import { formatCentsToBrl, formatQuantityBr } from '@/src/lib/catalogValidation';
import {
  createProduct,
  setProductActiveStatus,
  updateProduct,
} from '@/src/services/catalog/productsService';
import {
  BUSINESS_ROLE_LABELS,
  type BusinessRole,
  type CatalogStatusFilter,
  type ProductFormInput,
  type ProductRecord,
  type StockFilter,
} from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';
import { ProductFormModal } from './ProductFormModal';

const STATUS_TABS: TabItem<CatalogStatusFilter>[] = [
  { value: 'active', label: 'Ativos' },
  { value: 'inactive', label: 'Inativos' },
  { value: 'all', label: 'Todos' },
];

const STOCK_FILTER_OPTIONS: SelectOption[] = [
  { value: 'all', label: 'Todos os saldos' },
  { value: 'tracked', label: 'Com controle de estoque' },
  { value: 'low', label: 'Estoque baixo ou zerado' },
  { value: 'out', label: 'Sem saldo (0)' },
];

function ProductsWorkspace({
  businessId,
  businessName,
  role,
}: {
  businessId: string;
  businessName: string;
  role: BusinessRole;
}) {
  const { permissions } = useActiveBusiness();
  const { options: categories } = useCategoryOptions({ businessId, scope: 'product', enabled: true });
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
    stockFilter,
    setSearchInput,
    submitSearchNow,
    setCategoryId,
    setStatusFilter,
    setStockFilter,
    setPage,
    refresh,
  } = useProductsList({ businessId, enabled: true, pageSize: 20 });

  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; message: string } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRecord | null>(null);
  const [statusTarget, setStatusTarget] = useState<ProductRecord | null>(null);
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

  const handleCreate = async (input: ProductFormInput, idempotencyKey?: string) => {
    setFeedback(null);
    const result = await createProduct({ businessId, role, input, idempotencyKey });
    if (!result.ok || !result.data) {
      return { ok: false, error: result.error ?? 'Não foi possível cadastrar o produto.' };
    }
    setCreateOpen(false);
    setFeedback({ tone: 'success', message: `Produto "${result.data.name}" cadastrado.` });
    await refresh();
    return { ok: true };
  };

  const handleEdit = async (input: ProductFormInput) => {
    if (!editing) return { ok: false, error: 'Produto inválido.' };
    setFeedback(null);
    const result = await updateProduct({ businessId, productId: editing.id, role, input });
    if (!result.ok || !result.data) {
      return { ok: false, error: result.error ?? 'Não foi possível atualizar o produto.' };
    }
    setEditing(null);
    setFeedback({ tone: 'success', message: `Produto "${result.data.name}" atualizado.` });
    await refresh();
    return { ok: true };
  };

  const handleToggleStatus = async () => {
    if (!statusTarget || updatingStatus) return;
    setUpdatingStatus(true);
    setStatusError(null);
    setFeedback(null);

    const nextActive = !statusTarget.isActive;
    const result = await setProductActiveStatus({
      businessId,
      productId: statusTarget.id,
      role,
      isActive: nextActive,
    });
    setUpdatingStatus(false);

    if (!result.ok || !result.data) {
      setStatusError(result.error ?? 'Não foi possível alterar o status do produto.');
      return;
    }

    setStatusTarget(null);
    setFeedback({
      tone: 'success',
      message: nextActive
        ? `Produto "${result.data.name}" reativado.`
        : `Produto "${result.data.name}" desativado.`,
    });
    await refresh();
  };

  const emptyMessage = appliedSearch || categoryId || stockFilter !== 'all'
    ? 'Nenhum produto encontrado para a pesquisa e filtros atuais.'
    : statusFilter === 'inactive'
      ? 'Nenhum produto inativo neste estabelecimento.'
      : 'Nenhum produto cadastrado ainda neste estabelecimento.';

  return (
    <div className="flex flex-col gap-6">
      {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

      {!permissions.canManageCatalog && (
        <Alert tone="neutral">
          Seu papel atual é <strong>{BUSINESS_ROLE_LABELS[role]}</strong>. A consulta de produtos é liberada; cadastro, edição e desativação são restritos a proprietários e gerentes.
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
                  aria-label="Pesquisar produtos"
                  placeholder="Buscar por nome, SKU ou código de barras..."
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
                to={APP_ROUTES.inventory}
                className="inline-flex min-h-[44px] h-11 sm:h-10 sm:min-h-0 items-center gap-1.5 rounded-md border border-[#262A33] bg-[#14161B] px-3.5 text-sm font-medium text-[#F4F4F5] hover:border-[#363C49] transition-colors whitespace-nowrap"
              >
                <Boxes className="h-4 w-4" aria-hidden="true" />
                Estoque
              </Link>
              {permissions.canManageCatalog && (
                <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
                  Cadastrar produto
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#262A33] pt-4">
            <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
              <div className="w-full sm:w-48">
                <Select
                  aria-label="Filtrar por categoria"
                  options={categoryFilterOptions}
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                />
              </div>
              <div className="w-full sm:w-52">
                <Select
                  aria-label="Filtrar por estoque"
                  options={STOCK_FILTER_OPTIONS}
                  value={stockFilter}
                  onChange={(e) => setStockFilter(e.target.value as StockFilter)}
                />
              </div>
            </div>
            <SegmentedTabs items={STATUS_TABS} value={statusFilter} onChange={setStatusFilter} />
          </div>
        </div>
      </Card>

      {error && (
        <Alert tone="danger" title="Não foi possível carregar os produtos">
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
          <Spinner label={`Carregando produtos de ${businessName}...`} />
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <EmptyState
          title="Nenhum produto exibido"
          description={emptyMessage}
          action={
            permissions.canManageCatalog && !appliedSearch && !categoryId && statusFilter !== 'inactive' ? (
              <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
                Cadastrar primeiro produto
              </Button>
            ) : undefined
          }
        />
      )}

      {!loading && !error && items.length > 0 && (
        <>
          <div className="flex flex-col gap-3 md:hidden">
            {items.map((prod) => {
              const isLow = prod.trackInventory && prod.stockQuantity <= prod.minStockQuantity;
              return (
                <Card key={prod.id} padded={false} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold text-[#F4F4F5]">{prod.name}</p>
                      <p className="mt-1 text-xs text-[#9BA2B0]">
                        {prod.categoryName ?? 'Sem categoria'}
                        {prod.sku ? ` · SKU ${prod.sku}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-medium text-[#B5BAC4]">
                      {prod.isActive ? 'Ativo' : 'Inativo'}
                    </span>
                  </div>

                  <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <dt className="text-[#9BA2B0]">Venda</dt>
                      <dd className="mt-0.5 font-mono font-medium text-[#F4F4F5] tabular-nums">
                        {formatCentsToBrl(prod.priceCents)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#9BA2B0]">Custo</dt>
                      <dd className="mt-0.5 font-mono text-[#B5BAC4] tabular-nums">
                        {formatCentsToBrl(prod.costCents)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#9BA2B0]">Estoque</dt>
                      <dd
                        className={
                          isLow
                            ? 'mt-0.5 font-mono font-semibold text-[#F87171] tabular-nums'
                            : 'mt-0.5 font-mono text-[#F4F4F5] tabular-nums'
                        }
                      >
                        {prod.trackInventory ? formatQuantityBr(prod.stockQuantity) : 'N/A'}
                      </dd>
                    </div>
                  </dl>

                  {permissions.canManageCatalog && (
                    <div className="mt-4 flex flex-wrap gap-2 border-t border-[#262A33] pt-3">
                      <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<Pencil className="h-3.5 w-3.5" />}
                        onClick={() => setEditing(prod)}
                      >
                        Editar
                      </Button>
                      <Button
                        size="sm"
                        variant={prod.isActive ? 'danger' : 'secondary'}
                        leftIcon={
                          prod.isActive ? (
                            <Archive className="h-3.5 w-3.5" />
                          ) : (
                            <RotateCcw className="h-3.5 w-3.5" />
                          )
                        }
                        onClick={() => {
                          setStatusError(null);
                          setStatusTarget(prod);
                        }}
                      >
                        {prod.isActive ? 'Desativar' : 'Reativar'}
                      </Button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>

          <Card padded={false} className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#262A33] bg-[#14161B] text-xs font-medium text-[#9BA2B0]">
                  <tr>
                    <th scope="col" className="px-5 py-3.5">Produto</th>
                    <th scope="col" className="px-5 py-3.5">Categoria</th>
                    <th scope="col" className="px-5 py-3.5">Venda</th>
                    <th scope="col" className="px-5 py-3.5">Custo</th>
                    <th scope="col" className="px-5 py-3.5">Estoque</th>
                    <th scope="col" className="px-5 py-3.5">Status</th>
                    <th scope="col" className="px-5 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262A33]">
                  {items.map((prod) => {
                    const isLow = prod.trackInventory && prod.stockQuantity <= prod.minStockQuantity;
                    return (
                      <tr key={prod.id} className="hover:bg-[#191C22]/70 transition-colors">
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-[#F4F4F5]">{prod.name}</p>
                          {(prod.sku || prod.barcode) && (
                            <p className="mt-0.5 font-mono text-[11px] text-[#9BA2B0]">
                              {prod.sku ? `SKU: ${prod.sku}` : ''}
                              {prod.sku && prod.barcode ? ' · ' : ''}
                              {prod.barcode ? `Cód: ${prod.barcode}` : ''}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[#B5BAC4] whitespace-nowrap">
                          {prod.categoryName ?? '—'}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-[#F4F4F5] tabular-nums whitespace-nowrap">
                          {formatCentsToBrl(prod.priceCents)}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-[#B5BAC4] tabular-nums whitespace-nowrap">
                          {formatCentsToBrl(prod.costCents)}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs tabular-nums whitespace-nowrap">
                          {prod.trackInventory ? (
                            <span className={isLow ? 'font-semibold text-[#F87171]' : 'text-[#F4F4F5]'}>
                              {formatQuantityBr(prod.stockQuantity)}
                              {isLow ? ` (mín. ${formatQuantityBr(prod.minStockQuantity)})` : ''}
                            </span>
                          ) : (
                            <span className="text-[#9BA2B0]">Sem controle</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[#B5BAC4] whitespace-nowrap">
                          {prod.isActive ? 'Ativo' : 'Inativo'}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          {permissions.canManageCatalog ? (
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label={`Editar ${prod.name}`}
                                leftIcon={<Pencil className="h-3.5 w-3.5" />}
                                onClick={() => setEditing(prod)}
                              >
                                Editar
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label={prod.isActive ? `Desativar ${prod.name}` : `Reativar ${prod.name}`}
                                onClick={() => {
                                  setStatusError(null);
                                  setStatusTarget(prod);
                                }}
                              >
                                {prod.isActive ? 'Desativar' : 'Reativar'}
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-[#9BA2B0]">Somente leitura</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#9BA2B0]">
            <p className="tabular-nums">
              {totalCount} produto{totalCount === 1 ? '' : 's'} · Página {page} de {totalPages}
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

      <ProductFormModal
        open={createOpen}
        mode="create"
        categories={categories}
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreate}
      />

      <ProductFormModal
        open={Boolean(editing)}
        mode="edit"
        initialProduct={editing}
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
        title={statusTarget?.isActive ? 'Desativar produto' : 'Reativar produto'}
        description={
          statusTarget?.isActive
            ? 'O histórico de movimentações de estoque será preservado integralmente.'
            : 'O produto voltará a aparecer na lista de ativos.'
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
          Produto: <span className="font-medium text-[#F4F4F5]">{statusTarget?.name}</span>
        </p>
      </Modal>
    </div>
  );
}

export function ProductsPage() {
  const navigate = useNavigate();
  const { supabaseStatus } = useAuth();
  const { activeBusiness, loading, switchVersion } = useActiveBusiness();

  return (
    <AppShell breadcrumb={activeBusiness ? activeBusiness.name : 'Catálogo'} title="Produtos">
      <PageMeta
        title="Produtos — BREVIO"
        description="Cadastro, edição, pesquisa, categorias e controle de estoque de produtos do estabelecimento ativo."
        noindex={true}
        canonicalPath={APP_ROUTES.products}
      />
      <div className="mx-auto max-w-6xl">
        {!supabaseStatus.configured ? (
          <Alert tone="warning" title="Banco de dados Supabase não conectado">
            O módulo de produtos utiliza a tabela{' '}
            <span className="font-mono text-xs text-[#F4F4F5]">public.products</span>. Nenhum
            produto fictício é exibido enquanto o Supabase não estiver configurado.
          </Alert>
        ) : loading && !activeBusiness ? (
          <div className="flex justify-center py-12">
            <Spinner label="Carregando contexto do estabelecimento..." />
          </div>
        ) : !activeBusiness ? (
          <EmptyState
            title="Nenhum estabelecimento selecionado"
            description="Cadastre ou selecione um estabelecimento para gerenciar seus produtos."
            action={
              <Button onClick={() => navigate(APP_ROUTES.onboardingSegment)}>
                Cadastrar estabelecimento
              </Button>
            }
          />
        ) : (
          <ProductsWorkspace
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
