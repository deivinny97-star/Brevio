import type { SegmentDefinition } from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';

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
    { id: 'overview', label: 'Visão geral', path: APP_ROUTES.dashboard, phase: 1 },
    { id: 'queue', label: 'Fila e agenda', path: APP_ROUTES.appointments, phase: 5 },
    { id: 'customers', label: 'Clientes', path: APP_ROUTES.customers, phase: 5 },
    { id: 'services', label: 'Lavagens', path: APP_ROUTES.services, phase: 5 },
    {
      id: 'reports',
      label: 'Relatórios',
      path: APP_ROUTES.reports,
      phase: 5,
      requiredPermission: 'canViewReports',
    },
  ],
};
