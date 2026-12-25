import type { SegmentDefinition } from '@/src/types/domain';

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
    { id: 'overview', label: 'Visão geral', path: '/painel', phase: 1 },
    { id: 'schedule', label: 'Agenda', path: '/painel/agenda', phase: 5 },
    { id: 'customers', label: 'Clientes', path: '/painel/clientes', phase: 5 },
    { id: 'services', label: 'Serviços', path: '/painel/servicos', phase: 5 },
    { id: 'finance', label: 'Financeiro', path: '/painel/financeiro', phase: 5 },
  ],
};

export const AESTHETICS_CLINIC_MANIFEST: SegmentDefinition = {
  slug: 'aesthetics-clinic',
  name: 'Clínicas de estética',
  description: 'Gestão de sessões, pacotes, fichas de atendimento e acompanhamento.',
  moduleKey: 'beauty-salon',
  internalGroup: 'A',
  sortOrder: 3,
  iconKey: 'heart-pulse',
  navigationLabel: 'Clínica de estética',
  primaryMetricLabel: 'Sessões agendadas',
  secondaryMetricLabel: 'Pacotes ativos',
  navigation: [
    { id: 'overview', label: 'Visão geral', path: '/painel', phase: 1 },
    { id: 'sessions', label: 'Sessões', path: '/painel/sessoes', phase: 5 },
    { id: 'patients', label: 'Pacientes', path: '/painel/clientes', phase: 5 },
    { id: 'protocols', label: 'Procedimentos', path: '/painel/servicos', phase: 5 },
    { id: 'finance', label: 'Financeiro', path: '/painel/financeiro', phase: 5 },
  ],
};
