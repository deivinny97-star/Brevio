import type { SegmentDefinition } from '@/src/types/domain';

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
    { id: 'overview', label: 'Visão geral', path: '/painel', phase: 1 },
    { id: 'schedule', label: 'Agenda', path: '/painel/agenda', phase: 4 },
    { id: 'customers', label: 'Clientes', path: '/painel/clientes', phase: 4 },
    { id: 'services', label: 'Serviços', path: '/painel/servicos', phase: 4 },
    { id: 'finance', label: 'Financeiro', path: '/painel/financeiro', phase: 4 },
  ],
};
