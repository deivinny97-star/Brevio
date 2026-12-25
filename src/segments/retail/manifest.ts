import type { SegmentDefinition } from '@/src/types/domain';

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
    { id: 'overview', label: 'Visão geral', path: '/painel', phase: 1 },
    { id: 'sales', label: 'Vendas', path: '/painel/vendas', phase: 5 },
    { id: 'catalog', label: 'Produtos e grades', path: '/painel/produtos', phase: 5 },
    { id: 'customers', label: 'Clientes', path: '/painel/clientes', phase: 5 },
    { id: 'reports', label: 'Relatórios', path: '/painel/relatorios', phase: 5 },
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
    { id: 'overview', label: 'Visão geral', path: '/painel', phase: 1 },
    { id: 'sales', label: 'Vendas', path: '/painel/vendas', phase: 5 },
    { id: 'catalog', label: 'Modelos e numeração', path: '/painel/produtos', phase: 5 },
    { id: 'customers', label: 'Clientes', path: '/painel/clientes', phase: 5 },
    { id: 'reports', label: 'Relatórios', path: '/painel/relatorios', phase: 5 },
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
    { id: 'overview', label: 'Visão geral', path: '/painel', phase: 1 },
    { id: 'pos', label: 'Frente de caixa', path: '/painel/caixa', phase: 5 },
    { id: 'inventory', label: 'Estoque', path: '/painel/produtos', phase: 5 },
    { id: 'customers', label: 'Clientes', path: '/painel/clientes', phase: 5 },
    { id: 'reports', label: 'Relatórios', path: '/painel/relatorios', phase: 5 },
  ],
};
