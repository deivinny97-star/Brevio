import { useState } from 'react';
import { CalendarDays, BarChart3, Package, ShoppingBag } from 'lucide-react';
import { PhoneMockup3D, type PhoneScreenKey } from './PhoneMockup3D';
import { cn } from '@/src/lib/cn';

interface StoryStep {
  screen: Exclude<PhoneScreenKey, 'overview'>;
  number: string;
  label: string;
  title: string;
  lines: string[];
  icon: typeof CalendarDays;
}

const STORY_STEPS: readonly StoryStep[] = [
  {
    screen: 'agenda',
    number: '01',
    label: 'Agenda',
    title: 'Horários organizados sem choque.',
    lines: [
      'Veja os atendimentos do dia por profissional em uma tela limpa.',
      'Evite dois clientes no mesmo horário com bloqueio automático de conflitos.',
    ],
    icon: CalendarDays,
  },
  {
    screen: 'venda',
    number: '02',
    label: 'Venda',
    title: 'Registre vendas direto no balcão.',
    lines: [
      'Monte o pedido em poucos toques com produtos, preços e forma de pagamento.',
      'Cada venda concluída já entra no seu resumo diário.',
    ],
    icon: ShoppingBag,
  },
  {
    screen: 'estoque',
    number: '03',
    label: 'Estoque',
    title: 'Saiba o que está acabando antes de faltar.',
    lines: [
      'Acompanhe entradas, saídas e ajustes com o saldo sempre atualizado.',
      'Defina o mínimo de cada item e receba aviso quando precisar repor.',
    ],
    icon: Package,
  },
  {
    screen: 'relatorio',
    number: '04',
    label: 'Relatório',
    title: 'Números claros para decidir rápido.',
    lines: [
      'Consulte entradas, atendimentos e desempenho dos últimos dias no celular.',
      'Exporte os dados quando precisar conferir com seu contador.',
    ],
    icon: BarChart3,
  },
];

interface HowItWorksSectionProps {
  flatPhone: boolean;
  activeIndex?: number;
  onSelectStep?: (index: number) => void;
}

export function HowItWorksSection({
  flatPhone,
  activeIndex: controlledIndex,
  onSelectStep,
}: HowItWorksSectionProps) {
  const [internalIndex, setInternalIndex] = useState(0);
  const activeIndex = controlledIndex ?? internalIndex;
  const setActiveIndex = onSelectStep ?? setInternalIndex;
  const currentStep = STORY_STEPS[activeIndex] ?? STORY_STEPS[0];

  return (
    <section
      id="como-funciona"
      className="relative border-b border-[#262A33] bg-[#0B0C0F]"
    >
      <div className="mx-auto max-w-[1200px] px-5 py-12 sm:px-6 sm:py-16 lg:py-28">
        <div className="max-w-2xl">
          <p className="pub-reveal-line text-sm font-medium text-[#9DB38F]">
            Como funciona
          </p>
          <h2
            className="pub-reveal-line pub-title-gradient mt-2.5 text-[clamp(1.85rem,4vw,3.15rem)] leading-[1.08] [text-wrap:balance]"
            style={{ ['--reveal-delay' as string]: '60ms' }}
          >
            Do primeiro horário ao fechamento do <span className="pub-serif">dia</span>.
          </h2>
          <p
            className="pub-reveal-line mt-3 text-base leading-relaxed text-[#B5BAC4]"
            style={{ ['--reveal-delay' as string]: '120ms' }}
          >
            {flatPhone
              ? 'Veja as quatro etapas principais de como o painel acompanha sua rotina.'
              : 'Role a página ou escolha uma etapa para ver como o painel acompanha sua rotina.'}
          </p>
        </div>

        {/* Em telas estreitas (<= 480px) ou movimento reduzido: 4 telas em sequência, sem sticky */}
        {flatPhone ? (
          <div className="mt-6 flex flex-col gap-4">
            {STORY_STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <article
                  key={step.screen}
                  className="rounded-2xl border border-[#262A33] bg-[#14161B] p-4"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#262A33] bg-[#0B0C0F]">
                      <Icon className="h-4 w-4 text-[#9DB38F]" aria-hidden="true" />
                    </span>
                    <span className="text-sm font-medium tabular-nums text-[#9DB38F]">
                      {step.number}
                    </span>
                    <span className="text-sm font-medium text-[#B5BAC4]">{step.label}</span>
                  </div>

                  <h3 className="mt-2.5 text-lg leading-[1.2] text-[#F4F4F5]">
                    {step.title}
                  </h3>

                  <div className="mt-1.5 space-y-1.5">
                    {step.lines.map((line) => (
                      <p key={line} className="text-sm leading-snug text-[#B5BAC4]">
                        {line}
                      </p>
                    ))}
                  </div>

                  <div className="mt-3.5 flex justify-center">
                    <PhoneMockup3D screen={step.screen} flat />
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <>
            {/* Seletor rápido (tablet e teclado) */}
            <div
              className="mt-7 flex flex-wrap gap-2 lg:hidden"
              role="tablist"
              aria-label="Etapas do sistema"
            >
              {STORY_STEPS.map((step, idx) => {
                const selected = activeIndex === idx;
                return (
                  <button
                    key={step.screen}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveIndex(idx)}
                    className={cn(
                      'inline-flex h-11 items-center gap-2 rounded-lg border px-4 text-sm font-medium transition-colors cursor-pointer',
                      selected
                        ? 'border-[#F4F4F5] bg-[#F4F4F5] text-[#101114]'
                        : 'border-[#262A33] bg-[#14161B] text-[#B5BAC4] hover:text-[#F4F4F5]'
                    )}
                  >
                    <span className="tabular-nums">{step.number}</span>
                    <span>{step.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-8 grid gap-10 lg:mt-16 lg:grid-cols-12 lg:items-start lg:gap-16">
              {/* Coluna do celular fixo (desktop) */}
              <div className="lg:col-span-5 lg:sticky lg:top-28">
                <div className="relative flex justify-center py-2">
                  <PhoneMockup3D screen={currentStep.screen} flat={false} />
                </div>
              </div>

              {/* Coluna de texto narrativo */}
              <div className="flex flex-col gap-5 lg:col-span-7 lg:gap-10">
                {STORY_STEPS.map((step, idx) => {
                  const Icon = step.icon;
                  const isActive = activeIndex === idx;

                  return (
                    <article
                      key={step.screen}
                      data-story-step={idx}
                      onClick={() => setActiveIndex(idx)}
                      className={cn(
                        'rounded-2xl border p-6 sm:p-8 transition-colors duration-200 cursor-pointer lg:min-h-[260px] lg:flex lg:flex-col lg:justify-center',
                        isActive
                          ? 'border-[#B5BAC4]/55 bg-[#14161B]'
                          : 'border-[#262A33] bg-[#0B0C0F] hover:border-[#262A33] hover:bg-[#14161B]/60'
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#262A33] bg-[#0B0C0F]">
                          <Icon className="h-4 w-4 text-[#9DB38F]" aria-hidden="true" />
                        </span>
                        <span className="text-sm font-medium tabular-nums text-[#9DB38F]">
                          {step.number}
                        </span>
                        <span className="text-sm font-medium text-[#B5BAC4]">{step.label}</span>
                      </div>

                      <h3 className="pub-reveal-line mt-4 text-[clamp(1.35rem,2.4vw,1.85rem)] leading-[1.16] text-[#F4F4F5]">
                        {step.title}
                      </h3>

                      <div className="mt-3 space-y-2">
                        {step.lines.map((line, lineIdx) => (
                          <p
                            key={line}
                            className="pub-reveal-line text-base leading-relaxed text-[#B5BAC4]"
                            style={{ ['--reveal-delay' as string]: `${(lineIdx + 1) * 80}ms` }}
                          >
                            {line}
                          </p>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
