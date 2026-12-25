import type { SegmentDefinition } from '@/src/types/domain';

export const WORKSHOP_MANIFEST: SegmentDefinition = {
  slug: 'workshop',
  name: 'Oficinas mecânicas',
  description: 'Ordens de serviço, histórico por veículo, peças e aprovação de orçamentos.',
  moduleKey: 'workshop',
  internalGroup: 'C',
  sortOrder: 6,
  iconKey: 'wrench',
  navigationLabel: 'Oficina mecânica',
  primaryMetricLabel: 'Ordens em aberto',
  secondaryMetricLabel: 'Orçamentos pendentes',
  navigation: [
    { id: 'overview', label: 'Visão geral', path: '/painel', phase: 1 },
    { id: 'orders', label: 'Ordens de serviço', path: '/painel/ordens', phase: 5 },
    { id: 'vehicles', label: 'Clientes e veículos', path: '/painel/clientes', phase: 5 },
    { id: 'parts', label: 'Peças e serviços', path: '/painel/produtos', phase: 5 },
    { id: 'finance', label: 'Financeiro', path: '/painel/financeiro', phase: 5 },
  ],
};
