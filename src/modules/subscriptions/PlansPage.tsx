import { useEffect, useMemo, useRef } from 'react';
import { PublicHeader } from '@/src/components/layout/PublicHeader';
import { PublicFooter } from '@/src/components/layout/PublicFooter';
import { MobileStickyCta } from '@/src/components/layout/MobileStickyCta';
import { Breadcrumbs, buildBreadcrumbJsonLd } from '@/src/components/seo/Breadcrumbs';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { PricingSection } from '@/src/components/public';
import { PLANS_CATALOG } from './plans.catalog';
import { formatCurrencyBRL } from '@/src/lib/format';
import { useConsent } from '@/src/app/providers/ConsentProvider';
import { trackViewPlans } from '@/src/services/analytics/ga4';
import { APP_ROUTES } from '@/src/types/routes';

const PLANS_BREADCRUMBS = [
  { label: 'Início', to: APP_ROUTES.home },
  { label: 'Planos' },
];

export function PlansPage() {
  const { preferences } = useConsent();
  const rootRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let cancelled = false;
    let teardown: (() => void) | undefined;

    void import('@/src/components/public/publicMotion').then(({ initPublicMotion }) => {
      if (cancelled || !rootRef.current) return;
      teardown = initPublicMotion({ root: rootRef.current });
    });

    return () => {
      cancelled = true;
      teardown?.();
    };
  }, []);

  return (
    <div ref={rootRef} className="brevio-public flex min-h-screen flex-col bg-[#0B0C0F] text-[#F4F4F5]">
      <PageMeta
        title="Planos e Estrutura Comercial — BREVIO"
        description="Conheça os planos Essencial, Profissional e Corporativo da plataforma BREVIO, com limites claros de estabelecimentos e usuários."
        canonicalPath={APP_ROUTES.plans}
        structuredData={structuredData}
      />
      <PublicHeader />

      <main className="flex-1 pt-8 pb-20">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-6">
          <Breadcrumbs items={PLANS_BREADCRUMBS} />
        </div>

        <PricingSection
          sourcePath={APP_ROUTES.plans}
          headingAs="h1"
          eyebrow="Planos"
          title="Estrutura clara para cada"
          italicWord="negócio"
          subtitle="Limites transparentes por número de estabelecimentos e usuários. A cobrança ainda não está disponível."
          standalone
        />

        <section className="mx-auto mt-12 max-w-[1200px] px-5 sm:px-6">
          <h2 className="text-xl font-semibold text-[#F4F4F5] sm:text-2xl">
            Comparativo de limites
          </h2>

          <div className="mt-5 overflow-x-auto rounded-2xl border border-[#262A33] bg-[#14161B]">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#262A33] text-xs font-medium text-[#B5BAC4]">
                  <th className="px-5 py-4">Plano</th>
                  <th className="px-5 py-4 text-right">Mensalidade prevista</th>
                  <th className="px-5 py-4 text-right">Estabelecimentos</th>
                  <th className="px-5 py-4 text-right">Usuários na equipe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262A33]">
                {PLANS_CATALOG.map((plan) => (
                  <tr key={plan.code} className="transition-colors hover:bg-[#0B0C0F]/50">
                    <td className="px-5 py-4 font-semibold text-[#F4F4F5]">
                      {plan.name}
                      {plan.highlighted && (
                        <span className="ml-2.5 rounded-full bg-[#9DB38F] px-2.5 py-0.5 text-[11px] font-semibold text-[#101114]">
                          Mais escolhido
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-right tabular-nums text-[#F4F4F5]">
                      {formatCurrencyBRL(plan.priceMonthlyCents)}
                    </td>
                    <td className="px-5 py-4 text-right tabular-nums text-[#B5BAC4]">
                      {plan.maxBusinesses}
                    </td>
                    <td className="px-5 py-4 text-right tabular-nums text-[#B5BAC4]">
                      {plan.maxMembers}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-[#B5BAC4]">
            O convite de equipe ainda não está disponível.
          </p>
        </section>
      </main>

      <MobileStickyCta label="Criar conta" to={APP_ROUTES.register} />
      <PublicFooter />
    </div>
  );
}
