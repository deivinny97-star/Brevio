import { Layers, ShieldCheck, Store } from 'lucide-react';
import { cn } from '@/src/lib/cn';

const TRUE_FACTS = [
  {
    count: '12',
    suffix: '',
    label: 'tipos de negócio',
    description: 'De barbearias a oficinas, lojas de roupas, mercados e restaurantes.',
    icon: Store,
    tiltClass: 'pub-tilt-card-1',
  },
  {
    count: '1',
    suffix: ' painel',
    label: 'para agenda, estoque e vendas',
    description: 'Menus e fluxos que se adaptam à rotina da sua operação.',
    icon: Layers,
    tiltClass: 'pub-tilt-card-2',
  },
  {
    count: '3',
    suffix: ' níveis',
    label: 'de acesso separados',
    description: 'Proprietário, gerente e equipe com dados isolados por estabelecimento.',
    icon: ShieldCheck,
    tiltClass: 'pub-tilt-card-3',
  },
] as const;

export function TrueFactsSection() {
  return (
    <section
      aria-label="Fatos reais da plataforma"
      className="relative overflow-hidden border-b border-[#262A33] bg-[#0B0C0F]"
    >
      <div className="mx-auto grid max-w-[1200px] gap-8 px-5 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:items-center lg:gap-12 lg:py-28">
        <div className="lg:col-span-6">
          <p className="pub-reveal-line text-sm font-medium text-[#9DB38F]">
            O que é verdade hoje
          </p>
          <h2
            className="pub-reveal-line pub-title-gradient mt-2.5 text-[clamp(1.85rem,4vw,3.15rem)] leading-[1.08] [text-wrap:balance]"
            style={{ ['--reveal-delay' as string]: '60ms' }}
          >
            Uma base feita para crescer sem <span className="pub-serif">complicar</span>.
          </h2>
          <p
            className="pub-reveal-line mt-3 max-w-lg text-base leading-relaxed text-[#B5BAC4]"
            style={{ ['--reveal-delay' as string]: '120ms' }}
          >
            Sem números inflados ou promessas vagas. Só a estrutura real que já organiza o dia a dia do seu estabelecimento.
          </p>
        </div>

        <div className="pub-tilt-stage flex flex-col gap-3.5 sm:gap-5 lg:col-span-6">
          {TRUE_FACTS.map((fact) => {
            const Icon = fact.icon;
            return (
              <div
                key={fact.label}
                className={cn(
                  'pub-surface-card rounded-2xl p-5 sm:p-7 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]',
                  fact.tiltClass
                )}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[clamp(2.5rem,5vw,3.75rem)] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[#9DB38F]">
                      <span data-count-to={fact.count}>{fact.count}</span>
                      {fact.suffix && (
                        <span className="text-[clamp(1.35rem,2.4vw,1.9rem)] font-semibold tracking-[-0.02em] text-[#F4F4F5]">
                          {fact.suffix}
                        </span>
                      )}
                    </p>
                    <h3 className="mt-3 text-lg text-[#F4F4F5]">{fact.label}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#B5BAC4]">
                      {fact.description}
                    </p>
                  </div>
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#262A33] bg-[#0B0C0F]">
                    <Icon className="h-4 w-4 text-[#9DB38F]" aria-hidden="true" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
