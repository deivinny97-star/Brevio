import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  History,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { AppShell } from '@/src/components/layout/AppShell';
import { PageMeta } from '@/src/components/seo/PageMeta';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Input,
  SegmentedTabs,
  Select,
  Spinner,
  type SelectOption,
  type TabItem,
} from '@/src/components/ui';
import { useAuth } from '@/src/hooks/useAuth';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import { useInventoryMovements, useProductsList } from '@/src/hooks/useCatalog';
import { formatQuantityBr } from '@/src/lib/catalogValidation';
import { recordInventoryMovement } from '@/src/services/inventory/inventoryService';
import {
  BUSINESS_ROLE_LABELS,
  STOCK_MOVEMENT_TYPE_LABELS,
  type BusinessRole,
  type ProductRecord,
  type RecordInventoryMovementInput,
  type StockFilter,
  type StockMovementType,
} from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';
import { InventoryMovementModal } from './InventoryMovementModal';

type InventoryTab = 'balances' | 'movements';

const VIEW_TABS: TabItem<InventoryTab>[] = [
  { value: 'balances', label: 'Saldos' },
  { value: 'movements', label: 'Movimentações' },
];

const STOCK_FILTER_OPTIONS: SelectOption[] = [
  { value: 'tracked', label: 'Com controle de estoque' },
  { value: 'low', label: 'Estoque baixo ou zerado' },
  { value: 'out', label: 'Sem saldo (0)' },
];

const MOVEMENT_TYPE_OPTIONS: SelectOption[] = [
  { value: 'all', label: 'Todos os tipos' },
  { value: 'in', label: 'Entrada' },
  { value: 'out', label: 'Saída' },
  { value: 'adjustment', label: 'Ajuste' },
];

function formatDateTimeBr(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(isoDate));
  } catch {
    return '—';
  }
}

function InventoryWorkspace({
  businessId,
  businessName,
  role,
}: {
  businessId: string;
  businessName: string;
  role: BusinessRole;
}) {
  const { permissions } = useActiveBusiness();
  const [activeTab, setActiveTab] = useState<InventoryTab>('balances');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; message: string } | null>(null);
  const [modalProduct, setModalProduct] = useState<ProductRecord | null>(null);
  const [modalType, setModalType] = useState<StockMovementType>('in');

  const balances = useProductsList({
    businessId,
    enabled: true,
    defaultStockFilter: 'tracked',
    pageSize: 20,
  });

  const movements = useInventoryMovements({
    businessId,
    enabled: activeTab === 'movements',
    pageSize: 20,
  });

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    balances.submitSearchNow();
  };

  const openMovement = (product: ProductRecord, type: StockMovementType) => {
    setFeedback(null);
    setModalProduct(product);
    setModalType(type);
  };

  const openProductHistory = (productId: string) => {
    movements.setProductId(productId);
    setActiveTab('movements');
  };

  const handleMovementSubmit = async (input: RecordInventoryMovementInput) => {
    setFeedback(null);
    const result = await recordInventoryMovement({ businessId, role, input });
    if (!result.ok || !result.data) {
      return { ok: false, error: result.error ?? 'Não foi possível registrar a movimentação.' };
    }

    setModalProduct(null);
    setFeedback({
      tone: 'success',
      message: result.data.wasDuplicate
        ? `Movimentação já havia sido registrada anteriormente para "${result.data.productName}". Saldo atual: ${formatQuantityBr(result.data.newBalance)}.`
        : `${STOCK_MOVEMENT_TYPE_LABELS[result.data.movementType]} registrada para "${result.data.productName}". Novo saldo: ${formatQuantityBr(result.data.newBalance)}.`,
    });

    await Promise.all([balances.refresh(), movements.refresh()]);
    return { ok: true, wasDuplicate: result.data.wasDuplicate };
  };

  return (
    <div className="flex flex-col gap-6">
      {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

      {!permissions.canMoveInventory && (
        <Alert tone="neutral">
          Seu papel atual é <strong>{BUSINESS_ROLE_LABELS[role]}</strong>. Você pode consultar saldos e o histórico completo; entradas, saídas e ajustes manuais são restritos a proprietários e gerentes.
        </Alert>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs items={VIEW_TABS} value={activeTab} onChange={setActiveTab} />
      </div>

      {activeTab === 'balances' && (
        <>
          <Card padded={false} className="p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <form onSubmit={handleSearchSubmit} className="flex flex-1 gap-2" role="search">
                <div className="relative flex-1 max-w-md">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9BA2B0]"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    aria-label="Pesquisar produtos no estoque"
                    placeholder="Buscar produto por nome, SKU ou código..."
                    value={balances.searchInput}
                    onChange={(e) => balances.setSearchInput(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <Button type="submit" variant="secondary">
                  Buscar
                </Button>
              </form>

              <div className="w-full sm:w-56">
                <Select
                  aria-label="Filtrar saldos"
                  options={STOCK_FILTER_OPTIONS}
                  value={balances.stockFilter}
                  onChange={(e) => balances.setStockFilter(e.target.value as StockFilter)}
                />
              </div>
            </div>
          </Card>

          {balances.error && (
            <Alert tone="danger" title="Falha ao carregar saldos">
              <p>{balances.error}</p>
              <div className="mt-3">
                <Button size="sm" variant="secondary" onClick={() => void balances.refresh()}>
                  Tentar novamente
                </Button>
              </div>
            </Alert>
          )}

          {balances.loading && (
            <div className="flex justify-center py-12">
              <Spinner label={`Carregando estoque de ${businessName}...`} />
            </div>
          )}

          {!balances.loading && !balances.error && balances.items.length === 0 && (
            <EmptyState
              title="Nenhum produto com controle de estoque encontrado"
              description="Cadastre produtos com controle de estoque ativado ou ajuste os filtros selecionados."
              action={
                <Link
                  to={APP_ROUTES.products}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-[#262A33] bg-[#14161B] px-5 text-sm font-medium text-[#F4F4F5] hover:border-[#363C49] transition-colors"
                >
                  Ir para Produtos
                </Link>
              }
            />
          )}

          {!balances.loading && !balances.error && balances.items.length > 0 && (
            <>
              <div className="flex flex-col gap-3 md:hidden">
                {balances.items.map((prod) => {
                  const isLow = prod.stockQuantity <= prod.minStockQuantity;
                  return (
                    <Card key={prod.id} padded={false} className="p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-base font-semibold text-[#F4F4F5]">{prod.name}</p>
                          <p className="mt-1 font-mono text-[11px] text-[#9BA2B0]">
                            {prod.sku ? `SKU: ${prod.sku}` : 'Sem SKU'}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11px] text-[#9BA2B0]">Saldo</p>
                          <p
                            className={
                              isLow
                                ? 'font-mono text-base font-semibold text-[#F87171] tabular-nums'
                                : 'font-mono text-base font-semibold text-[#F4F4F5] tabular-nums'
                            }
                          >
                            {formatQuantityBr(prod.stockQuantity)}
                          </p>
                        </div>
                      </div>
                      <p className="mt-2 text-xs text-[#9BA2B0] tabular-nums">
                        Estoque mínimo: {formatQuantityBr(prod.minStockQuantity)}
                      </p>

                      <div className="mt-4 flex flex-wrap gap-2 border-t border-[#262A33] pt-3">
                        {permissions.canMoveInventory && (
                          <>
                            <Button
                              size="sm"
                              variant="secondary"
                              leftIcon={<ArrowDownLeft className="h-3.5 w-3.5" />}
                              onClick={() => openMovement(prod, 'in')}
                            >
                              Entrada
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              leftIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
                              onClick={() => openMovement(prod, 'out')}
                            >
                              Saída
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
                              onClick={() => openMovement(prod, 'adjustment')}
                            >
                              Ajuste
                            </Button>
                          </>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          leftIcon={<History className="h-3.5 w-3.5" />}
                          onClick={() => openProductHistory(prod.id)}
                        >
                          Histórico
                        </Button>
                      </div>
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
                        <th scope="col" className="px-5 py-3.5">Saldo atual</th>
                        <th scope="col" className="px-5 py-3.5">Mínimo</th>
                        <th scope="col" className="px-5 py-3.5 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#262A33]">
                      {balances.items.map((prod) => {
                        const isLow = prod.stockQuantity <= prod.minStockQuantity;
                        return (
                          <tr key={prod.id} className="hover:bg-[#191C22]/70 transition-colors">
                            <td className="px-5 py-3.5">
                              <p className="font-medium text-[#F4F4F5]">{prod.name}</p>
                              {prod.sku && (
                                <p className="mt-0.5 font-mono text-[11px] text-[#9BA2B0]">
                                  SKU: {prod.sku}
                                </p>
                              )}
                            </td>
                            <td className="px-5 py-3.5 text-xs text-[#B5BAC4] whitespace-nowrap">
                              {prod.categoryName ?? '—'}
                            </td>
                            <td className="px-5 py-3.5 font-mono text-sm tabular-nums whitespace-nowrap">
                              <span className={isLow ? 'font-semibold text-[#F87171]' : 'font-semibold text-[#F4F4F5]'}>
                                {formatQuantityBr(prod.stockQuantity)}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 font-mono text-xs text-[#9BA2B0] tabular-nums whitespace-nowrap">
                              {formatQuantityBr(prod.minStockQuantity)}
                            </td>
                            <td className="px-5 py-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                {permissions.canMoveInventory && (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      aria-label={`Entrada de ${prod.name}`}
                                      onClick={() => openMovement(prod, 'in')}
                                    >
                                      Entrada
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      aria-label={`Saída de ${prod.name}`}
                                      onClick={() => openMovement(prod, 'out')}
                                    >
                                      Saída
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      aria-label={`Ajuste de ${prod.name}`}
                                      onClick={() => openMovement(prod, 'adjustment')}
                                    >
                                      Ajuste
                                    </Button>
                                  </>
                                )}
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  aria-label={`Histórico de ${prod.name}`}
                                  onClick={() => openProductHistory(prod.id)}
                                >
                                  Histórico
                                </Button>
                              </div>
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
                  {balances.totalCount} produto{balances.totalCount === 1 ? '' : 's'} · Página{' '}
                  {balances.page} de {balances.totalPages}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={balances.page <= 1}
                    leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                    onClick={() => balances.setPage((p) => Math.max(1, p - 1))}
                  >
                    Anterior
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={balances.page >= balances.totalPages}
                    rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                    onClick={() => balances.setPage((p) => Math.min(balances.totalPages, p + 1))}
                  >
                    Próxima
                  </Button>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {activeTab === 'movements' && (
        <>
          <Card padded={false} className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="w-full sm:w-52">
                <Select
                  aria-label="Filtrar por tipo de movimentação"
                  options={MOVEMENT_TYPE_OPTIONS}
                  value={movements.movementType}
                  onChange={(e) =>
                    movements.setMovementType(e.target.value as 'all' | StockMovementType)
                  }
                />
              </div>

              {movements.productId && (
                <Button size="sm" variant="secondary" onClick={() => movements.setProductId('')}>
                  Mostrar todos os produtos
                </Button>
              )}
            </div>
          </Card>

          {movements.error && (
            <Alert tone="danger" title="Falha ao carregar movimentações">
              <p>{movements.error}</p>
              <div className="mt-3">
                <Button size="sm" variant="secondary" onClick={() => void movements.refresh()}>
                  Tentar novamente
                </Button>
              </div>
            </Alert>
          )}

          {movements.loading && (
            <div className="flex justify-center py-12">
              <Spinner label="Carregando histórico imutável de estoque..." />
            </div>
          )}

          {!movements.loading && !movements.error && movements.items.length === 0 && (
            <EmptyState
              title="Nenhuma movimentação registrada"
              description="As entradas, saídas e ajustes efetuados neste estabelecimento aparecerão aqui de forma permanente."
            />
          )}

          {!movements.loading && !movements.error && movements.items.length > 0 && (
            <>
              <div className="flex flex-col gap-3 md:hidden">
                {movements.items.map((mov) => (
                  <Card key={mov.id} padded={false} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#F4F4F5]">
                          {mov.productName}
                        </p>
                        <p className="mt-0.5 text-xs text-[#9BA2B0]">
                          {formatDateTimeBr(mov.createdAt)} · {mov.responsibleName}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-medium text-[#B5BAC4]">
                        {STOCK_MOVEMENT_TYPE_LABELS[mov.movementType]}
                      </span>
                    </div>
                    <dl className="mt-3 grid grid-cols-3 gap-2 text-xs tabular-nums">
                      <div>
                        <dt className="text-[#9BA2B0]">Qtd.</dt>
                        <dd className="mt-0.5 font-mono text-[#F4F4F5]">
                          {mov.movementType === 'in' ? '+' : mov.movementType === 'out' ? '−' : 'Δ '}
                          {formatQuantityBr(mov.quantity)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#9BA2B0]">Anterior</dt>
                        <dd className="mt-0.5 font-mono text-[#B5BAC4]">
                          {formatQuantityBr(mov.previousBalance)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#9BA2B0]">Posterior</dt>
                        <dd className="mt-0.5 font-mono font-semibold text-[#F4F4F5]">
                          {formatQuantityBr(mov.newBalance)}
                        </dd>
                      </div>
                    </dl>
                    <p className="mt-2 text-xs text-[#B5BAC4]">{mov.reason}</p>
                  </Card>
                ))}
              </div>

              <Card padded={false} className="hidden overflow-hidden md:block">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#262A33] bg-[#14161B] text-xs font-medium text-[#9BA2B0]">
                      <tr>
                        <th scope="col" className="px-5 py-3.5">Data</th>
                        <th scope="col" className="px-5 py-3.5">Produto</th>
                        <th scope="col" className="px-5 py-3.5">Tipo</th>
                        <th scope="col" className="px-5 py-3.5">Qtd.</th>
                        <th scope="col" className="px-5 py-3.5">Anterior → Posterior</th>
                        <th scope="col" className="px-5 py-3.5">Motivo</th>
                        <th scope="col" className="px-5 py-3.5">Responsável</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#262A33]">
                      {movements.items.map((mov) => (
                        <tr key={mov.id} className="hover:bg-[#191C22]/70 transition-colors">
                          <td className="px-5 py-3.5 text-xs text-[#9BA2B0] tabular-nums whitespace-nowrap">
                            {formatDateTimeBr(mov.createdAt)}
                          </td>
                          <td className="px-5 py-3.5">
                            <p className="font-medium text-[#F4F4F5]">{mov.productName}</p>
                            {mov.productSku && (
                              <p className="mt-0.5 font-mono text-[11px] text-[#9BA2B0]">
                                SKU: {mov.productSku}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-xs text-[#B5BAC4] whitespace-nowrap">
                            {STOCK_MOVEMENT_TYPE_LABELS[mov.movementType]}
                          </td>
                          <td className="px-5 py-3.5 font-mono text-xs text-[#F4F4F5] tabular-nums whitespace-nowrap">
                            {mov.movementType === 'in' ? '+' : mov.movementType === 'out' ? '−' : 'Δ '}
                            {formatQuantityBr(mov.quantity)}
                          </td>
                          <td className="px-5 py-3.5 font-mono text-xs text-[#B5BAC4] tabular-nums whitespace-nowrap">
                            {formatQuantityBr(mov.previousBalance)} →{' '}
                            <span className="font-semibold text-[#F4F4F5]">
                              {formatQuantityBr(mov.newBalance)}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-xs text-[#B5BAC4] max-w-xs truncate">
                            {mov.reason}
                          </td>
                          <td className="px-5 py-3.5 text-xs text-[#B5BAC4] whitespace-nowrap">
                            {mov.responsibleName}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#9BA2B0]">
                <p className="tabular-nums">
                  {movements.totalCount} movimentação{movements.totalCount === 1 ? '' : 'ões'} · Página{' '}
                  {movements.page} de {movements.totalPages}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={movements.page <= 1}
                    leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                    onClick={() => movements.setPage((p) => Math.max(1, p - 1))}
                  >
                    Anterior
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={movements.page >= movements.totalPages}
                    rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                    onClick={() => movements.setPage((p) => Math.min(movements.totalPages, p + 1))}
                  >
                    Próxima
                  </Button>
                </div>
              </div>
            </>
          )}
        </>
      )}

      <InventoryMovementModal
        open={Boolean(modalProduct)}
        product={modalProduct}
        initialType={modalType}
        onClose={() => setModalProduct(null)}
        onSubmit={handleMovementSubmit}
      />
    </div>
  );
}

export function InventoryPage() {
  const navigate = useNavigate();
  const { supabaseStatus } = useAuth();
  const { activeBusiness, loading, switchVersion } = useActiveBusiness();

  return (
    <AppShell breadcrumb={activeBusiness ? activeBusiness.name : 'Catálogo'} title="Estoque">
      <PageMeta
        title="Estoque — BREVIO"
        description="Consulta de saldos, entradas, saídas, ajustes administrativos e histórico imutável de movimentações."
        noindex={true}
        canonicalPath={APP_ROUTES.inventory}
      />
      <div className="mx-auto max-w-6xl">
        {!supabaseStatus.configured ? (
          <Alert tone="warning" title="Banco de dados Supabase não conectado">
            O controle de estoque utiliza a tabela imutável{' '}
            <span className="font-mono text-xs text-[#F4F4F5]">public.inventory_movements</span> e a
            RPC atômica{' '}
            <span className="font-mono text-xs text-[#F4F4F5]">record_inventory_movement</span>.
            Nenhum saldo fictício é exibido enquanto o Supabase não estiver configurado.
          </Alert>
        ) : loading && !activeBusiness ? (
          <div className="flex justify-center py-12">
            <Spinner label="Carregando contexto do estabelecimento..." />
          </div>
        ) : !activeBusiness ? (
          <EmptyState
            title="Nenhum estabelecimento selecionado"
            description="Cadastre ou selecione um estabelecimento para acompanhar seu estoque."
            action={
              <Button onClick={() => navigate(APP_ROUTES.onboardingSegment)}>
                Cadastrar estabelecimento
              </Button>
            }
          />
        ) : (
          <InventoryWorkspace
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
