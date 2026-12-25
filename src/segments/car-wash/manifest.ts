import type { SegmentDefinition } from '@/src/types/domain';

export const CAR_WASH_MANIFEST: SegmentDefinition = {
  slug: 'car-wash',
  name: 'Lava-jatos',
  description: 'Fila de veículos, serviços por porte e acompanhamento de entrega.',
  moduleKey: 'car-wash',
  internalGroup: 'A',
  sortOrder: 5,
  iconKey: 'droplets',
  navigationLabel: 'Lava-jato',
  primaryMetricLabel: 'Veículos na fila',
  secondaryMetricLabel: 'Entregas do dia',
  navigation: [
    { id: 'overview', label: 'Visão geral', path: '/painel', phase: 1 },
    { id: 'queue', label: 'Fila do pátio', path: '/painel/fila', phase: 5 },
    { id: 'customers', label: 'Clientes', path: '/painel/clientes', phase: 5 },
    { id: 'services', label: 'Lavagens', path: '/painel/servicos', phase: 5 },
    { id: 'finance', label: 'Financeiro', path: '/painel/financeiro', phase: 5 },
  ],
};
