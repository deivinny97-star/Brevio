import type { SegmentDefinition } from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';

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
    { id: 'overview', label: 'Visão geral', path: APP_ROUTES.dashboard, phase: 1 },
    { id: 'orders', label: 'Ordens de serviço', path: APP_ROUTES.workOrders, phase: 5 },
    { id: 'vehicles', label: 'Clientes e veículos', path: APP_ROUTES.customers, phase: 5 },
    { id: 'parts', label: 'Peças e produtos', path: APP_ROUTES.products, phase: 5 },
    {
      id: 'reports',
      label: 'Relatórios',
      path: APP_ROUTES.reports,
      phase: 5,
      requiredPermission: 'canViewReports',
    },
  ],
};
