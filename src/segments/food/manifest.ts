import type { SegmentDefinition } from '@/src/types/domain';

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
    { id: 'overview', label: 'Visão geral', path: '/painel', phase: 1 },
    { id: 'tables', label: 'Mesas e comandas', path: '/painel/mesas', phase: 5 },
    { id: 'menu', label: 'Cardápio', path: '/painel/produtos', phase: 5 },
    { id: 'customers', label: 'Clientes', path: '/painel/clientes', phase: 5 },
    { id: 'reports', label: 'Relatórios', path: '/painel/relatorios', phase: 5 },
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
    { id: 'overview', label: 'Visão geral', path: '/painel', phase: 1 },
    { id: 'orders', label: 'Pedidos', path: '/painel/pedidos', phase: 5 },
    { id: 'menu', label: 'Sabores e bordas', path: '/painel/produtos', phase: 5 },
    { id: 'customers', label: 'Clientes', path: '/painel/clientes', phase: 5 },
    { id: 'reports', label: 'Relatórios', path: '/painel/relatorios', phase: 5 },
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
    { id: 'overview', label: 'Visão geral', path: '/painel', phase: 1 },
    { id: 'orders', label: 'Balcão e pedidos', path: '/painel/pedidos', phase: 5 },
    { id: 'menu', label: 'Cardápio e combos', path: '/painel/produtos', phase: 5 },
    { id: 'customers', label: 'Clientes', path: '/painel/clientes', phase: 5 },
    { id: 'reports', label: 'Relatórios', path: '/painel/relatorios', phase: 5 },
  ],
};
