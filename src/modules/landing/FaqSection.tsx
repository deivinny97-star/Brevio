import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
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
      'Sim. Ao selecionar o segmento do seu estabelecimento, a plataforma adapta a navegação e a estrutura de módulos ao tipo da sua operação. No futuro, uma mesma conta poderá administrar estabelecimentos de segmentos diferentes.',
  },
  {
    question: 'O que já está disponível nesta primeira fase?',
    answer:
      'A Fase 1 entrega a fundação do produto: identidade visual, Design System reutilizável, rotas principais, telas de autenticação conectáveis ao Supabase, estrutura de planos, políticas de privacidade e cookies e o schema SQL com Row Level Security (RLS).',
  },
  {
    question: 'Como os dados de cada estabelecimento ficam separados?',
    answer:
      'A arquitetura utiliza um banco PostgreSQL com isolamento por business_id, controle de membros e papéis (proprietário, gerente e funcionário) e políticas de Row Level Security (RLS) aplicadas diretamente no servidor.',
  },
  {
    question: 'Existe cobrança ou solicitação de cartão agora?',
    answer:
      'Não. Os planos exibidos representam a estrutura comercial inicial do banco de dados. A integração de pagamentos recorrentes via Mercado Pago será implementada em uma etapa futura por meio de webhooks validados no backend.',
  },
  {
    question: 'Como funciona o controle de cookies e privacidade?',
    answer:
      'A plataforma funciona normalmente mesmo se você rejeitar cookies não necessários. Você pode aceitar, rejeitar ou personalizar suas preferências a qualquer momento pelo link "Preferências de cookies" no rodapé ou na página de Cookies.',
  },
];

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="border-t border-[#292E38] bg-[#101114]">
      <div className="mx-auto max-w-[1200px] px-6 py-24">
        <div className="max-w-xl">
          <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#F4F4F5] sm:text-3xl">
            Perguntas frequentes
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#B5BAC4]">
            Respostas diretas sobre o funcionamento atual e a evolução planejada da plataforma.
          </p>
        </div>

        <div className="mt-10 divide-y divide-[#292E38] border-y border-[#292E38]">
          {FAQ_ITEMS.map((item, index) => {
            const isOpen = openIndex === index;
            return (
              <div key={item.question}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? null : index)}
                  className="flex w-full items-center justify-between gap-4 py-5 text-left cursor-pointer group"
                >
                  <span className="font-display text-base font-medium text-[#F4F4F5] group-hover:text-white transition-colors">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 text-[#8E95A2] transition-transform duration-150',
                      isOpen && 'rotate-180 text-[#F4F4F5]'
                    )}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <p className="max-w-3xl pb-6 text-sm leading-relaxed text-[#B5BAC4]">
                    {item.answer}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
