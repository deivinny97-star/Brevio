import type { SegmentDefinition } from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';

export const PET_SHOP_MANIFEST: SegmentDefinition = {
  slug: 'pet-shop',
  name: 'Pet shops',
  description: 'Controle de banho e tosa, cadastro de tutores, pets e catálogo de produtos.',
  moduleKey: 'pet-shop',
  internalGroup: 'A',
  sortOrder: 4,
  iconKey: 'paw',
  navigationLabel: 'Pet shop',
  primaryMetricLabel: 'Banho e tosa hoje',
  secondaryMetricLabel: 'Pets cadastrados',
  navigation: [
    { id: 'overview', label: 'Visão geral', path: APP_ROUTES.dashboard, phase: 1 },
    { id: 'grooming', label: 'Banho e tosa', path: APP_ROUTES.appointments, phase: 5 },
    { id: 'tutors', label: 'Tutores e pets', path: APP_ROUTES.customers, phase: 5 },
    { id: 'products', label: 'Produtos', path: APP_ROUTES.products, phase: 5 },
    {
      id: 'reports',
      label: 'Relatórios',
      path: APP_ROUTES.reports,
      phase: 5,
      requiredPermission: 'canViewReports',
    },
  ],
};
