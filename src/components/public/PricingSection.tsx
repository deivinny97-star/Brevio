import { useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Info } from 'lucide-react';
import { PLANS_CATALOG } from '@/src/modules/subscriptions/plans.catalog';
import { formatCurrencyBRL } from '@/src/lib/format';
import { trackClickSignup } from '@/src/services/analytics/ga4';
import { APP_ROUTES } from '@/src/types/routes';
import { cn } from '@/src/lib/cn';

interface PricingSectionProps {
  sourcePath: string;
  headingAs?: 'h1' | 'h2';
  eyebrow?: string;
  title?: string;
  italicWord?: string;
  subtitle?: string;
  standalone?: boolean;
}

export function PricingSection({
  sourcePath,
  headingAs = 'h2',
  eyebrow = 'Planos',
  title = 'Preços simples para cada fase do',
  italicWord = 'negócio',
  subtitle = 'Limites transparentes de estabelecimentos e usuários, direto do catálogo oficial.',
  standalone = false,
}: PricingSectionProps) {
  const navigate = useNavigate();
  const HeadingTag = headingAs;

  return (
    <section
      id="planos"
      className={cn(
        'relative bg-[#0B0C0F]',
        !standalone && 'border-b border-[#262A33]'
      )}
    >
      <div
        className={cn(
          'mx-auto max-w-[1200px] px-5 sm:px-6',
          standalone ? 'py-6 sm:py-8' : 'py-12 sm:py-16 lg:py-28'
        )}
      >
        <div className={cn('max-w-2xl', !standalone && 'mx-auto text-center')}>
          <p className="pub-reveal-line text-sm font-medium text-[#9DB38F]">{eyebrow}</p>
          <HeadingTag
            className={cn(
              'pub-reveal-line pub-title-gradient mt-2.5 leading-[1.08] [text-wrap:balance]',
              headingAs === 'h1'
                ? 'text-[clamp(2.15rem,5vw,3.6rem)]'
                : 'text-[clamp(1.85rem,4vw,3.15rem)]'
            )}
            style={{ ['--reveal-delay' as string]: '60ms' }}
          >
            {title} <span className="pub-serif">{italicWord}</span>.
          </HeadingTag>
          <p
            className="pub-reveal-line mt-3 text-base leading-relaxed text-[#B5BAC4]"
            style={{ ['--reveal-delay' as string]: '120ms' }}
          >
            {subtitle}
          </p>
        </div>

        {/* Aviso claro e obrigatório: cobrança ainda não está disponível */}
        <div className="mx-auto mt-6 flex max-w-3xl items-start gap-3 rounded-xl border border-[#262A33] bg-[#14161B] px-4 py-3.5 text-sm text-[#B5BAC4] sm:mt-8 sm:px-5 sm:py-4">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#9DB38F]" aria-hidden="true" />
          <p className="leading-relaxed">
            <strong className="font-semibold text-[#F4F4F5]">A cobrança ainda não está disponível.</strong>{' '}
            Os valores abaixo são uma prévia da estrutura comercial. Nenhum dado de cartão ou pagamento é solicitado agora.
          </p>
        </div>

        {/* Três cartões: laterais em vidro escuro, o do meio branco */}
        <div className="mt-7 grid gap-4 sm:mt-10 sm:gap-6 lg:grid-cols-3 lg:items-stretch">
          {PLANS_CATALOG.map((plan) => {
            const highlighted = Boolean(plan.highlighted);
            return (
              <article
                key={plan.code}
                className={cn(
                  'pub-spotlight relative flex flex-col rounded-2xl p-6 sm:p-8 transition-transform duration-200',
                  highlighted
                    ? 'pub-spotlight-light bg-[#F4F4F5] text-[#101114] border border-[#F4F4F5] shadow-[0_24px_70px_rgba(0,0,0,0.55)] lg:-my-2'
                    : 'pub-glass text-[#F4F4F5]'
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3
                      className={cn(
                        'text-xl font-semibold',
                        highlighted ? 'text-[#101114]' : 'text-[#F4F4F5]'
                      )}
                    >
                      {plan.name}
                    </h3>
                    <p
                      className={cn(
                        'mt-1 text-sm',
                        highlighted ? 'text-[#262A33]' : 'text-[#B5BAC4]'
                      )}
                    >
                      {plan.audienceLabel}
                    </p>
                  </div>

                  {highlighted && (
                    <span className="shrink-0 rounded-full bg-[#9DB38F] px-3 py-1 text-xs font-semibold text-[#101114] whitespace-nowrap">
                      Mais escolhido
                    </span>
                  )}
                </div>

                <div className="mt-7 flex items-baseline gap-1.5">
                  <span
                    className={cn(
                      'text-[clamp(2rem,3.6vw,2.6rem)] font-semibold leading-none tracking-[-0.03em] tabular-nums',
                      highlighted ? 'text-[#101114]' : 'text-[#F4F4F5]'
                    )}
                  >
                    {formatCurrencyBRL(plan.priceMonthlyCents)}
                  </span>
                  <span
                    className={cn(
                      'text-sm',
                      highlighted ? 'text-[#262A33]' : 'text-[#B5BAC4]'
                    )}
                  >
                    / mês
                  </span>
                </div>

                <p
                  className={cn(
                    'mt-4 text-sm leading-relaxed',
                    highlighted ? 'text-[#262A33]' : 'text-[#B5BAC4]'
                  )}
                >
                  {plan.description}
                </p>

                <ul
                  className={cn(
                    'mt-6 flex-1 space-y-3 border-t pt-6 text-sm',
                    highlighted
                      ? 'border-[#262A33]/20 text-[#101114]'
                      : 'border-[#262A33] text-[#F4F4F5]'
                  )}
                >
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2.5">
                      <Check
                        className={cn(
                          'mt-0.5 h-4 w-4 shrink-0',
                          highlighted ? 'text-[#101114]' : 'text-[#9DB38F]'
                        )}
                        aria-hidden="true"
                      />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

                <p
                  className={cn(
                    'mt-5 text-xs tabular-nums',
                    highlighted ? 'text-[#262A33]' : 'text-[#B5BAC4]'
                  )}
                >
                  {plan.maxBusinesses} {plan.maxBusinesses === 1 ? 'estabelecimento' : 'estabelecimentos'} · até {plan.maxMembers} usuários
                </p>

                <button
                  type="button"
                  onClick={() => {
                    trackClickSignup(sourcePath, `plan_${plan.code}`);
                    navigate(APP_ROUTES.register);
                  }}
                  className={cn(
                    'relative z-10 mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg px-5 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap',
                    highlighted
                      ? 'bg-[#101114] text-[#F4F4F5] hover:bg-[#262A33]'
                      : 'bg-[#F4F4F5] text-[#101114] hover:bg-[#E4E4E7]'
                  )}
                >
                  <span>Criar conta</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
