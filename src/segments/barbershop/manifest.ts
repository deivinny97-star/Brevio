import type { SegmentDefinition } from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';

export const BARBERSHOP_MANIFEST: SegmentDefinition = {
  slug: 'barbershop',
  name: 'Barbearias',
  description: 'Agenda por profissional, comandas de atendimento e acompanhamento de retorno.',
  moduleKey: 'barbershop',
  internalGroup: 'A',
  sortOrder: 1,
  iconKey: 'scissors',
  navigationLabel: 'Barbearia',
  primaryMetricLabel: 'Atendimentos do dia',
  secondaryMetricLabel: 'Retorno de clientes',
  navigation: [
    { id: 'overview', label: 'Visão geral', path: APP_ROUTES.dashboard, phase: 1 },
    { id: 'schedule', label: 'Agenda', path: APP_ROUTES.appointments, phase: 4 },
    { id: 'customers', label: 'Clientes', path: APP_ROUTES.customers, phase: 4 },
    { id: 'services', label: 'Serviços', path: APP_ROUTES.services, phase: 4 },
    {
      id: 'reports',
      label: 'Relatórios',
      path: APP_ROUTES.reports,
      phase: 4,
      requiredPermission: 'canViewReports',
    },
  ],
};
