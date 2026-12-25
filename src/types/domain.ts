export type BusinessRole = 'owner' | 'manager' | 'staff';

export type OperationalCategoryLabel =
  | 'Serviços e agendamentos'
  | 'Comércio'
  | 'Operações'
  | 'Alimentação';

export type SubscriptionStatus =
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'canceled'
  | 'paused';

/**
 * Agrupamento arquitetural exclusivamente interno.
 * Nunca deve ser exibido ao cliente final na interface.
 */
export type InternalSegmentGroup = 'A' | 'B' | 'C' | 'D';

export type SegmentModuleKey =
  | 'barbershop'
  | 'beauty-salon'
  | 'pet-shop'
  | 'car-wash'
  | 'retail'
  | 'workshop'
  | 'food';

export type SegmentSlug =
  | 'barbershop'
  | 'beauty-salon'
  | 'aesthetics-clinic'
  | 'pet-shop'
  | 'car-wash'
  | 'workshop'
  | 'clothing-store'
  | 'shoe-store'
  | 'mini-market'
  | 'restaurant'
  | 'pizzeria'
  | 'snack-bar';

export type SegmentNavPermission = 'canViewReports' | 'canViewAuditLogs';

export interface SegmentNavItem {
  id: string;
  label: string;
  path: string;
  phase: 1 | 4 | 5;
  requiredPermission?: SegmentNavPermission;
}

export interface SegmentDefinition {
  slug: SegmentSlug;
  name: string;
  description: string;
  moduleKey: SegmentModuleKey;
  /** Exclusivamente interno — nunca renderizado para o cliente. */
  internalGroup: InternalSegmentGroup;
  sortOrder: number;
  iconKey:
    | 'scissors'
    | 'sparkles'
    | 'heart-pulse'
    | 'paw'
    | 'droplets'
    | 'wrench'
    | 'shirt'
    | 'footprints'
    | 'shopping-basket'
    | 'utensils'
    | 'flame'
    | 'coffee';
  navigationLabel: string;
  primaryMetricLabel: string;
  secondaryMetricLabel: string;
  navigation: SegmentNavItem[];
}

export interface PlanDefinition {
  code: 'starter' | 'pro' | 'enterprise';
  name: string;
  audienceLabel: string;
  description: string;
  priceMonthlyCents: number;
  maxBusinesses: number;
  maxMembers: number;
  features: string[];
  highlighted?: boolean;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  avatarUrl?: string | null;
}

export interface BusinessSummary {
  id: string;
  ownerId: string;
  segmentSlug: SegmentSlug;
  name: string;
  phone?: string | null;
  email?: string | null;
  city?: string | null;
  state?: string | null;
  role: BusinessRole;
}

export interface BusinessRecord {
  id: string;
  ownerId: string;
  segmentId: string;
  segmentSlug: SegmentSlug;
  segmentName: string;
  moduleKey: SegmentModuleKey;
  name: string;
  description: string | null;
  legalName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  timezone: string;
  isActive: boolean;
  membershipId: string;
  role: BusinessRole;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBusinessInput {
  name: string;
  segmentSlug: SegmentSlug | '';
  description?: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  timezone?: string;
}

export interface UpdateBusinessInput {
  name: string;
  segmentSlug?: SegmentSlug;
  description?: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  timezone?: string;
}

export interface BusinessMemberRecord {
  membershipId: string;
  businessId: string;
  userId: string;
  role: BusinessRole;
  isActive: boolean;
  fullName: string;
  email: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CustomerStatusFilter = 'active' | 'archived' | 'all';

export interface CustomerRecord {
  id: string;
  businessId: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  isActive: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerFormInput {
  fullName: string;
  phone?: string;
  email?: string;
  notes?: string;
}

export interface CustomerListResult {
  items: CustomerRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export type CatalogStatusFilter = 'active' | 'inactive' | 'all';
export type CatalogCategoryScope = 'service' | 'product' | 'both';
export type StockFilter = 'all' | 'tracked' | 'low' | 'out';
export type StockMovementType = 'in' | 'out' | 'adjustment';

export interface CatalogCategoryRecord {
  id: string;
  businessId: string;
  name: string;
  description: string | null;
  scope: CatalogCategoryScope;
  isActive: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CatalogCategoryFormInput {
  name: string;
  description?: string;
  scope: CatalogCategoryScope;
}

export interface CatalogCategoryListResult {
  items: CatalogCategoryRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface ServiceRecord {
  id: string;
  businessId: string;
  categoryId: string | null;
  categoryName: string | null;
  name: string;
  description: string | null;
  durationMinutes: number | null;
  priceCents: number;
  isActive: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceFormInput {
  name: string;
  description?: string;
  categoryId?: string;
  price: string;
  durationMinutes?: string;
}

export interface ServiceListResult {
  items: ServiceRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface ProductRecord {
  id: string;
  businessId: string;
  categoryId: string | null;
  categoryName: string | null;
  sku: string | null;
  barcode: string | null;
  name: string;
  description: string | null;
  priceCents: number;
  costCents: number | null;
  trackInventory: boolean;
  stockQuantity: number;
  minStockQuantity: number;
  isActive: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProductFormInput {
  name: string;
  description?: string;
  categoryId?: string;
  sku?: string;
  barcode?: string;
  price: string;
  cost?: string;
  trackInventory: boolean;
  minStockQuantity?: string;
  initialStock?: string;
}

export interface ProductListResult {
  items: ProductRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface InventoryMovementRecord {
  id: string;
  businessId: string;
  productId: string;
  productName: string;
  productSku: string | null;
  movementType: StockMovementType;
  quantity: number;
  previousBalance: number;
  newBalance: number;
  reason: string;
  createdBy: string | null;
  responsibleName: string;
  createdAt: string;
  wasDuplicate?: boolean;
}

export interface RecordInventoryMovementInput {
  productId: string;
  movementType: StockMovementType;
  quantity: string;
  reason: string;
  idempotencyKey: string;
}

export interface InventoryMovementListResult {
  items: InventoryMovementRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export const CATEGORY_SCOPE_LABELS: Record<CatalogCategoryScope, string> = {
  service: 'Serviços',
  product: 'Produtos',
  both: 'Serviços e produtos',
};

export const STOCK_MOVEMENT_TYPE_LABELS: Record<StockMovementType, string> = {
  in: 'Entrada',
  out: 'Saída',
  adjustment: 'Ajuste',
};

export const BUSINESS_ROLE_LABELS: Record<BusinessRole, string> = {
  owner: 'Proprietário',
  manager: 'Gerente',
  staff: 'Funcionário',
};

// ============================================================================
// ETAPAS F4 E F5 — DASHBOARDS REAIS E MÓDULOS OPERACIONAIS
// ============================================================================

export type PaymentMethod = 'cash' | 'pix' | 'debit_card' | 'credit_card' | 'other';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Dinheiro',
  pix: 'Pix',
  debit_card: 'Cartão de débito',
  credit_card: 'Cartão de crédito',
  other: 'Outro',
};

export type AppointmentStatus =
  | 'scheduled'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'canceled'
  | 'no_show';

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  scheduled: 'Agendado',
  confirmed: 'Confirmado',
  in_progress: 'Em atendimento',
  completed: 'Concluído',
  canceled: 'Cancelado',
  no_show: 'Não compareceu',
};

export type SaleStatus = 'completed' | 'canceled';

export const SALE_STATUS_LABELS: Record<SaleStatus, string> = {
  completed: 'Concluída',
  canceled: 'Cancelada',
};

export type WorkOrderStatus =
  | 'open'
  | 'evaluating'
  | 'awaiting_approval'
  | 'awaiting_parts'
  | 'in_progress'
  | 'completed'
  | 'delivered'
  | 'canceled';

export const WORK_ORDER_STATUS_LABELS: Record<WorkOrderStatus, string> = {
  open: 'Aberta',
  evaluating: 'Em avaliação',
  awaiting_approval: 'Aguardando aprovação',
  awaiting_parts: 'Aguardando peças',
  in_progress: 'Em execução',
  completed: 'Concluída',
  delivered: 'Entregue',
  canceled: 'Cancelada',
};

export type FoodOrderStatus =
  | 'received'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'out_for_delivery'
  | 'completed'
  | 'canceled';

export const FOOD_ORDER_STATUS_LABELS: Record<FoodOrderStatus, string> = {
  received: 'Recebido',
  confirmed: 'Confirmado',
  preparing: 'Em preparação',
  ready: 'Pronto',
  out_for_delivery: 'Saiu para entrega',
  completed: 'Concluído',
  canceled: 'Cancelado',
};

export type FoodOrderMode = 'dine_in' | 'pickup' | 'delivery';

export const FOOD_ORDER_MODE_LABELS: Record<FoodOrderMode, string> = {
  dine_in: 'Consumo no local',
  pickup: 'Retirada',
  delivery: 'Entrega',
};

export type DiningTableStatus = 'available' | 'occupied' | 'reserved';

export const DINING_TABLE_STATUS_LABELS: Record<DiningTableStatus, string> = {
  available: 'Disponível',
  occupied: 'Ocupada',
  reserved: 'Reservada',
};

export type ProductModifierType = 'size' | 'flavor' | 'crust' | 'addon' | 'combo';

export const PRODUCT_MODIFIER_TYPE_LABELS: Record<ProductModifierType, string> = {
  size: 'Tamanho',
  flavor: 'Sabor',
  crust: 'Borda',
  addon: 'Adicional',
  combo: 'Combo',
};

export const DAY_OF_WEEK_LABELS = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
] as const;

export type DashboardPeriodPreset =
  | 'today'
  | 'last7'
  | 'last30'
  | 'thisMonth'
  | 'prevMonth'
  | 'custom';

export interface DashboardRankingItem {
  name: string;
  quantity: number;
  revenueCents: number;
}

export interface DashboardDailyRevenue {
  date: string;
  revenueCents: number;
  expensesCents: number;
}

export interface DashboardActivityItem {
  id: string;
  action: string;
  entityType: string;
  createdAt: string;
}

export interface DashboardSummary {
  segmentSlug: string;
  timezone: string;
  period: { startDate: string; endDate: string };
  counts: {
    activeCustomers: number;
    activeServices: number;
    activeProducts: number;
    trackedProducts: number;
    lowStockProducts: number;
    outOfStockProducts: number;
  };
  financial: {
    revenueCents: number;
    expensesCents: number;
    netCents: number;
    transactionCount: number;
  };
  revenueByDay: DashboardDailyRevenue[];
  inventoryMovements: {
    inCount: number;
    outCount: number;
    adjustmentCount: number;
  };
  appointments: {
    total: number;
    todayCount: number;
    scheduled: number;
    confirmed: number;
    inProgress: number;
    completed: number;
    canceled: number;
    noShow: number;
    vehiclesServed: number;
    revenueCents: number;
    topServices: DashboardRankingItem[];
  };
  sales: {
    count: number;
    canceledCount: number;
    revenueCents: number;
    itemsSold: number;
    topProducts: DashboardRankingItem[];
    topCategories: DashboardRankingItem[];
  };
  workOrders: {
    openCount: number;
    evaluatingCount: number;
    awaitingApprovalCount: number;
    awaitingPartsCount: number;
    inProgressCount: number;
    completedCount: number;
    deliveredCount: number;
    canceledCount: number;
    vehiclesInService: number;
    partsUsedQty: number;
    revenueCents: number;
  };
  foodOrders: {
    total: number;
    receivedCount: number;
    confirmedCount: number;
    preparingCount: number;
    readyCount: number;
    outForDeliveryCount: number;
    completedCount: number;
    canceledCount: number;
    revenueCents: number;
    occupiedTables: number;
    totalTables: number;
    topProducts: DashboardRankingItem[];
    topModifiers: DashboardRankingItem[];
  };
  recentActivities: DashboardActivityItem[];
}

export interface BusinessHourRecord {
  id?: string;
  businessId: string;
  dayOfWeek: number;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
  breakStart: string | null;
  breakEnd: string | null;
}

export interface UnavailableDateRecord {
  id: string;
  businessId: string;
  unavailableDate: string;
  reason: string;
}

export interface ProfessionalRecord {
  id: string;
  businessId: string;
  name: string;
  roleLabel: string | null;
  isActive: boolean;
}

export interface CustomerPetRecord {
  id: string;
  businessId: string;
  customerId: string;
  customerName?: string;
  name: string;
  species: string;
  breed: string | null;
  sizeLabel: string | null;
  notes: string | null;
  isActive: boolean;
}

export interface CustomerVehicleRecord {
  id: string;
  businessId: string;
  customerId: string;
  customerName?: string;
  brand: string;
  model: string;
  year: number | null;
  plate: string | null;
  color: string | null;
  notes: string | null;
  isActive: boolean;
}

export interface AppointmentItemRecord {
  id: string;
  serviceId: string;
  serviceName: string;
  durationMinutes: number;
  priceCents: number;
}

export interface AppointmentRecord {
  id: string;
  businessId: string;
  customerId: string;
  customerName: string;
  professionalId: string;
  professionalName: string;
  petId: string | null;
  petName: string | null;
  vehicleId: string | null;
  vehicleLabel: string | null;
  status: AppointmentStatus;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  totalCents: number;
  queueNumber: number | null;
  notes: string | null;
  paymentMethod: PaymentMethod | null;
  canceledReason: string | null;
  items: AppointmentItemRecord[];
  createdAt: string;
}

export interface ProductVariantRecord {
  id: string;
  businessId: string;
  productId: string;
  productName?: string;
  label: string;
  size: string | null;
  color: string | null;
  model: string | null;
  sku: string | null;
  barcode: string | null;
  priceOverrideCents: number | null;
  stockQuantity: number;
  minStockQuantity: number;
  isActive: boolean;
}

export interface SaleItemRecord {
  id: string;
  productId: string;
  variantId: string | null;
  productName: string;
  variantLabel: string | null;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
}

export interface SaleRecord {
  id: string;
  businessId: string;
  saleNumber: number;
  customerId: string | null;
  customerName: string | null;
  status: SaleStatus;
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  paymentMethod: PaymentMethod;
  notes: string | null;
  canceledReason: string | null;
  canceledAt: string | null;
  items: SaleItemRecord[];
  createdAt: string;
}

export interface WorkOrderItemRecord {
  id: string;
  itemType: 'service' | 'part';
  serviceId: string | null;
  productId: string | null;
  description: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
  stockDeducted: boolean;
}

export interface WorkOrderRecord {
  id: string;
  businessId: string;
  orderNumber: number;
  customerId: string;
  customerName: string;
  vehicleId: string;
  vehicleLabel: string;
  professionalId: string | null;
  professionalName: string | null;
  status: WorkOrderStatus;
  reportedIssue: string;
  diagnosisNotes: string | null;
  estimatedDeliveryAt: string | null;
  servicesTotalCents: number;
  partsTotalCents: number;
  discountCents: number;
  totalCents: number;
  paymentMethod: PaymentMethod | null;
  canceledReason: string | null;
  items: WorkOrderItemRecord[];
  createdAt: string;
}

export interface DiningTableRecord {
  id: string;
  businessId: string;
  label: string;
  capacity: number;
  status: DiningTableStatus;
  isActive: boolean;
}

export interface ProductModifierRecord {
  id: string;
  businessId: string;
  productId: string | null;
  modifierType: ProductModifierType;
  name: string;
  priceCents: number;
  isActive: boolean;
}

export interface FoodOrderModifierSnapshot {
  id: string;
  name: string;
  type: ProductModifierType;
  priceCents: number;
}

export interface FoodOrderItemRecord {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPriceCents: number;
  modifiers: FoodOrderModifierSnapshot[];
  modifiersTotalCents: number;
  lineTotalCents: number;
  notes: string | null;
}

export interface FoodOrderRecord {
  id: string;
  businessId: string;
  orderNumber: number;
  mode: FoodOrderMode;
  status: FoodOrderStatus;
  customerId: string | null;
  customerName: string | null;
  tableId: string | null;
  tableLabel: string | null;
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  paymentMethod: PaymentMethod | null;
  notes: string | null;
  startedPreparingAt: string | null;
  readyAt: string | null;
  completedAt: string | null;
  canceledReason: string | null;
  items: FoodOrderItemRecord[];
  createdAt: string;
}

// ============================================================================
// ETAPA F6 — RELATÓRIOS, ALERTAS OPERACIONAIS E AUDITORIA
// ============================================================================

export type ReportKey =
  | 'operations_summary'
  | 'customers'
  | 'services'
  | 'products'
  | 'sales'
  | 'inventory'
  | 'financial'
  | 'movements'
  | 'activities'
  | 'cancellations'
  | 'segment_appointments'
  | 'segment_work_orders'
  | 'segment_food_orders';

export type ReportFilterKey =
  | 'status'
  | 'category'
  | 'product'
  | 'service'
  | 'customer'
  | 'professional'
  | 'paymentMethod';

export interface ReportFilterValues {
  status?: string;
  categoryId?: string;
  productId?: string;
  serviceId?: string;
  customerId?: string;
  professionalId?: string;
  paymentMethod?: string;
}

export interface ReportRow {
  id: string;
  name: string;
  detail?: string | null;
  category?: string | null;
  status?: string | null;
  paymentMethod?: string | null;
  actorName?: string | null;
  quantity?: number | null;
  minQuantity?: number | null;
  outQty?: number | null;
  operationsCount?: number | null;
  valueCents?: number | null;
  date?: string | null;
}

export interface ReportSeriesPoint {
  date: string;
  valueCents: number;
  secondaryCents?: number;
}

export interface ReportBreakdownItem {
  label: string;
  count: number;
  valueCents: number;
}

export interface ReportPayload {
  reportKey: ReportKey;
  segmentSlug: SegmentSlug;
  timezone: string;
  period: { startDate: string; endDate: string; days: number };
  comparisonPeriod: { startDate: string; endDate: string; days: number };
  formulaNotes: string[];
  summary: Record<string, number | null>;
  comparison: {
    previousRevenueCents?: number;
    previousOperations?: number;
    revenueDeltaPercent?: number | null;
  };
  series: ReportSeriesPoint[];
  breakdowns: ReportBreakdownItem[];
  rows: ReportRow[];
  totalRows: number;
  limit: number;
  offset: number;
  generatedAt: string;
}

export interface OperationalAlertItem {
  id: string;
  severity: 'danger' | 'warning' | 'neutral';
  category: 'inventory' | 'appointments' | 'work_orders' | 'food_orders';
  title: string;
  description: string;
  count: number;
  actionPath: string;
}

export interface OperationalAlertsPayload {
  generatedAt: string;
  timezone: string;
  alerts: OperationalAlertItem[];
}

export interface AuditLogEntry {
  id: string;
  businessId: string;
  actorId: string | null;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AuditLogListResult {
  items: AuditLogEntry[];
  totalCount: number;
  page: number;
  pageSize: number;
}
