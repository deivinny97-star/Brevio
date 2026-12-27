import { useRef, useState, type KeyboardEvent } from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/src/lib/cn';

interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: readonly FaqItem[] = [
  {
    question: 'Quais tipos de negócio a BREVIO atende?',
    answer:
      'A primeira versão foi projetada para 12 segmentos: barbearias, salões de beleza, clínicas de estética, pet shops, lava-jatos, oficinas mecânicas, lojas de roupas, lojas de calçados, mercadinhos, restaurantes, pizzarias e lanchonetes.',
  },
  {
    question: 'Preciso escolher o segmento logo no início?',
    answer:
      'Sim. Ao selecionar o segmento do seu estabelecimento, a plataforma adapta a navegação e a estrutura de módulos ao tipo da sua operação. Uma mesma conta pode administrar estabelecimentos de segmentos diferentes.',
  },
  {
    question: 'Como os dados de cada estabelecimento ficam separados?',
    answer:
      'Cada estabelecimento possui um espaço totalmente separado dentro do sistema, com acesso controlado por pessoa e função (proprietário, gerente e funcionário). Quem trabalha em uma loja vê apenas as informações dela.',
  },
  {
    question: 'Existe cobrança ou solicitação de cartão agora?',
    answer:
      'Não. Os valores dos planos são uma prévia e nenhum dado de pagamento é solicitado.',
  },
  {
    question: 'Como funciona o controle de cookies e privacidade?',
    answer:
      'A plataforma funciona normalmente mesmo se você rejeitar cookies não necessários. Você pode aceitar, rejeitar ou personalizar suas preferências a qualquer momento pelo link "Preferências de cookies" no rodapé ou na página de Cookies.',
  },
];

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const triggerRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = FAQ_ITEMS.length - 1;
    let next = -1;
    if (event.key === 'ArrowDown') next = index === last ? 0 : index + 1;
    else if (event.key === 'ArrowUp') next = index === 0 ? last : index - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;

    if (next >= 0) {
      event.preventDefault();
      triggerRefs.current[next]?.focus();
    }
  };

  return (
    <section id="faq" className="border-b border-[#262A33] bg-[#0B0C0F]">
      <div className="mx-auto grid max-w-[1200px] gap-8 px-5 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:gap-12 lg:py-28">
        <div className="lg:col-span-5">
          <p className="pub-reveal-line text-sm font-medium text-[#9DB38F]">
            Dúvidas comuns
          </p>
          <h2
            className="pub-reveal-line pub-title-gradient mt-2.5 text-[clamp(1.85rem,4vw,3rem)] leading-[1.08] [text-wrap:balance]"
            style={{ ['--reveal-delay' as string]: '60ms' }}
          >
            Perguntas <span className="pub-serif">frequentes</span>.
          </h2>
          <p
            className="pub-reveal-line mt-3 max-w-md text-base leading-relaxed text-[#B5BAC4]"
            style={{ ['--reveal-delay' as string]: '120ms' }}
          >
            Respostas diretas sobre como a plataforma funciona hoje para o seu negócio.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:gap-3 lg:col-span-7">
          {FAQ_ITEMS.map((item, index) => {
            const isOpen = openIndex === index;
            const triggerId = `faq-trigger-${index}`;
            const panelId = `faq-panel-${index}`;

            return (
              <div
                key={item.question}
                className={cn(
                  'rounded-2xl border transition-colors duration-200',
                  isOpen
                    ? 'border-[#F4F4F5] bg-[#F4F4F5] text-[#101114]'
                    : 'border-[#262A33] bg-[#14161B] text-[#F4F4F5] hover:border-[#B5BAC4]/50'
                )}
              >
                <button
                  ref={(el) => {
                    triggerRefs.current[index] = el;
                  }}
                  id={triggerId}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenIndex(isOpen ? null : index)}
                  onKeyDown={(e) => handleKeyDown(e, index)}
                  className="flex min-h-[56px] w-full items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left sm:px-6 cursor-pointer"
                >
                  <span className="text-base font-semibold leading-snug">
                    {item.question}
                  </span>
                  <span
                    className={cn(
                      'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors',
                      isOpen
                        ? 'border-[#101114]/20 bg-[#101114] text-[#F4F4F5]'
                        : 'border-[#262A33] bg-[#0B0C0F] text-[#B5BAC4]'
                    )}
                    aria-hidden="true"
                  >
                    {isOpen ? <Minus className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  </span>
                </button>

                {isOpen && (
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={triggerId}
                    className="px-5 pb-5 sm:px-6 sm:pb-6"
                  >
                    <p className="text-base leading-relaxed text-[#262A33]">
                      {item.answer}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
