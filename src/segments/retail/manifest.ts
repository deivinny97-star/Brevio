import type { SegmentDefinition } from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';

export const CLOTHING_STORE_MANIFEST: SegmentDefinition = {
  slug: 'clothing-store',
  name: 'Lojas de roupas',
  description: 'Catálogo com grade de tamanhos e cores, vendas e reposição de estoque.',
  moduleKey: 'retail',
  internalGroup: 'B',
  sortOrder: 7,
  iconKey: 'shirt',
  navigationLabel: 'Loja de roupas',
  primaryMetricLabel: 'Vendas do dia',
  secondaryMetricLabel: 'Itens em estoque baixo',
  navigation: [
    { id: 'overview', label: 'Visão geral', path: APP_ROUTES.dashboard, phase: 1 },
    { id: 'sales', label: 'Vendas', path: APP_ROUTES.sales, phase: 5 },
    { id: 'catalog', label: 'Produtos e grades', path: APP_ROUTES.products, phase: 5 },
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

export const SHOE_STORE_MANIFEST: SegmentDefinition = {
  slug: 'shoe-store',
  name: 'Lojas de calçados',
  description: 'Controle por numeração, giro de modelos, caixa e histórico de clientes.',
  moduleKey: 'retail',
  internalGroup: 'B',
  sortOrder: 8,
  iconKey: 'footprints',
  navigationLabel: 'Loja de calçados',
  primaryMetricLabel: 'Pares vendidos hoje',
  secondaryMetricLabel: 'Numerações críticas',
  navigation: [
    { id: 'overview', label: 'Visão geral', path: APP_ROUTES.dashboard, phase: 1 },
    { id: 'sales', label: 'Vendas', path: APP_ROUTES.sales, phase: 5 },
    { id: 'catalog', label: 'Modelos e numeração', path: APP_ROUTES.products, phase: 5 },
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

export const MINI_MARKET_MANIFEST: SegmentDefinition = {
  slug: 'mini-market',
  name: 'Mercadinhos',
  description: 'Produtos com leitura rápida, controle de estoque e fechamento diário.',
  moduleKey: 'retail',
  internalGroup: 'B',
  sortOrder: 9,
  iconKey: 'shopping-basket',
  navigationLabel: 'Mercadinho',
  primaryMetricLabel: 'Fechamento parcial',
  secondaryMetricLabel: 'Itens para reposição',
  navigation: [
    { id: 'overview', label: 'Visão geral', path: APP_ROUTES.dashboard, phase: 1 },
    { id: 'pos', label: 'Frente de caixa', path: APP_ROUTES.sales, phase: 5 },
    { id: 'inventory', label: 'Estoque', path: APP_ROUTES.inventory, phase: 5 },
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
