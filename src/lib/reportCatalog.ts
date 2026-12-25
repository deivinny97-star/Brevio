import { getSegmentOperationalModule } from '@/src/lib/operationsValidation';
import type { ReportFilterKey, ReportKey, SegmentSlug } from '@/src/types/domain';

export interface ReportStatusOption {
  value: string;
  label: string;
}

export interface ReportColumnVisibility {
  detail?: string;
  category?: boolean;
  status?: boolean;
  paymentMethod?: boolean;
  actorName?: boolean;
  quantity?: string;
  minQuantity?: string;
  outQty?: boolean;
  operationsCount?: boolean;
  valueCents?: string;
  date?: boolean;
}

export interface ReportDefinition {
  key: ReportKey;
  label: string;
  description: string;
  group: 'geral' | 'segmento' | 'auditoria';
  filters: ReportFilterKey[];
  statusOptions?: ReportStatusOption[];
  supportsComparison?: boolean;
  valueHeader?: string;
  columns: ReportColumnVisibility;
}

export const PAYMENT_METHOD_FILTER_OPTIONS: ReportStatusOption[] = [
  { value: 'cash', label: 'Dinheiro' },
  { value: 'pix', label: 'PIX' },
  { value: 'debit', label: 'Débito' },
  { value: 'credit', label: 'Crédito' },
  { value: 'transfer', label: 'Transferência' },
  { value: 'other', label: 'Outro' },
];

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'Dinheiro',
  pix: 'PIX',
  debit: 'Débito',
  credit: 'Crédito',
  transfer: 'Transferência',
  other: 'Outro',
};

export const STATUS_LABELS: Record<string, string> = {
  income: 'Entrada',
  expense: 'Saída',
  in: 'Entrada',
  out: 'Saída',
  adjustment: 'Ajuste',
  scheduled: 'Agendado',
  confirmed: 'Confirmado',
  in_progress: 'Em andamento',
  completed: 'Concluído',
  canceled: 'Cancelado',
  no_show: 'Não compareceu',
  open: 'Aberta',
  waiting_approval: 'Aguardando aprovação',
  approved: 'Aprovada',
  waiting_parts: 'Aguardando peças',
  delivered: 'Entregue',
  received: 'Recebido',
  preparing: 'Em preparo',
  ready: 'Pronto',
  out_for_delivery: 'Saiu para entrega',
  Ativo: 'Ativo',
  Arquivado: 'Arquivado',
  Normal: 'Normal',
  Baixo: 'Baixo',
  Zerado: 'Zerado',
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  business_created: 'Estabelecimento criado',
  business_sensitive_update: 'Dados sensíveis atualizados',
  member_added: 'Membro adicionado',
  member_updated: 'Papel de membro atualizado',
  customer_archived: 'Cliente arquivado',
  customer_reactivated: 'Cliente reativado',
  category_deactivated: 'Categoria desativada',
  service_price_updated: 'Preço de serviço atualizado',
  product_price_updated: 'Preço de produto atualizado',
  variant_price_updated: 'Preço de variação atualizado',
  variant_deactivated: 'Variação desativada',
  variant_reactivated: 'Variação reativada',
  modifier_price_updated: 'Preço de adicional/sabor atualizado',
  modifier_deactivated: 'Adicional/sabor desativado',
  modifier_reactivated: 'Adicional/sabor reativado',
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
  report_exported: 'Relatório exportado',
};

export const AUDIT_ENTITY_LABELS: Record<string, string> = {
  businesses: 'Estabelecimento',
  business_members: 'Equipe',
  customers: 'Clientes',
  catalog_categories: 'Categorias',
  services: 'Serviços',
  products: 'Produtos',
  product_variants: 'Variações',
  product_modifiers: 'Adicionais e sabores',
  inventory_movements: 'Estoque',
  appointments: 'Agendamentos',
  sales: 'Vendas',
  work_orders: 'Ordens de serviço',
  food_orders: 'Pedidos',
  reports: 'Relatórios',
};

export const SUMMARY_METRIC_LABELS: Record<
  string,
  { label: string; format: 'currency' | 'number' | 'decimal' | 'hours' | 'minutes' }
> = {
  recordedRevenueCents: { label: 'Receita registrada', format: 'currency' },
  recordedIncomeCents: { label: 'Entradas registradas', format: 'currency' },
  recordedExpensesCents: { label: 'Saídas registradas', format: 'currency' },
  netRecordedCents: { label: 'Saldo registrado', format: 'currency' },
  netRegisteredCents: { label: 'Saldo registrado', format: 'currency' },
  canceledSalesValueCents: { label: 'Vendas canceladas (valor)', format: 'currency' },
  canceledValueCents: { label: 'Valor cancelado', format: 'currency' },
  averageTicketCents: { label: 'Ticket médio', format: 'currency' },
  completedOperations: { label: 'Operações concluídas', format: 'number' },
  cancellationsCount: { label: 'Cancelamentos', format: 'number' },
  totalCustomers: { label: 'Total de clientes', format: 'number' },
  activeCustomers: { label: 'Clientes ativos', format: 'number' },
  archivedCustomers: { label: 'Clientes arquivados', format: 'number' },
  newInPeriod: { label: 'Novos no período', format: 'number' },
  servicesPerformed: { label: 'Serviços realizados', format: 'number' },
  distinctServices: { label: 'Serviços distintos', format: 'number' },
  unitsSoldOrUsed: { label: 'Unidades vendidas/usadas', format: 'decimal' },
  distinctProducts: { label: 'Produtos distintos', format: 'number' },
  completedSales: { label: 'Vendas concluídas', format: 'number' },
  canceledSales: { label: 'Vendas canceladas', format: 'number' },
  trackedProducts: { label: 'Produtos monitorados', format: 'number' },
  lowStockProducts: { label: 'Estoque baixo', format: 'number' },
  outOfStockProducts: { label: 'Estoque zerado', format: 'number' },
  totalStockUnits: { label: 'Saldo total em unidades', format: 'decimal' },
  inCount: { label: 'Entradas', format: 'number' },
  outCount: { label: 'Saídas', format: 'number' },
  adjustmentCount: { label: 'Ajustes', format: 'number' },
  totalMovements: { label: 'Movimentações', format: 'number' },
  totalEvents: { label: 'Eventos registrados', format: 'number' },
  totalAppointments: { label: 'Agendamentos', format: 'number' },
  completedAppointments: { label: 'Concluídos', format: 'number' },
  canceledOrNoShow: { label: 'Cancelados / Faltas', format: 'number' },
  totalOrders: { label: 'Total de registros', format: 'number' },
  completedOrders: { label: 'Concluídos', format: 'number' },
  canceledOrders: { label: 'Cancelados', format: 'number' },
  avgExecutionHours: { label: 'Tempo médio de execução', format: 'hours' },
  avgPrepMinutes: { label: 'Tempo médio de preparo', format: 'minutes' },
};

const SHARED_REPORTS: Record<Exclude<ReportKey, 'segment_appointments' | 'segment_work_orders' | 'segment_food_orders'>, ReportDefinition> = {
  operations_summary: {
    key: 'operations_summary',
    label: 'Resumo operacional',
    description: 'Entradas, saídas registradas, ticket médio, cancelamentos e evolução diária.',
    group: 'geral',
    filters: [],
    supportsComparison: true,
    columns: { date: true },
  },
  financial: {
    key: 'financial',
    label: 'Financeiro registrado',
    description: 'Movimentações de entrada e saída registradas em public.transactions (sem lucro contábil).',
    group: 'geral',
    filters: ['customer'],
    columns: { detail: 'Cliente', status: true, valueCents: 'Valor', date: true },
  },
  customers: {
    key: 'customers',
    label: 'Clientes',
    description: 'Volume de operações e faturamento por cliente (com minimização de dados pessoais).',
    group: 'geral',
    filters: ['customer'],
    columns: { status: true, operationsCount: true, valueCents: 'Valor concluído', date: true },
  },
  services: {
    key: 'services',
    label: 'Serviços',
    description: 'Desempenho por serviço concluído em agendamentos ou ordens de serviço.',
    group: 'geral',
    filters: ['category', 'service', 'professional', 'customer'],
    columns: { category: true, quantity: 'Quantidade', valueCents: 'Receita registrada' },
  },
  products: {
    key: 'products',
    label: 'Produtos',
    description: 'Produtos mais vendidos ou aplicados em ordens de serviço e variações.',
    group: 'geral',
    filters: ['category', 'product', 'customer', 'paymentMethod'],
    columns: { detail: 'Variação', category: true, quantity: 'Quantidade', valueCents: 'Receita registrada' },
  },
  sales: {
    key: 'sales',
    label: 'Vendas e PDV',
    description: 'Histórico detalhado de vendas concluídas e canceladas com comparação de período.',
    group: 'geral',
    filters: ['status', 'customer', 'paymentMethod'],
    statusOptions: [
      { value: 'completed', label: 'Concluída' },
      { value: 'canceled', label: 'Cancelada' },
    ],
    supportsComparison: true,
    columns: { detail: 'Cliente', status: true, paymentMethod: true, valueCents: 'Total', date: true },
  },
  inventory: {
    key: 'inventory',
    label: 'Estoque',
    description: 'Saldo atual, estoque mínimo, saídas no período e produtos zerados ou em atenção.',
    group: 'geral',
    filters: ['category', 'product'],
    columns: { category: true, quantity: 'Saldo atual', minQuantity: 'Mínimo', outQty: true, status: true, valueCents: 'Preço unitário' },
  },
  movements: {
    key: 'movements',
    label: 'Movimentações de estoque',
    description: 'Histórico auditável de entradas, saídas e ajustes manuais de saldo.',
    group: 'auditoria',
    filters: ['status', 'product'],
    statusOptions: [
      { value: 'in', label: 'Entrada' },
      { value: 'out', label: 'Saída' },
      { value: 'adjustment', label: 'Ajuste' },
    ],
    columns: { detail: 'Motivo', status: true, quantity: 'Qtd.', minQuantity: 'Novo saldo', actorName: true, date: true },
  },
  cancellations: {
    key: 'cancellations',
    label: 'Cancelamentos',
    description: 'Vendas, agendamentos, ordens e pedidos cancelados ou com não comparecimento.',
    group: 'auditoria',
    filters: [],
    columns: { detail: 'Motivo', status: true, valueCents: 'Valor cancelado', date: true },
  },
  activities: {
    key: 'activities',
    label: 'Atividades e auditoria',
    description: 'Eventos administrativos e alterações sensíveis registradas na trilha imutável.',
    group: 'auditoria',
    filters: ['status'],
    statusOptions: Object.entries(AUDIT_ACTION_LABELS).map(([value, label]) => ({ value, label })),
    columns: { detail: 'Entidade', actorName: true, date: true },
  },
};

function buildSegmentAppointmentsReport(segmentSlug?: SegmentSlug | null): ReportDefinition {
  const isCarWash = segmentSlug === 'car-wash';
  return {
    key: 'segment_appointments',
    label: isCarWash ? 'Fila e atendimentos' : 'Agenda e profissionais',
    description: isCarWash
      ? 'Atendimentos agendados e em fila, status e receita concluída por operador.'
      : 'Atendimentos por profissional, conclusões, cancelamentos e faltas (sem dados clínicos).',
    group: 'segmento',
    filters: ['status', 'professional', 'customer', 'paymentMethod'],
    statusOptions: [
      { value: 'scheduled', label: 'Agendado' },
      { value: 'confirmed', label: 'Confirmado' },
      { value: 'in_progress', label: 'Em andamento' },
      { value: 'completed', label: 'Concluído' },
      { value: 'canceled', label: 'Cancelado' },
      { value: 'no_show', label: 'Não compareceu' },
    ],
    columns: { detail: 'Profissional', status: true, paymentMethod: true, valueCents: 'Valor', date: true },
  };
}

const SEGMENT_WORK_ORDERS_REPORT: ReportDefinition = {
  key: 'segment_work_orders',
  label: 'Ordens de serviço',
  description: 'Aberturas, entregas, cancelamentos e tempo médio de execução das ordens.',
  group: 'segmento',
  filters: ['status', 'professional', 'customer'],
  statusOptions: [
    { value: 'open', label: 'Aberta' },
    { value: 'waiting_approval', label: 'Aguardando aprovação' },
    { value: 'approved', label: 'Aprovada' },
    { value: 'in_progress', label: 'Em execução' },
    { value: 'waiting_parts', label: 'Aguardando peças' },
    { value: 'completed', label: 'Concluída' },
    { value: 'delivered', label: 'Entregue' },
    { value: 'canceled', label: 'Cancelada' },
  ],
  columns: { detail: 'Cliente', status: true, paymentMethod: true, valueCents: 'Total', date: true },
};

const SEGMENT_FOOD_ORDERS_REPORT: ReportDefinition = {
  key: 'segment_food_orders',
  label: 'Pedidos e preparo',
  description: 'Desempenho por modalidade, complementos/sabores e tempo médio de preparo.',
  group: 'segmento',
  filters: ['status', 'customer', 'paymentMethod'],
  statusOptions: [
    { value: 'received', label: 'Recebido' },
    { value: 'confirmed', label: 'Confirmado' },
    { value: 'preparing', label: 'Em preparo' },
    { value: 'ready', label: 'Pronto' },
    { value: 'out_for_delivery', label: 'Saiu para entrega' },
    { value: 'completed', label: 'Concluído' },
    { value: 'canceled', label: 'Cancelado' },
  ],
  columns: { detail: 'Modalidade', status: true, paymentMethod: true, valueCents: 'Total', date: true },
};

/**
 * Retorna exclusivamente os relatórios relevantes para o segmento ativo,
 * evitando telas poluídas com relatórios sem uso operacional para aquele negócio.
 */
export function getReportsForSegment(segmentSlug: SegmentSlug | null | undefined): ReportDefinition[] {
  const primary = getSegmentOperationalModule(segmentSlug);

  if (primary === 'appointments') {
    return [
      SHARED_REPORTS.operations_summary,
      buildSegmentAppointmentsReport(segmentSlug),
      SHARED_REPORTS.services,
      SHARED_REPORTS.products,
      SHARED_REPORTS.customers,
      SHARED_REPORTS.financial,
      SHARED_REPORTS.inventory,
      SHARED_REPORTS.movements,
      SHARED_REPORTS.cancellations,
      SHARED_REPORTS.activities,
    ];
  }

  if (primary === 'workOrders') {
    return [
      SHARED_REPORTS.operations_summary,
      SEGMENT_WORK_ORDERS_REPORT,
      SHARED_REPORTS.services,
      SHARED_REPORTS.products,
      SHARED_REPORTS.customers,
      SHARED_REPORTS.financial,
      SHARED_REPORTS.inventory,
      SHARED_REPORTS.movements,
      SHARED_REPORTS.cancellations,
      SHARED_REPORTS.activities,
    ];
  }

  if (primary === 'foodOrders') {
    return [
      SHARED_REPORTS.operations_summary,
      SEGMENT_FOOD_ORDERS_REPORT,
      SHARED_REPORTS.products,
      SHARED_REPORTS.customers,
      SHARED_REPORTS.financial,
      SHARED_REPORTS.inventory,
      SHARED_REPORTS.movements,
      SHARED_REPORTS.cancellations,
      SHARED_REPORTS.activities,
    ];
  }

  // Comércio (clothing-store, shoe-store, mini-market)
  return [
    SHARED_REPORTS.operations_summary,
    SHARED_REPORTS.sales,
    SHARED_REPORTS.products,
    SHARED_REPORTS.customers,
    SHARED_REPORTS.financial,
    SHARED_REPORTS.inventory,
    SHARED_REPORTS.movements,
    SHARED_REPORTS.cancellations,
    SHARED_REPORTS.activities,
  ];
}

export function getReportDefinition(
  segmentSlug: SegmentSlug | null | undefined,
  reportKey: ReportKey
): ReportDefinition {
  const list = getReportsForSegment(segmentSlug);
  return list.find((item) => item.key === reportKey) ?? list[0];
}
