import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Clock, Flame, Plus, RefreshCw, Trash2, Utensils, XCircle } from 'lucide-react';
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
  type TabItem,
} from '@/src/components/ui';
import { FloatingError } from '@/src/components/ui/FloatingError';
import { useAuth } from '@/src/hooks/useAuth';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import {
  formatCentsToBrl,
  formatQuantityBr,
  generateIdempotencyKey,
  parseCurrencyToCents,
  parseDecimalQuantity,
} from '@/src/lib/catalogValidation';
import { formatDateTimeBr, formatElapsedMinutes } from '@/src/lib/operationsValidation';
import { listBusinessCustomers } from '@/src/services/customers/customersService';
import { listBusinessProducts } from '@/src/services/catalog/productsService';
import {
  changeFoodOrderStatus,
  createDiningTable,
  createFoodOrder,
  createProductModifier,
  listDiningTables,
  listFoodOrders,
  listProductModifiers,
  updateDiningTableStatus,
} from '@/src/services/operations/foodOrdersService';
import {
  DINING_TABLE_STATUS_LABELS,
  FOOD_ORDER_MODE_LABELS,
  FOOD_ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PRODUCT_MODIFIER_TYPE_LABELS,
  type CustomerRecord,
  type DiningTableRecord,
  type DiningTableStatus,
  type FoodOrderMode,
  type FoodOrderRecord,
  type FoodOrderStatus,
  type PaymentMethod,
  type ProductModifierRecord,
  type ProductModifierType,
  type ProductRecord,
} from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';

type Tab = 'orders' | 'kitchen' | 'tables' | 'modifiers';

interface OrderDraftItem {
  key: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPriceCents: number;
  modifierIds: string[];
  notes: string;
}

const MODE_OPTIONS = (Object.keys(FOOD_ORDER_MODE_LABELS) as FoodOrderMode[]).map((key) => ({
  value: key,
  label: FOOD_ORDER_MODE_LABELS[key],
}));

const TABLE_STATUS_OPTIONS = (Object.keys(DINING_TABLE_STATUS_LABELS) as DiningTableStatus[]).map(
  (key) => ({
    value: key,
    label: DINING_TABLE_STATUS_LABELS[key],
  })
);

const MODIFIER_TYPE_OPTIONS = (
  Object.keys(PRODUCT_MODIFIER_TYPE_LABELS) as ProductModifierType[]
).map((key) => ({
  value: key,
  label: PRODUCT_MODIFIER_TYPE_LABELS[key],
}));

const PAYMENT_OPTIONS = (Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((key) => ({
  value: key,
  label: PAYMENT_METHOD_LABELS[key],
}));

const KITCHEN_ACTIVE_STATUSES = new Set<FoodOrderStatus>(['received', 'confirmed', 'preparing']);

function getNextFoodStatus(order: FoodOrderRecord): FoodOrderStatus | null {
  switch (order.status) {
    case 'received':
      return 'confirmed';
    case 'confirmed':
      return 'preparing';
    case 'preparing':
      return 'ready';
    case 'ready':
      return order.mode === 'delivery' ? 'out_for_delivery' : 'completed';
    case 'out_for_delivery':
      return 'completed';
    default:
      return null;
  }
}

function FoodOrdersWorkspace({
  businessId,
  segmentSlug,
  timezone,
}: {
  businessId: string;
  segmentSlug: string;
  timezone: string;
}) {
  const { permissions } = useActiveBusiness();
  const isPizzeria = segmentSlug === 'pizzeria';
  const isRestaurant = segmentSlug === 'restaurant';

  const tabs: TabItem<Tab>[] = [
    { value: 'orders', label: 'Pedidos' },
    { value: 'kitchen', label: 'Cozinha e preparo' },
    { value: 'tables', label: isRestaurant ? 'Mesas e salão' : 'Mesas' },
    {
      value: 'modifiers',
      label: isPizzeria ? 'Tamanhos, sabores e bordas' : 'Combos e adicionais',
    },
  ];

  const [searchParams, setSearchParams] = useSearchParams();
  const validTabs: readonly Tab[] = ['orders', 'kitchen', 'tables', 'modifiers'];
  const requestedTabParam = searchParams.get('tab');
  const resolvedTab: Tab =
    requestedTabParam && validTabs.includes(requestedTabParam as Tab)
      ? (requestedTabParam as Tab)
      : 'orders';

  const [tab, setTabState] = useState<Tab>(resolvedTab);

  useEffect(() => {
    setTabState(resolvedTab);
  }, [resolvedTab]);

  const setTab = useCallback(
    (next: Tab) => {
      setTabState(next);
      const nextParams = new URLSearchParams(searchParams);
      if (next === 'orders') {
        nextParams.delete('tab');
      } else {
        nextParams.set('tab', next);
      }
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams]
  );
  const [orders, setOrders] = useState<FoodOrderRecord[]>([]);
  const [tables, setTables] = useState<DiningTableRecord[]>([]);
  const [modifiers, setModifiers] = useState<ProductModifierRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Novo pedido
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [orderMode, setOrderMode] = useState<FoodOrderMode>(isRestaurant ? 'dine_in' : 'pickup');
  const [orderTableId, setOrderTableId] = useState('');
  const [orderCustomerId, setOrderCustomerId] = useState('');
  const [orderPayment, setOrderPayment] = useState<PaymentMethod>('pix');
  const [orderNotes, setOrderNotes] = useState('');
  const [draftItems, setDraftItems] = useState<OrderDraftItem[]>([]);
  const [pickProductId, setPickProductId] = useState('');
  const [pickQty, setPickQty] = useState('1');
  const [pickModifierIds, setPickModifierIds] = useState<string[]>([]);
  const [pickNotes, setPickNotes] = useState('');
  const [creatingOrder, setCreatingOrder] = useState(false);

  // Cancelamento
  const [cancelTarget, setCancelTarget] = useState<FoodOrderRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [canceling, setCanceling] = useState(false);

  // Nova mesa
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [tableLabel, setTableLabel] = useState('');
  const [tableCapacity, setTableCapacity] = useState('4');
  const [savingTable, setSavingTable] = useState(false);

  // Novo modificador
  const [modModalOpen, setModModalOpen] = useState(false);
  const [modType, setModType] = useState<ProductModifierType>(isPizzeria ? 'flavor' : 'addon');
  const [modName, setModName] = useState('');
  const [modPrice, setModPrice] = useState('0,00');
  const [savingMod, setSavingMod] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [ordRes, tabRes, modRes, prodRes, custRes] = await Promise.all([
      listFoodOrders(businessId),
      listDiningTables(businessId),
      listProductModifiers(businessId),
      listBusinessProducts({ businessId, status: 'active', page: 1, pageSize: 50 }),
      listBusinessCustomers({ businessId, status: 'active', page: 1, pageSize: 50 }),
    ]);

    const firstError =
      (!ordRes.ok && ordRes.error) ||
      (!tabRes.ok && tabRes.error) ||
      (!modRes.ok && modRes.error) ||
      (!prodRes.ok && prodRes.error) ||
      (!custRes.ok && custRes.error) ||
      null;
    if (firstError) setError(firstError);

    if (ordRes.ok && ordRes.data) setOrders(ordRes.data);
    if (tabRes.ok && tabRes.data) setTables(tabRes.data);
    if (modRes.ok && modRes.data) setModifiers(modRes.data);
    if (prodRes.ok && prodRes.data) setProducts(prodRes.data.items);
    if (custRes.ok && custRes.data) setCustomers(custRes.data.items);
    setLoading(false);
  }, [businessId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAll]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  const modifierById = useMemo(() => new Map(modifiers.map((m) => [m.id, m])), [modifiers]);

  const kitchenOrders = useMemo(() => {
    return [...orders]
      .filter((o) => KITCHEN_ACTIVE_STATUSES.has(o.status))
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }, [orders]);

  const draftTotalCents = useMemo(() => {
    return draftItems.reduce((sum, item) => {
      const modsTotal = item.modifierIds.reduce(
        (acc, id) => acc + (modifierById.get(id)?.priceCents ?? 0),
        0
      );
      return sum + Math.round((item.unitPriceCents + modsTotal) * item.quantity);
    }, 0);
  }, [draftItems, modifierById]);

  const toggleModifier = (modId: string) => {
    setPickModifierIds((prev) =>
      prev.includes(modId) ? prev.filter((id) => id !== modId) : [...prev, modId]
    );
  };

  const addDraftItem = () => {
    const prod = products.find((p) => p.id === pickProductId);
    const qty = parseDecimalQuantity(pickQty);
    if (!prod || qty === null || Number.isNaN(qty) || qty <= 0) {
      setError('Selecione um produto e informe uma quantidade válida.');
      return;
    }
    setError(null);
    setDraftItems((prev) => [
      ...prev,
      {
        key: `${prod.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: prod.id,
        productName: prod.name,
        quantity: qty,
        unitPriceCents: prod.priceCents,
        modifierIds: [...pickModifierIds],
        notes: pickNotes,
      },
    ]);
    setPickProductId('');
    setPickQty('1');
    setPickModifierIds([]);
    setPickNotes('');
  };

  const handleCreateOrder = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    if (draftItems.length === 0) {
      setError('Adicione pelo menos um item ao pedido.');
      return;
    }

    setCreatingOrder(true);
    const res = await createFoodOrder({
      businessId,
      mode: orderMode,
      tableId: orderMode === 'dine_in' ? orderTableId || null : null,
      customerId: orderCustomerId || null,
      paymentMethod: orderPayment,
      notes: orderNotes,
      items: draftItems.map((it) => ({
        productId: it.productId,
        quantity: it.quantity,
        modifierIds: it.modifierIds,
        notes: it.notes,
      })),
      idempotencyKey: generateIdempotencyKey('fo'),
    });
    setCreatingOrder(false);

    if (!res.ok) {
      setError(res.error ?? 'Não foi possível criar o pedido.');
      return;
    }

    setOrderModalOpen(false);
    setDraftItems([]);
    setOrderTableId('');
    setOrderCustomerId('');
    setOrderNotes('');
    setFeedback('Pedido registrado com sucesso.');
    await loadAll();
  };

  const handleAdvanceStatus = async (order: FoodOrderRecord, targetStatus: FoodOrderStatus) => {
    setError(null);
    setFeedback(null);
    const res = await changeFoodOrderStatus({
      businessId,
      orderId: order.id,
      newStatus: targetStatus,
    });
    if (!res.ok) {
      setError(res.error ?? 'Não foi possível atualizar o status do pedido.');
      return;
    }
    setFeedback(`Pedido #${order.orderNumber} atualizado para "${FOOD_ORDER_STATUS_LABELS[targetStatus]}".`);
    await loadAll();
  };

  const handleCancelOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setError(null);
    setCanceling(true);
    const res = await changeFoodOrderStatus({
      businessId,
      orderId: cancelTarget.id,
      newStatus: 'canceled',
      reason: cancelReason,
    });
    setCanceling(false);
    if (!res.ok) {
      setError(res.error ?? 'Não foi possível cancelar o pedido.');
      return;
    }
    setCancelTarget(null);
    setCancelReason('');
    setFeedback('Pedido cancelado com sucesso.');
    await loadAll();
  };

  const handleCreateTable = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavingTable(true);
    const res = await createDiningTable({
      businessId,
      label: tableLabel,
      capacity: Number(tableCapacity) || 4,
    });
    setSavingTable(false);
    if (!res.ok) {
      setError(res.error ?? 'Não foi possível cadastrar a mesa.');
      return;
    }
    setTableModalOpen(false);
    setTableLabel('');
    setTableCapacity('4');
    setFeedback('Mesa cadastrada com sucesso.');
    await loadAll();
  };

  const handleTableStatus = async (tableId: string, status: DiningTableStatus) => {
    setError(null);
    const res = await updateDiningTableStatus({ businessId, tableId, status });
    if (!res.ok) {
      setError(res.error ?? 'Não foi possível atualizar o status da mesa.');
      return;
    }
    await loadAll();
  };

  const handleCreateModifier = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedPrice = parseCurrencyToCents(modPrice);
    if (parsedPrice === null || Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setError('Informe um preço adicional válido (ex.: 5,00).');
      return;
    }
    setSavingMod(true);
    const res = await createProductModifier({
      businessId,
      modifierType: modType,
      name: modName,
      priceCents: parsedPrice,
    });
    setSavingMod(false);
    if (!res.ok) {
      setError(res.error ?? 'Não foi possível cadastrar o complemento.');
      return;
    }
    setModModalOpen(false);
    setModName('');
    setModPrice('0,00');
    setFeedback('Complemento cadastrado com sucesso.');
    await loadAll();
  };

  if (loading) {
    return (
      <div className="flex min-h-[260px] items-center justify-center">
        <Spinner label="Carregando pedidos e cozinha..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedTabs
          items={tabs}
          value={tab}
          onChange={setTab}
        />
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => void loadAll()}>
            <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
            Atualizar
          </Button>
          {tab === 'orders' && permissions.canManageFoodOrders && (
            <Button size="sm" onClick={() => setOrderModalOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Novo pedido
            </Button>
          )}
          {tab === 'tables' && permissions.canManageTablesConfig && (
            <Button size="sm" onClick={() => setTableModalOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Nova mesa
            </Button>
          )}
          {tab === 'modifiers' && permissions.canManageTablesConfig && (
            <Button size="sm" onClick={() => setModModalOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Novo complemento
            </Button>
          )}
        </div>
      </div>

      <FloatingError message={error} onClose={() => setError(null)} />
      {feedback && (
        <Alert tone="success" title="Operação realizada">
          {feedback}
        </Alert>
      )}

      {tab === 'orders' && (
        <div className="space-y-3">
          {orders.length === 0 ? (
            <EmptyState
              title="Nenhum pedido registrado"
              description="Crie pedidos para consumo no local, retirada ou entrega."
            />
          ) : (
            orders.map((order) => {
              const nextStatus = getNextFoodStatus(order);
              return (
                <Card key={order.id} className="space-y-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-[#F4F4F5]">
                          Pedido #{order.orderNumber}
                        </p>
                        <span className="rounded-md border border-[#262A33] px-2 py-0.5 text-xs text-[#F4F4F5]">
                          {FOOD_ORDER_STATUS_LABELS[order.status]}
                        </span>
                        <span className="text-xs text-[#9BA2B0]">
                          {FOOD_ORDER_MODE_LABELS[order.mode]}
                          {order.tableLabel ? ` · ${order.tableLabel}` : ''}
                        </span>
                      </div>
                      <p className="text-xs text-[#9BA2B0]">
                        {order.customerName ?? 'Balcão'} ·{' '}
                        {formatDateTimeBr(order.createdAt, timezone)}
                      </p>
                    </div>
                    <p className="text-base font-semibold text-[#F4F4F5]">
                      {formatCentsToBrl(order.totalCents)}
                    </p>
                  </div>

                  <div className="space-y-1 border-t border-[#262A33] pt-2 text-xs text-[#B5BAC4]">
                    {order.items.map((item) => (
                      <div key={item.id} className="flex justify-between gap-2">
                        <span>
                          {formatQuantityBr(item.quantity)}x {item.productName}
                          {item.modifiers.length > 0
                            ? ` (${item.modifiers.map((m) => m.name).join(', ')})`
                            : ''}
                        </span>
                        <span>{formatCentsToBrl(item.lineTotalCents)}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    {nextStatus && permissions.canManageFoodOrders && (
                      <Button
                        size="sm"
                        onClick={() => void handleAdvanceStatus(order, nextStatus)}
                      >
                        Avançar para: {FOOD_ORDER_STATUS_LABELS[nextStatus]}
                      </Button>
                    )}
                    {order.status !== 'completed' &&
                      order.status !== 'canceled' &&
                      permissions.canCancelOperations && (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            setCancelTarget(order);
                            setCancelReason('');
                          }}
                        >
                          <XCircle className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                          Cancelar
                        </Button>
                      )}
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}

      {tab === 'kitchen' && (
        <div className="space-y-4">
          {kitchenOrders.length === 0 ? (
            <EmptyState
              title="Fila de preparo vazia"
              description="Pedidos recebidos, confirmados ou em preparação aparecem aqui em ordem de chegada."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {kitchenOrders.map((order) => {
                const nextStatus = getNextFoodStatus(order);
                return (
                  <Card key={order.id} className="flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-base font-semibold text-[#F4F4F5]">
                            #{order.orderNumber}
                          </p>
                          <p className="text-xs text-[#9BA2B0]">
                            {FOOD_ORDER_MODE_LABELS[order.mode]}
                            {order.tableLabel ? ` · ${order.tableLabel}` : ''}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 px-2 py-0.5 text-xs text-amber-300">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {formatElapsedMinutes(order.createdAt, nowMs)}
                        </span>
                      </div>

                      <p className="text-xs font-medium text-[#B5BAC4]">
                        {FOOD_ORDER_STATUS_LABELS[order.status]}
                      </p>

                      <ul className="space-y-1.5 border-t border-[#262A33] pt-2 text-sm text-[#F4F4F5]">
                        {order.items.map((item) => (
                          <li key={item.id}>
                            <span className="font-semibold">
                              {formatQuantityBr(item.quantity)}x
                            </span>{' '}
                            {item.productName}
                            {item.modifiers.length > 0 && (
                              <p className="text-xs text-[#B5BAC4]">
                                + {item.modifiers.map((m) => m.name).join(', ')}
                              </p>
                            )}
                            {item.notes && (
                              <p className="text-xs text-amber-300">Obs.: {item.notes}</p>
                            )}
                          </li>
                        ))}
                      </ul>
                      {order.notes && (
                        <p className="text-xs text-amber-300">Nota geral: {order.notes}</p>
                      )}
                    </div>

                    {nextStatus && permissions.canManageFoodOrders && (
                      <Button
                        size="sm"
                        className="w-full"
                        onClick={() => void handleAdvanceStatus(order, nextStatus)}
                      >
                        Marcar como {FOOD_ORDER_STATUS_LABELS[nextStatus].toLowerCase()}
                      </Button>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'tables' && (
        <div className="space-y-4">
          {tables.length === 0 ? (
            <EmptyState
              title="Nenhuma mesa cadastrada"
              description="Cadastre as mesas para acompanhar ocupação e vincular pedidos no salão."
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {tables.map((table) => (
                <Card key={table.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#F4F4F5]">{table.label}</p>
                      <p className="text-xs text-[#9BA2B0]">{table.capacity} lugar(es)</p>
                    </div>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs ${
                        table.status === 'occupied'
                          ? 'border-amber-500/40 text-amber-300'
                          : table.status === 'reserved'
                            ? 'border-sky-500/40 text-sky-300'
                            : 'border-[#9DB38F]/40 text-[#9DB38F]'
                      }`}
                    >
                      {DINING_TABLE_STATUS_LABELS[table.status]}
                    </span>
                  </div>

                  {permissions.canManageTablesConfig && (
                    <Select
                      label="Alterar status"
                      value={table.status}
                      onChange={(e) =>
                        void handleTableStatus(table.id, e.target.value as DiningTableStatus)
                      }
                      options={TABLE_STATUS_OPTIONS}
                    />
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'modifiers' && (
        <div className="space-y-4">
          {modifiers.length === 0 ? (
            <EmptyState
              title="Nenhum complemento cadastrado"
              description="Adicione tamanhos, sabores, bordas, combos ou adicionais para compor os pedidos."
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {modifiers.map((mod) => (
                <Card key={mod.id} className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#F4F4F5]">{mod.name}</p>
                    <p className="text-xs text-[#9BA2B0]">
                      {PRODUCT_MODIFIER_TYPE_LABELS[mod.modifierType]}
                    </p>
                  </div>
                  <p className="text-sm font-medium text-[#F4F4F5]">
                    {mod.priceCents > 0 ? `+ ${formatCentsToBrl(mod.priceCents)}` : 'Incluso'}
                  </p>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal novo pedido */}
      <Modal
        open={orderModalOpen}
        onClose={() => setOrderModalOpen(false)}
        title="Novo pedido"
      >
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Tipo de pedido"
              value={orderMode}
              onChange={(e) => setOrderMode(e.target.value as FoodOrderMode)}
              options={MODE_OPTIONS}
            />
            {orderMode === 'dine_in' && (
              <Select
                label="Mesa"
                value={orderTableId}
                onChange={(e) => setOrderTableId(e.target.value)}
                options={[
                  { value: '', label: 'Sem mesa definida' },
                  ...tables.map((t) => ({
                    value: t.id,
                    label: `${t.label} (${DINING_TABLE_STATUS_LABELS[t.status]})`,
                  })),
                ]}
              />
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Cliente (opcional)"
              value={orderCustomerId}
              onChange={(e) => setOrderCustomerId(e.target.value)}
              options={[
                { value: '', label: 'Balcão / não identificado' },
                ...customers.map((c) => ({ value: c.id, label: c.fullName })),
              ]}
            />
            <Select
              label="Pagamento previsto"
              value={orderPayment}
              onChange={(e) => setOrderPayment(e.target.value as PaymentMethod)}
              options={PAYMENT_OPTIONS}
            />
          </div>

          <div className="space-y-3 rounded-md border border-[#262A33] bg-[#0B0C0F] p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#9BA2B0]">
              Adicionar item ao pedido
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Select
                  label="Produto"
                  value={pickProductId}
                  onChange={(e) => setPickProductId(e.target.value)}
                  options={[
                    { value: '', label: 'Selecione um item...' },
                    ...products.map((p) => ({
                      value: p.id,
                      label: `${p.name} (${formatCentsToBrl(p.priceCents)})`,
                    })),
                  ]}
                />
              </div>
              <Input
                label="Qtd."
                value={pickQty}
                onChange={(e) => setPickQty(e.target.value)}
              />
            </div>

            {modifiers.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs text-[#9BA2B0]">
                  {isPizzeria
                    ? 'Tamanhos, sabores, bordas e adicionais:'
                    : 'Combos e adicionais:'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {modifiers.map((mod) => {
                    const checked = pickModifierIds.includes(mod.id);
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => toggleModifier(mod.id)}
                        className={`inline-flex min-h-[44px] items-center rounded-md border px-2.5 py-2 text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'border-[#F4F4F5] bg-[#191C22] text-[#F4F4F5]'
                            : 'border-[#262A33] bg-[#14161B] text-[#B5BAC4]'
                        }`}
                      >
                        {mod.name}
                        {mod.priceCents > 0 ? ` (+${formatCentsToBrl(mod.priceCents)})` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <Input
              label="Observação do item (opcional)"
              placeholder="Ex.: Sem cebola, ponto bem passado..."
              value={pickNotes}
              onChange={(e) => setPickNotes(e.target.value)}
            />

            <Button type="button" variant="secondary" size="sm" onClick={addDraftItem}>
              <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Incluir item
            </Button>
          </div>

          {draftItems.length > 0 && (
            <div className="space-y-2">
              {draftItems.map((it) => (
                <div
                  key={it.key}
                  className="flex items-center justify-between gap-2 rounded-md border border-[#262A33] px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium text-[#F4F4F5]">
                      {formatQuantityBr(it.quantity)}x {it.productName}
                    </p>
                    {it.modifierIds.length > 0 && (
                      <p className="text-[#9BA2B0]">
                        {it.modifierIds
                          .map((id) => modifierById.get(id)?.name)
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraftItems((prev) => prev.filter((x) => x.key !== it.key))}
                    className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-[10px] text-[#9BA2B0] hover:text-red-400 cursor-pointer"
                    aria-label="Remover item"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <p className="text-right text-sm font-semibold text-[#F4F4F5]">
                Total estimado: {formatCentsToBrl(draftTotalCents)}
              </p>
            </div>
          )}

          <Input
            label="Observações gerais (opcional)"
            value={orderNotes}
            onChange={(e) => setOrderNotes(e.target.value)}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOrderModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={creatingOrder}>
              Confirmar pedido
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal cancelamento */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={cancelTarget ? `Cancelar pedido #${cancelTarget.orderNumber}` : 'Cancelar pedido'}
      >
        <form onSubmit={handleCancelOrder} className="space-y-4">
          <Input
            label="Motivo do cancelamento"
            placeholder="Informe o motivo do cancelamento..."
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCancelTarget(null)}>
              Voltar
            </Button>
            <Button type="submit" variant="danger" loading={canceling}>
              Confirmar cancelamento
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal nova mesa */}
      <Modal
        open={tableModalOpen}
        onClose={() => setTableModalOpen(false)}
        title="Nova mesa"
      >
        <form onSubmit={handleCreateTable} className="space-y-4">
          <Input
            label="Identificação"
            placeholder="Ex.: Mesa 01"
            value={tableLabel}
            onChange={(e) => setTableLabel(e.target.value)}
            required
          />
          <Input
            label="Capacidade (lugares)"
            type="number"
            min="1"
            max="50"
            value={tableCapacity}
            onChange={(e) => setTableCapacity(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setTableModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={savingTable}>
              Salvar mesa
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal novo complemento */}
      <Modal
        open={modModalOpen}
        onClose={() => setModModalOpen(false)}
        title="Novo complemento"
      >
        <form onSubmit={handleCreateModifier} className="space-y-4">
          <Select
            label="Tipo"
            value={modType}
            onChange={(e) => setModType(e.target.value as ProductModifierType)}
            options={MODIFIER_TYPE_OPTIONS}
          />
          <Input
            label="Nome"
            placeholder={isPizzeria ? 'Ex.: Borda recheada de catupiry' : 'Ex.: Bacon extra'}
            value={modName}
            onChange={(e) => setModName(e.target.value)}
            required
          />
          <Input
            label="Valor adicional (R$)"
            placeholder="0,00"
            value={modPrice}
            onChange={(e) => setModPrice(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={savingMod}>
              Salvar complemento
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function FoodOrdersPage() {
  const { supabaseStatus } = useAuth();
  const { activeBusiness, loading, switchVersion } = useActiveBusiness();

  return (
    <AppShell title="Pedidos e cozinha" breadcrumb="Operação / Alimentação">
      <PageMeta
        title="Pedidos e cozinha | BREVIO"
        description="Gestão de pedidos, fila de preparo, mesas, sabores, bordas e adicionais."
        canonicalPath={APP_ROUTES.foodOrders}
        noindex={true}
      />

      {!supabaseStatus.configured ? (
        <Alert tone="warning" title="Banco de dados não conectado neste ambiente">
          O módulo de pedidos depende da conexão real com o Supabase e das migrations das Etapas F4 e F5 aplicadas.
        </Alert>
      ) : loading ? (
        <div className="flex min-h-[260px] items-center justify-center">
          <Spinner label="Carregando estabelecimento ativo..." />
        </div>
      ) : !activeBusiness ? (
        <EmptyState
          title="Nenhum estabelecimento ativo"
          description="Selecione ou cadastre um estabelecimento para acessar os pedidos e a fila da cozinha."
        />
      ) : (
        <FoodOrdersWorkspace
          key={`${activeBusiness.id}:${switchVersion}`}
          businessId={activeBusiness.id}
          segmentSlug={activeBusiness.segmentSlug}
          timezone={activeBusiness.timezone || 'America/Sao_Paulo'}
        />
      )}
    </AppShell>
  );
}
