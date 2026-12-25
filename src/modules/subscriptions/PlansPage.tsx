import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { PublicHeader } from '@/src/components/layout/PublicHeader';
import { PublicFooter } from '@/src/components/layout/PublicFooter';
import { MobileStickyCta } from '@/src/components/layout/MobileStickyCta';
import { Breadcrumbs, buildBreadcrumbJsonLd } from '@/src/components/seo/Breadcrumbs';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { Alert, Button, DataTable, Modal, type TableColumn } from '@/src/components/ui';
import { PLANS_CATALOG } from './plans.catalog';
import { formatCurrencyBRL } from '@/src/lib/format';
import { useConsent } from '@/src/app/providers/ConsentProvider';
import { trackClickCta, trackClickSignup, trackViewPlans } from '@/src/services/analytics/ga4';
import { APP_ROUTES } from '@/src/types/routes';
import type { PlanDefinition } from '@/src/types/domain';
import { cn } from '@/src/lib/cn';

const comparisonColumns: TableColumn<PlanDefinition>[] = [
  {
    key: 'name',
    header: 'Plano',
    render: (plan) => <span className="font-medium">{plan.name}</span>,
  },
  {
    key: 'price',
    header: 'Mensalidade prevista',
    align: 'right',
    render: (plan) => <span className="font-mono text-xs">{formatCurrencyBRL(plan.priceMonthlyCents)}</span>,
  },
  {
    key: 'businesses',
    header: 'Estabelecimentos',
    align: 'right',
    render: (plan) => <span className="font-mono text-xs">{plan.maxBusinesses}</span>,
  },
  {
    key: 'members',
    header: 'Usuários na equipe',
    align: 'right',
    render: (plan) => <span className="font-mono text-xs">{plan.maxMembers}</span>,
  },
];

const PLANS_BREADCRUMBS = [
  { label: 'Início', to: APP_ROUTES.home },
  { label: 'Planos' },
];

export function PlansPage() {
  const navigate = useNavigate();
  const { preferences } = useConsent();
  const [selectedPlan, setSelectedPlan] = useState<PlanDefinition | null>(null);
  const viewPlansTrackedRef = useRef(false);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const structuredData = useMemo(
    () => (origin ? buildBreadcrumbJsonLd(PLANS_BREADCRUMBS, origin) : undefined),
    [origin]
  );

  useEffect(() => {
    if (preferences?.analytics && !viewPlansTrackedRef.current) {
      if (trackViewPlans(APP_ROUTES.plans)) {
        viewPlansTrackedRef.current = true;
      }
    }
  }, [preferences?.analytics]);

  return (
    <div className="flex min-h-screen flex-col bg-[#101114] text-[#F4F4F5]">
      <PageMeta
        title="Planos e Estrutura Comercial — BREVIO"
        description="Conheça os planos Essencial, Profissional e Corporativo da plataforma BREVIO, com limites claros de estabelecimentos e usuários."
        canonicalPath={APP_ROUTES.plans}
        structuredData={structuredData}
      />
      <PublicHeader />

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-6 py-16">
        <Breadcrumbs items={PLANS_BREADCRUMBS} />
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl font-semibold tracking-[-0.02em] text-[#F4F4F5] sm:text-4xl">
            Estrutura de planos
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#B5BAC4]">
            Limites claros por número de estabelecimentos e usuários. A cobrança real via Mercado
            Pago será integrada apenas em uma etapa futura por meio de webhooks validados no
            servidor.
          </p>
        </div>

        <Alert tone="info" title="Sem cobrança nesta etapa" className="mt-8">
          Os valores abaixo refletem a modelagem inicial da tabela{' '}
          <span className="font-mono text-xs text-[#F4F4F5]">public.plans</span>. Nenhum dado de
          cartão ou pagamento é solicitado agora.
        </Alert>

        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          {PLANS_CATALOG.map((plan) => (
            <section
              key={plan.code}
              className={cn(
                'flex flex-col rounded-lg border bg-[#191C22] p-7',
                plan.highlighted ? 'border-[#B5BAC4]/60' : 'border-[#292E38]'
              )}
            >
              <div>
                <h2 className="font-display text-lg font-semibold text-[#F4F4F5]">{plan.name}</h2>
                <p className="mt-1 text-xs text-[#8E95A2]">{plan.audienceLabel}</p>
              </div>

              <div className="mt-6 flex items-baseline gap-1.5">
                <span className="font-display text-3xl font-semibold tabular-nums text-[#F4F4F5]">
                  {formatCurrencyBRL(plan.priceMonthlyCents)}
                </span>
                <span className="text-xs text-[#8E95A2]">/ mês</span>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-[#B5BAC4]">{plan.description}</p>

              <ul className="mt-6 flex-1 space-y-3 border-t border-[#292E38] pt-6 text-sm text-[#F4F4F5]">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#B5BAC4]" aria-hidden="true" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <Button
                variant={plan.highlighted ? 'primary' : 'secondary'}
                className="mt-8 w-full"
                onClick={() => {
                  trackClickCta(APP_ROUTES.plans, `plan_card_${plan.code}`, APP_ROUTES.plans);
                  setSelectedPlan(plan);
                }}
              >
                Selecionar estrutura
              </Button>
            </section>
          ))}
        </div>

        <div className="mt-16">
          <h2 className="mb-5 font-display text-xl font-semibold text-[#F4F4F5]">
            Comparativo técnico de limites
          </h2>
          <DataTable
            columns={comparisonColumns}
            rows={[...PLANS_CATALOG]}
            rowKey={(plan) => plan.code}
          />
        </div>
      </main>

      <Modal
        open={Boolean(selectedPlan)}
        onClose={() => setSelectedPlan(null)}
        title={selectedPlan ? `Plano ${selectedPlan.name}` : 'Plano selecionado'}
        description="Cobrança desativada na Fase 1."
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelectedPlan(null)}>
              Fechar
            </Button>
            <Button
              onClick={() => {
                trackClickSignup(APP_ROUTES.plans, 'plan_modal');
                setSelectedPlan(null);
                navigate(APP_ROUTES.register);
              }}
            >
              Continuar para cadastro
            </Button>
          </>
        }
      >
        {selectedPlan && (
          <div className="space-y-4 text-sm text-[#B5BAC4] leading-relaxed">
            <p>
              Você selecionou a estrutura <strong className="text-[#F4F4F5]">{selectedPlan.name}</strong>{' '}
              ({formatCurrencyBRL(selectedPlan.priceMonthlyCents)}/mês previstos).
            </p>
            <p>
              Nenhuma cobrança será efetuada agora. A assinatura real será vinculada ao backend
              seguro (Supabase Edge Function + Mercado Pago) na Fase 6.
            </p>
          </div>
        )}
      </Modal>

      <MobileStickyCta label="Criar conta" to={APP_ROUTES.register} />
      <PublicFooter />
    </div>
  );
}
