import type { PlanDefinition } from '@/src/types/domain';

/**
 * Espelho inicial da tabela public.plans (migration Fase 1).
 * Nenhuma cobrança real é realizada nesta etapa.
 */
export const PLANS_CATALOG: readonly PlanDefinition[] = [
  {
    code: 'starter',
    name: 'Essencial',
    audienceLabel: 'Para operações iniciando a gestão digital',
    description:
      'Base organizada para um estabelecimento com controle de clientes, serviços ou produtos e resumo financeiro.',
    priceMonthlyCents: 7900,
    maxBusinesses: 1,
    maxMembers: 3,
    features: [
      '1 estabelecimento ativo',
      'Até 3 usuários na equipe',
      'Módulo adaptado ao segmento',
      'Relatórios essenciais',
    ],
  },
  {
    code: 'pro',
    name: 'Profissional',
    audienceLabel: 'Para negócios em crescimento estruturado',
    description:
      'Recursos ampliados de equipe, acompanhamento financeiro e permissões por função para operações diárias.',
    priceMonthlyCents: 14900,
    maxBusinesses: 3,
    maxMembers: 10,
    features: [
      'Até 3 estabelecimentos',
      'Até 10 usuários na equipe',
      'Controle de papéis e permissões',
      'Histórico completo e auditoria',
    ],
    highlighted: true,
  },
  {
    code: 'enterprise',
    name: 'Corporativo',
    audienceLabel: 'Para redes e operações multiunidade',
    description:
      'Estrutura dedicada para múltiplos segmentos e unidades sob uma mesma conta administrativa.',
    priceMonthlyCents: 29900,
    maxBusinesses: 10,
    maxMembers: 50,
    features: [
      'Até 10 estabelecimentos',
      'Até 50 usuários na equipe',
      'Múltiplos segmentos na mesma conta',
      'Suporte prioritário e trilha LGPD',
    ],
  },
];
