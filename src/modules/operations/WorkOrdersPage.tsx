import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Car, Eye, Lock, Plus, RefreshCw, Trash2, Wrench } from 'lucide-react';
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
  parseDecimalQuantity,
} from '@/src/lib/catalogValidation';
import { formatDateTimeBr, formatPlate } from '@/src/lib/operationsValidation';
import { listBusinessCustomers } from '@/src/services/customers/customersService';
import { listBusinessProducts } from '@/src/services/catalog/productsService';
import { listBusinessServices } from '@/src/services/catalog/servicesService';
import {
  createCustomerVehicle,
  listCustomerVehicles,
  listProfessionals,
} from '@/src/services/operations/appointmentsService';
import {
  addWorkOrderItem,
  changeWorkOrderStatus,
  createWorkOrder,
  listWorkOrders,
  removeWorkOrderItem,
} from '@/src/services/operations/workOrdersService';
import {
  PAYMENT_METHOD_LABELS,
  WORK_ORDER_STATUS_LABELS,
  type CustomerRecord,
  type CustomerVehicleRecord,
  type PaymentMethod,
  type ProductRecord,
  type ProfessionalRecord,
  type ServiceRecord,
  type WorkOrderRecord,
  type WorkOrderStatus,
} from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';

type Tab = 'orders' | 'vehicles';

const LOCKED_STATUSES = new Set<WorkOrderStatus>(['completed', 'delivered', 'canceled']);

const STATUS_OPTIONS = (Object.keys(WORK_ORDER_STATUS_LABELS) as WorkOrderStatus[]).map((key) => ({
  value: key,
  label: WORK_ORDER_STATUS_LABELS[key],
}));

const PAYMENT_OPTIONS = (Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((key) => ({
  value: key,
  label: PAYMENT_METHOD_LABELS[key],
}));

function WorkOrdersWorkspace({
  businessId,
  timezone,
}: {
  businessId: string;
  timezone: string;
}) {
  const { permissions } = useActiveBusiness();

  const tabs: TabItem<Tab>[] = [
    { value: 'orders', label: 'Ordens de serviço' },
    { value: 'vehicles', label: 'Veículos' },
  ];

  const [tab, setTab] = useState<Tab>('orders');
  const [statusFilter, setStatusFilter] = useState<'all' | WorkOrderStatus>('all');
  const [orders, setOrders] = useState<WorkOrderRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [vehicles, setVehicles] = useState<CustomerVehicleRecord[]>([]);
  const [professionals, setProfessionals] = useState<ProfessionalRecord[]>([]);
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Abrir nova OS
  const [openModal, setOpenModal] = useState(false);
  const [newCustomerId, setNewCustomerId] = useState('');
  const [newVehicleId, setNewVehicleId] = useState('');
  const [newProfessionalId, setNewProfessionalId] = useState('');
  const [newIssue, setNewIssue] = useState('');
  const [newEta, setNewEta] = useState('');
  const [creatingOrder, setCreatingOrder] = useState(false);

  // Detalhes da OS
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [addItemType, setAddItemType] = useState<'service' | 'part'>('service');
  const [addServiceId, setAddServiceId] = useState('');
  const [addProductId, setAddProductId] = useState('');
  const [addQty, setAddQty] = useState('1');
  const [addingItem, setAddingItem] = useState(false);
  const [nextStatus, setNextStatus] = useState<WorkOrderStatus>('open');
  const [diagnosisNotes, setDiagnosisNotes] = useState('');
  const [statusReason, setStatusReason] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Novo veículo
  const [vehModalOpen, setVehModalOpen] = useState(false);
  const [vehCustomerId, setVehCustomerId] = useState('');
  const [vehBrand, setVehBrand] = useState('');
  const [vehModel, setVehModel] = useState('');
  const [vehYear, setVehYear] = useState('');
  const [vehPlate, setVehPlate] = useState('');
  const [vehColor, setVehColor] = useState('');
  const [vehNotes, setVehNotes] = useState('');
  const [savingVeh, setSavingVeh] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [woRes, custRes, vehRes, profRes, svcRes, prodRes] = await Promise.all([
      listWorkOrders(businessId),
      listBusinessCustomers({ businessId, status: 'active', page: 1, pageSize: 50 }),
      listCustomerVehicles(businessId),
      listProfessionals(businessId),
      listBusinessServices({ businessId, status: 'active', page: 1, pageSize: 50 }),
      listBusinessProducts({ businessId, status: 'active', page: 1, pageSize: 50 }),
    ]);

    const firstError =
      (!woRes.ok && woRes.error) ||
      (!custRes.ok && custRes.error) ||
      (!vehRes.ok && vehRes.error) ||
      (!profRes.ok && profRes.error) ||
      (!svcRes.ok && svcRes.error) ||
      (!prodRes.ok && prodRes.error) ||
      null;
    if (firstError) setError(firstError);

    if (woRes.ok && woRes.data) setOrders(woRes.data);
    if (custRes.ok && custRes.data) setCustomers(custRes.data.items);
    if (vehRes.ok && vehRes.data) setVehicles(vehRes.data);
    if (profRes.ok && profRes.data) setProfessionals(profRes.data.filter((p) => p.isActive));
    if (svcRes.ok && svcRes.data) setServices(svcRes.data.items);
    if (prodRes.ok && prodRes.data) setProducts(prodRes.data.items);
    setLoading(false);
  }, [businessId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAll]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) ?? null,
    [orders, selectedOrderId]
  );

  const openOrderDetail = (order: WorkOrderRecord) => {
    setSelectedOrderId(order.id);
    setNextStatus(order.status);
    setDiagnosisNotes(order.diagnosisNotes ?? '');
    setStatusReason('');
    setPaymentMethod(order.paymentMethod ?? 'pix');
    setAddServiceId('');
    setAddProductId('');
    setAddQty('1');
  };

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'all') return orders;
    return orders.filter((o) => o.status === statusFilter);
  }, [orders, statusFilter]);

  const customerVehicles = useMemo(() => {
    if (!newCustomerId) return vehicles;
    return vehicles.filter((v) => v.customerId === newCustomerId);
  }, [vehicles, newCustomerId]);

  const customerNameById = useMemo(
    () => new Map(customers.map((c) => [c.id, c.fullName])),
    [customers]
  );

  const handleCreateOrder = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setCreatingOrder(true);
    const res = await createWorkOrder({
      businessId,
      customerId: newCustomerId,
      vehicleId: newVehicleId,
      professionalId: newProfessionalId || null,
      reportedIssue: newIssue,
      estimatedDeliveryAt: newEta ? new Date(newEta).toISOString() : null,
    });
    setCreatingOrder(false);

    if (!res.ok) {
      setError(res.error ?? 'Não foi possível abrir a ordem de serviço.');
      return;
    }

    setOpenModal(false);
    setNewCustomerId('');
    setNewVehicleId('');
    setNewProfessionalId('');
    setNewIssue('');
    setNewEta('');
    setFeedback('Ordem de serviço aberta com sucesso.');
    await loadAll();
  };

  const handleAddItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setError(null);
    const qty = parseDecimalQuantity(addQty);
    if (qty === null || Number.isNaN(qty) || qty <= 0) {
      setError('Informe uma quantidade válida maior que zero.');
      return;
    }

    if (addItemType === 'service' && !addServiceId) {
      setError('Selecione um serviço.');
      return;
    }
    if (addItemType === 'part' && !addProductId) {
      setError('Selecione uma peça ou produto.');
      return;
    }

    setAddingItem(true);
    const res = await addWorkOrderItem({
      businessId,
      workOrderId: selectedOrder.id,
      itemType: addItemType,
      serviceId: addItemType === 'service' ? addServiceId : null,
      productId: addItemType === 'part' ? addProductId : null,
      quantity: qty,
    });
    setAddingItem(false);

    if (!res.ok) {
      setError(res.error ?? 'Não foi possível adicionar o item.');
      return;
    }

    setAddServiceId('');
    setAddProductId('');
    setAddQty('1');
    setFeedback(
      addItemType === 'part'
        ? 'Peça adicionada com baixa automática no estoque.'
        : 'Serviço adicionado à ordem.'
    );
    await loadAll();
  };

  const handleRemoveItem = async (itemId: string) => {
    if (!selectedOrder) return;
    setError(null);
    const res = await removeWorkOrderItem({
      businessId,
      workOrderId: selectedOrder.id,
      itemId,
    });
    if (!res.ok) {
      setError(res.error ?? 'Não foi possível remover o item.');
      return;
    }
    setFeedback('Item removido (com estorno de estoque quando aplicável).');
    await loadAll();
  };

  const handleStatusUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setError(null);
    setUpdatingStatus(true);
    const res = await changeWorkOrderStatus({
      businessId,
      workOrderId: selectedOrder.id,
      newStatus: nextStatus,
      diagnosisNotes,
      reason: statusReason || undefined,
      paymentMethod:
        nextStatus === 'completed' || nextStatus === 'delivered' ? paymentMethod : undefined,
    });
    setUpdatingStatus(false);

    if (!res.ok) {
      setError(res.error ?? 'Não foi possível atualizar o status da ordem.');
      return;
    }

    setFeedback(`Ordem atualizada para "${WORK_ORDER_STATUS_LABELS[nextStatus]}".`);
    await loadAll();
  };

  const handleCreateVehicle = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavingVeh(true);
    const res = await createCustomerVehicle({
      businessId,
      customerId: vehCustomerId,
      brand: vehBrand,
      model: vehModel,
      year: vehYear,
      plate: vehPlate,
      color: vehColor,
      notes: vehNotes,
    });
    setSavingVeh(false);
    if (!res.ok) {
      setError(res.error ?? 'Não foi possível cadastrar o veículo.');
      return;
    }

    setVehModalOpen(false);
    setVehCustomerId('');
    setVehBrand('');
    setVehModel('');
    setVehYear('');
    setVehPlate('');
    setVehColor('');
    setVehNotes('');
    setFeedback('Veículo cadastrado com sucesso.');
    await loadAll();
  };

  const availableStatusOptions = permissions.canCancelOperations
    ? STATUS_OPTIONS
    : STATUS_OPTIONS.filter((opt) => opt.value !== 'canceled');

  const isSelectedLocked = selectedOrder ? LOCKED_STATUSES.has(selectedOrder.status) : false;

  if (loading) {
    return (
      <div className="flex min-h-[260px] items-center justify-center">
        <Spinner label="Carregando ordens de serviço..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedTabs items={tabs} value={tab} onChange={setTab} />
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => void loadAll()}>
            <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
            Atualizar
          </Button>
          {tab === 'orders' && permissions.canManageWorkOrders && (
            <Button size="sm" onClick={() => setOpenModal(true)}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Abrir ordem de serviço
            </Button>
          )}
          {tab === 'vehicles' && permissions.canManageWorkOrders && (
            <Button size="sm" onClick={() => setVehModalOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Cadastrar veículo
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
        <div className="space-y-4">
          <div className="max-w-xs">
            <Select
              label="Filtrar por status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | WorkOrderStatus)}
              options={[{ value: 'all', label: 'Todos os status' }, ...STATUS_OPTIONS]}
            />
          </div>

          {filteredOrders.length === 0 ? (
            <EmptyState
              title="Nenhuma ordem de serviço encontrada"
              description="Abra uma ordem vinculando cliente, veículo e problema relatado."
            />
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((order) => (
                <Card
                  key={order.id}
                  className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-[#F4F4F5]">
                        OS #{order.orderNumber}
                      </p>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-xs ${
                          order.status === 'canceled'
                            ? 'border-red-500/40 text-red-300'
                            : LOCKED_STATUSES.has(order.status)
                              ? 'border-[#9DB38F]/40 text-[#9DB38F]'
                              : 'border-[#262A33] text-[#B5BAC4]'
                        }`}
                      >
                        {WORK_ORDER_STATUS_LABELS[order.status]}
                      </span>
                      {LOCKED_STATUSES.has(order.status) && (
                        <Lock className="h-3.5 w-3.5 text-[#9BA2B0]" aria-label="Ordem encerrada" />
                      )}
                    </div>
                    <p className="text-sm text-[#F4F4F5]">
                      {order.customerName} · {order.vehicleLabel}
                    </p>
                    <p className="text-xs text-[#9BA2B0]">
                      {order.reportedIssue} · Aberta em {formatDateTimeBr(order.createdAt, timezone)}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-base font-semibold text-[#F4F4F5]">
                        {formatCentsToBrl(order.totalCents)}
                      </p>
                      <p className="text-[11px] text-[#9BA2B0]">
                        {order.items.length} item(ns)
                      </p>
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => openOrderDetail(order)}>
                      <Eye className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      Gerenciar
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'vehicles' && (
        <div className="space-y-4">
          {vehicles.length === 0 ? (
            <EmptyState
              title="Nenhum veículo cadastrado"
              description="Cadastre os veículos dos clientes para abrir ordens de serviço com histórico."
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {vehicles.map((veh) => (
                <Card key={veh.id} className="space-y-1">
                  <p className="text-sm font-semibold text-[#F4F4F5]">
                    {veh.brand} {veh.model} {veh.year ? `(${veh.year})` : ''}
                  </p>
                  <p className="text-xs text-[#B5BAC4]">
                    Placa: {veh.plate || 'Não informada'} · Cor: {veh.color || '—'}
                  </p>
                  <p className="text-xs text-[#9BA2B0]">
                    Cliente: {customerNameById.get(veh.customerId) ?? 'Cliente'}
                  </p>
                  {veh.notes && <p className="text-xs text-[#9BA2B0]">{veh.notes}</p>}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal abrir OS */}
      <Modal
        open={openModal}
        onClose={() => setOpenModal(false)}
        title="Abrir ordem de serviço"
      >
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <Select
            label="Cliente"
            value={newCustomerId}
            onChange={(e) => {
              setNewCustomerId(e.target.value);
              setNewVehicleId('');
            }}
            options={[
              { value: '', label: 'Selecione o cliente...' },
              ...customers.map((c) => ({ value: c.id, label: c.fullName })),
            ]}
            required
          />
          <Select
            label="Veículo"
            value={newVehicleId}
            onChange={(e) => setNewVehicleId(e.target.value)}
            options={[
              { value: '', label: 'Selecione o veículo...' },
              ...customerVehicles.map((v) => ({
                value: v.id,
                label: `${v.brand} ${v.model}${v.plate ? ` (${v.plate})` : ''}`,
              })),
            ]}
            required
          />
          <Select
            label="Responsável técnico (opcional)"
            value={newProfessionalId}
            onChange={(e) => setNewProfessionalId(e.target.value)}
            options={[
              { value: '', label: 'Sem responsável definido' },
              ...professionals.map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
          <Input
            label="Problema relatado"
            placeholder="Ex.: Barulho na suspensão dianteira e revisão de freios"
            value={newIssue}
            onChange={(e) => setNewIssue(e.target.value)}
            required
          />
          <Input
            label="Previsão de entrega (opcional)"
            type="datetime-local"
            value={newEta}
            onChange={(e) => setNewEta(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpenModal(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={creatingOrder}>
              Abrir OS
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal detalhes / gerenciamento da OS */}
      <Modal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrderId(null)}
        title={selectedOrder ? `OS #${selectedOrder.orderNumber}` : 'Ordem de serviço'}
      >
        {selectedOrder && (
          <div className="space-y-5">
            <div className="space-y-1 text-xs text-[#B5BAC4]">
              <p className="text-sm font-medium text-[#F4F4F5]">
                {selectedOrder.customerName} · {selectedOrder.vehicleLabel}
              </p>
              <p>Problema relatado: {selectedOrder.reportedIssue}</p>
              <p>Status atual: {WORK_ORDER_STATUS_LABELS[selectedOrder.status]}</p>
            </div>

            {isSelectedLocked && (
              <Alert tone="neutral" title="Ordem encerrada para edição">
                Ordens concluídas, entregues ou canceladas não permitem inclusão ou remoção de itens.
              </Alert>
            )}

            <div className="space-y-2 border-t border-[#262A33] pt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#9BA2B0]">
                Serviços e peças
              </p>
              {selectedOrder.items.length === 0 ? (
                <p className="text-xs text-[#9BA2B0]">Nenhum item lançado ainda.</p>
              ) : (
                <div className="space-y-2">
                  {selectedOrder.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-[#262A33] bg-[#0B0C0F] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#F4F4F5]">
                          {formatQuantityBr(item.quantity)}x {item.description}
                        </p>
                        <p className="text-[#9BA2B0]">
                          {item.itemType === 'part' ? 'Peça / estoque' : 'Serviço'} ·{' '}
                          {formatCentsToBrl(item.unitPriceCents)} un.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-[#F4F4F5]">
                          {formatCentsToBrl(item.lineTotalCents)}
                        </span>
                        {!isSelectedLocked && permissions.canManageWorkOrders && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveItem(item.id)}
                            aria-label={`Remover ${item.description}`}
                            className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-[10px] text-[#9BA2B0] hover:bg-[#191C22] hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-1 pt-2 text-xs">
                <div className="flex justify-between text-[#B5BAC4]">
                  <span>Serviços</span>
                  <span>{formatCentsToBrl(selectedOrder.servicesTotalCents)}</span>
                </div>
                <div className="flex justify-between text-[#B5BAC4]">
                  <span>Peças</span>
                  <span>{formatCentsToBrl(selectedOrder.partsTotalCents)}</span>
                </div>
                <div className="flex justify-between text-sm font-semibold text-[#F4F4F5]">
                  <span>Total da OS</span>
                  <span>{formatCentsToBrl(selectedOrder.totalCents)}</span>
                </div>
              </div>
            </div>

            {!isSelectedLocked && permissions.canManageWorkOrders && (
              <form
                onSubmit={handleAddItem}
                className="space-y-3 border-t border-[#262A33] pt-3"
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-[#9BA2B0]">
                  Adicionar item
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Select
                    label="Tipo"
                    value={addItemType}
                    onChange={(e) => setAddItemType(e.target.value as 'service' | 'part')}
                    options={[
                      { value: 'service', label: 'Serviço' },
                      { value: 'part', label: 'Peça (baixa estoque)' },
                    ]}
                  />
                  <Input
                    label="Quantidade"
                    value={addQty}
                    onChange={(e) => setAddQty(e.target.value)}
                    required
                  />
                </div>
                {addItemType === 'service' ? (
                  <Select
                    label="Serviço"
                    value={addServiceId}
                    onChange={(e) => setAddServiceId(e.target.value)}
                    options={[
                      { value: '', label: 'Selecione um serviço...' },
                      ...services.map((s) => ({
                        value: s.id,
                        label: `${s.name} (${formatCentsToBrl(s.priceCents)})`,
                      })),
                    ]}
                    required
                  />
                ) : (
                  <Select
                    label="Peça / produto"
                    value={addProductId}
                    onChange={(e) => setAddProductId(e.target.value)}
                    options={[
                      { value: '', label: 'Selecione uma peça...' },
                      ...products.map((p) => ({
                        value: p.id,
                        label: `${p.name} (${formatCentsToBrl(p.priceCents)})`,
                      })),
                    ]}
                    required
                  />
                )}
                <Button type="submit" size="sm" variant="secondary" loading={addingItem}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Incluir na ordem
                </Button>
              </form>
            )}

            {permissions.canManageWorkOrders && (
              <form
                onSubmit={handleStatusUpdate}
                className="space-y-3 border-t border-[#262A33] pt-3"
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-[#9BA2B0]">
                  Atualizar andamento e diagnóstico
                </p>
                <Select
                  label="Novo status"
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as WorkOrderStatus)}
                  options={availableStatusOptions}
                />
                <Input
                  label="Diagnóstico técnico"
                  placeholder="Anotações da avaliação e execução..."
                  value={diagnosisNotes}
                  onChange={(e) => setDiagnosisNotes(e.target.value)}
                />
                {(nextStatus === 'completed' || nextStatus === 'delivered') && (
                  <Select
                    label="Forma de pagamento registrada"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    options={PAYMENT_OPTIONS}
                  />
                )}
                {nextStatus === 'canceled' && (
                  <Input
                    label="Motivo do cancelamento"
                    placeholder="Obrigatório para cancelar a ordem"
                    value={statusReason}
                    onChange={(e) => setStatusReason(e.target.value)}
                    required
                  />
                )}
                <Button type="submit" size="sm" loading={updatingStatus}>
                  Salvar atualização
                </Button>
              </form>
            )}
          </div>
        )}
      </Modal>

      {/* Modal cadastrar veículo */}
      <Modal
        open={vehModalOpen}
        onClose={() => setVehModalOpen(false)}
        title="Cadastrar veículo"
      >
        <form onSubmit={handleCreateVehicle} className="space-y-4">
          <Select
            label="Cliente"
            value={vehCustomerId}
            onChange={(e) => setVehCustomerId(e.target.value)}
            options={[
              { value: '', label: 'Selecione o cliente...' },
              ...customers.map((c) => ({ value: c.id, label: c.fullName })),
            ]}
            required
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Marca"
              placeholder="Ex.: Honda"
              value={vehBrand}
              onChange={(e) => setVehBrand(e.target.value)}
              required
            />
            <Input
              label="Modelo"
              placeholder="Ex.: Civic"
              value={vehModel}
              onChange={(e) => setVehModel(e.target.value)}
              required
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="Ano"
              placeholder="2022"
              value={vehYear}
              onChange={(e) => setVehYear(e.target.value)}
            />
            <Input
              label="Placa"
              placeholder="ABC1D23"
              value={vehPlate}
              onChange={(e) => setVehPlate(formatPlate(e.target.value))}
            />
            <Input
              label="Cor"
              placeholder="Prata"
              value={vehColor}
              onChange={(e) => setVehColor(e.target.value)}
            />
          </div>
          <Input
            label="Observações (opcional)"
            value={vehNotes}
            onChange={(e) => setVehNotes(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setVehModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={savingVeh}>
              Salvar veículo
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function WorkOrdersPage() {
  const { supabaseStatus } = useAuth();
  const { activeBusiness, loading, switchVersion } = useActiveBusiness();

  return (
    <AppShell title="Ordens de serviço" breadcrumb="Operação / Oficina">
      <PageMeta
        title="Ordens de serviço | BREVIO"
        description="Gestão de ordens de serviço, veículos, peças com baixa automática e diagnóstico técnico."
        canonicalPath={APP_ROUTES.workOrders}
        noindex={true}
      />

      {!supabaseStatus.configured ? (
        <Alert tone="warning" title="Banco de dados não conectado neste ambiente">
          O módulo de ordens de serviço depende da conexão real com o Supabase e das migrations das Etapas F4 e F5 aplicadas.
        </Alert>
      ) : loading ? (
        <div className="flex min-h-[260px] items-center justify-center">
          <Spinner label="Carregando estabelecimento ativo..." />
        </div>
      ) : !activeBusiness ? (
        <EmptyState
          title="Nenhum estabelecimento ativo"
          description="Selecione ou cadastre um estabelecimento para acessar as ordens de serviço."
        />
      ) : (
        <WorkOrdersWorkspace
          key={`${activeBusiness.id}:${switchVersion}`}
          businessId={activeBusiness.id}
          timezone={activeBusiness.timezone || 'America/Sao_Paulo'}
        />
      )}
    </AppShell>
  );
}
