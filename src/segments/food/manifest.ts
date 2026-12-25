import type { SegmentDefinition } from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';

export const RESTAURANT_MANIFEST: SegmentDefinition = {
  slug: 'restaurant',
  name: 'Restaurantes',
  description: 'Mesas, comandas, fluxo de cozinha e indicadores operacionais do salão.',
  moduleKey: 'food',
  internalGroup: 'D',
  sortOrder: 10,
  iconKey: 'utensils',
  navigationLabel: 'Restaurante',
  primaryMetricLabel: 'Mesas abertas',
  secondaryMetricLabel: 'Pedidos em preparo',
  navigation: [
    { id: 'overview', label: 'Visão geral', path: APP_ROUTES.dashboard, phase: 1 },
    { id: 'orders', label: 'Pedidos e cozinha', path: APP_ROUTES.foodOrders, phase: 5 },
    { id: 'tables', label: 'Mesas e salão', path: `${APP_ROUTES.foodOrders}?tab=tables`, phase: 5 },
    { id: 'menu', label: 'Cardápio', path: APP_ROUTES.products, phase: 5 },
    { id: 'customers', label: 'Clientes', path: APP_ROUTES.customers, phase: 5 },
    {
      id: 'reports',
      label: 'Relatórios',
      path: APP_ROUTES.reports,
      phase: 5,
      requiredPermission: 'canViewReports',
    },
  ],
};

export const PIZZERIA_MANIFEST: SegmentDefinition = {
  slug: 'pizzeria',
  name: 'Pizzarias',
  description: 'Pedidos para salão e entrega, cardápio modular e tempo de preparo.',
  moduleKey: 'food',
  internalGroup: 'D',
  sortOrder: 11,
  iconKey: 'flame',
  navigationLabel: 'Pizzaria',
  primaryMetricLabel: 'Pedidos ativos',
  secondaryMetricLabel: 'Entregas em rota',
  navigation: [
    { id: 'overview', label: 'Visão geral', path: APP_ROUTES.dashboard, phase: 1 },
    { id: 'orders', label: 'Pedidos e cozinha', path: APP_ROUTES.foodOrders, phase: 5 },
    {
      id: 'modifiers',
      label: 'Sabores e bordas',
      path: `${APP_ROUTES.foodOrders}?tab=modifiers`,
      phase: 5,
    },
    { id: 'menu', label: 'Cardápio', path: APP_ROUTES.products, phase: 5 },
    { id: 'customers', label: 'Clientes', path: APP_ROUTES.customers, phase: 5 },
    {
      id: 'reports',
      label: 'Relatórios',
      path: APP_ROUTES.reports,
      phase: 5,
      requiredPermission: 'canViewReports',
    },
  ],
};

export const SNACK_BAR_MANIFEST: SegmentDefinition = {
  slug: 'snack-bar',
  name: 'Lanchonetes',
  description: 'Atendimento ágil de balcão, combos, adicionais e resumo diário.',
  moduleKey: 'food',
  internalGroup: 'D',
  sortOrder: 12,
  iconKey: 'coffee',
  navigationLabel: 'Lanchonete',
  primaryMetricLabel: 'Senhas em preparo',
  secondaryMetricLabel: 'Combos vendidos',
  navigation: [
    { id: 'overview', label: 'Visão geral', path: APP_ROUTES.dashboard, phase: 1 },
    { id: 'orders', label: 'Balcão e pedidos', path: APP_ROUTES.foodOrders, phase: 5 },
    { id: 'menu', label: 'Cardápio e combos', path: APP_ROUTES.products, phase: 5 },
    { id: 'customers', label: 'Clientes', path: APP_ROUTES.customers, phase: 5 },
    {
      id: 'reports',
      label: 'Relatórios',
      path: APP_ROUTES.reports,
      phase: 5,
      requiredPermission: 'canViewReports',
    },
  ],
};
