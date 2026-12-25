import type { SegmentDefinition } from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';

export const BEAUTY_SALON_MANIFEST: SegmentDefinition = {
  slug: 'beauty-salon',
  name: 'Salões de beleza',
  description: 'Agendamento de múltiplos serviços, equipe e histórico completo do cliente.',
  moduleKey: 'beauty-salon',
  internalGroup: 'A',
  sortOrder: 2,
  iconKey: 'sparkles',
  navigationLabel: 'Salão de beleza',
  primaryMetricLabel: 'Horários confirmados',
  secondaryMetricLabel: 'Serviços realizados',
  navigation: [
    { id: 'overview', label: 'Visão geral', path: APP_ROUTES.dashboard, phase: 1 },
    { id: 'schedule', label: 'Agenda', path: APP_ROUTES.appointments, phase: 5 },
    { id: 'customers', label: 'Clientes', path: APP_ROUTES.customers, phase: 5 },
    { id: 'services', label: 'Serviços', path: APP_ROUTES.services, phase: 5 },
    {
      id: 'reports',
      label: 'Relatórios',
      path: APP_ROUTES.reports,
      phase: 5,
      requiredPermission: 'canViewReports',
    },
  ],
};

export const AESTHETICS_CLINIC_MANIFEST: SegmentDefinition = {
  slug: 'aesthetics-clinic',
  name: 'Clínicas de estética',
  description: 'Gestão administrativa de sessões, agenda, clientes e serviços.',
  moduleKey: 'beauty-salon',
  internalGroup: 'A',
  sortOrder: 3,
  iconKey: 'heart-pulse',
  navigationLabel: 'Clínica de estética',
  primaryMetricLabel: 'Sessões agendadas',
  secondaryMetricLabel: 'Atendimentos concluídos',
  navigation: [
    { id: 'overview', label: 'Visão geral', path: APP_ROUTES.dashboard, phase: 1 },
    { id: 'sessions', label: 'Sessões e agenda', path: APP_ROUTES.appointments, phase: 5 },
    { id: 'customers', label: 'Clientes', path: APP_ROUTES.customers, phase: 5 },
    { id: 'procedures', label: 'Procedimentos', path: APP_ROUTES.services, phase: 5 },
    {
      id: 'reports',
      label: 'Relatórios',
      path: APP_ROUTES.reports,
      phase: 5,
      requiredPermission: 'canViewReports',
    },
  ],
};
