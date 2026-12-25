import type { SegmentDefinition } from '@/src/types/domain';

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
    { id: 'overview', label: 'Visão geral', path: '/painel', phase: 1 },
    { id: 'grooming', label: 'Banho e tosa', path: '/painel/agenda', phase: 5 },
    { id: 'tutors', label: 'Tutores e pets', path: '/painel/clientes', phase: 5 },
    { id: 'products', label: 'Produtos', path: '/painel/produtos', phase: 5 },
    { id: 'finance', label: 'Financeiro', path: '/painel/financeiro', phase: 5 },
  ],
};
