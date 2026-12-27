import { Check, Package, ShieldCheck } from 'lucide-react';

export function FeaturesBentoSection() {
  return (
    <section id="recursos" className="border-b border-[#262A33] bg-[#0B0C0F]">
      <div className="mx-auto max-w-[1200px] px-5 py-20 sm:px-6 lg:py-28">
        <div className="max-w-2xl">
          <p className="pub-reveal-line text-sm font-medium text-[#9DB38F]">Recursos</p>
          <h2
            className="pub-reveal-line pub-title-gradient mt-3 text-[clamp(2rem,4vw,3.15rem)] leading-[1.08] [text-wrap:balance]"
            style={{ ['--reveal-delay' as string]: '60ms' }}
          >
            Tudo o que o dia a dia pede, sem <span className="pub-serif">excesso</span>.
          </h2>
          <p
            className="pub-reveal-line mt-4 text-base leading-relaxed text-[#B5BAC4]"
            style={{ ['--reveal-delay' as string]: '120ms' }}
          >
            Telas diretas pensadas para quem atende o cliente e gerencia o negócio ao mesmo tempo.
          </p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-12">
          {/* Card 1 — Agenda (largo) */}
          <article className="pub-surface-card flex flex-col justify-between rounded-2xl p-6 sm:p-7 lg:col-span-7">
            <div className="rounded-xl border border-[#262A33] bg-[#0B0C0F] p-4 sm:p-5">
              <div className="flex items-center justify-between text-xs text-[#B5BAC4]">
                <span>Agenda da tarde</span>
                <span className="text-[#9DB38F]">Sem conflitos</span>
              </div>
              <div className="mt-4 space-y-2.5">
                {[
                  { time: '14:00', name: 'Carlos Mendes', detail: 'Corte + barba', status: 'Confirmado' },
                  { time: '15:00', name: 'Fernanda Lima', detail: 'Limpeza de pele', status: 'Em atendimento' },
                  { time: '16:00', name: 'Horário disponível', detail: 'Pronto para encaixe', status: 'Livre' },
                ].map((slot) => (
                  <div
                    key={slot.time}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#262A33] bg-[#14161B] px-3.5 py-2.5 text-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="tabular-nums text-xs text-[#B5BAC4]">{slot.time}</span>
                      <span className="font-medium text-[#F4F4F5] truncate">{slot.name}</span>
                      <span className="hidden sm:inline text-xs text-[#B5BAC4]">· {slot.detail}</span>
                    </div>
                    <span
                      className={
                        slot.status === 'Livre'
                          ? 'text-xs text-[#B5BAC4]'
                          : 'text-xs font-medium text-[#9DB38F]'
                      }
                    >
                      {slot.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6">
              <h3 className="text-xl text-[#F4F4F5]">Agenda protegida contra choque de horário</h3>
              <p className="mt-2 text-base leading-relaxed text-[#B5BAC4]">
                Cadastre horários de atendimento, pausas e feriados. O sistema impede reservas duplicadas automaticamente.
              </p>
            </div>
          </article>

          {/* Card 2 — Vendas rápidas (etiquetas brancas inclinadas como acabamento da referência) */}
          <article className="pub-surface-card flex flex-col justify-between rounded-2xl p-6 sm:p-7 lg:col-span-5">
            <div className="flex min-h-[196px] flex-col justify-center gap-3 overflow-hidden rounded-xl border border-[#262A33] bg-[#0B0C0F] p-5">
              {[
                { label: 'Venda #204 · Pix', amount: 'R$ 127,90', shift: '-rotate-2' },
                { label: 'Venda #205 · Cartão', amount: 'R$ 89,00', shift: 'rotate-1 sm:translate-x-3' },
                { label: 'Venda #206 · Dinheiro', amount: 'R$ 45,00', shift: '-rotate-1' },
              ].map((sale) => (
                <div
                  key={sale.label}
                  className={`flex items-center justify-between rounded-lg bg-[#F4F4F5] px-4 py-2.5 text-sm font-medium text-[#101114] shadow-lg transition-transform duration-200 ${sale.shift}`}
                >
                  <span>{sale.label}</span>
                  <span className="tabular-nums font-semibold">{sale.amount}</span>
                </div>
              ))}
            </div>

            <div className="mt-6">
              <h3 className="text-xl text-[#F4F4F5]">Vendas registradas em segundos</h3>
              <p className="mt-2 text-base leading-relaxed text-[#B5BAC4]">
                Escolha itens, forma de pagamento e finalize sem planilhas ou papelada solta no caixa.
              </p>
            </div>
          </article>

          {/* Card 3 — Mini gráfico */}
          <article className="pub-surface-card flex flex-col justify-between rounded-2xl p-6 sm:p-7 lg:col-span-4">
            <div className="rounded-xl border border-[#262A33] bg-[#0B0C0F] p-4">
              <div className="flex items-center justify-between text-xs text-[#B5BAC4]">
                <span>Entradas do mês</span>
                <span className="tabular-nums font-medium text-[#9DB38F]">R$ 12.480,00</span>
              </div>
              <svg
                viewBox="0 0 240 84"
                fill="none"
                className="mt-4 h-20 w-full"
                role="img"
                aria-label="Gráfico ilustrativo de evolução de entradas"
              >
                <defs>
                  <linearGradient id="brevio-mini-chart-area" x1="0" y1="0" x2="0" y2="84" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#9DB38F" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#0B0C0F" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <line x1="0" y1="24" x2="240" y2="24" stroke="#262A33" strokeDasharray="3 4" />
                <line x1="0" y1="54" x2="240" y2="54" stroke="#262A33" strokeDasharray="3 4" />
                <path
                  d="M0 66 L36 58 L72 62 L108 42 L144 48 L180 28 L216 32 L240 16 L240 84 L0 84 Z"
                  fill="url(#brevio-mini-chart-area)"
                />
                <path
                  d="M0 66 L36 58 L72 62 L108 42 L144 48 L180 28 L216 32 L240 16"
                  stroke="#F4F4F5"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="240" cy="16" r="3.5" fill="#9DB38F" />
              </svg>
            </div>

            <div className="mt-6">
              <h3 className="text-xl text-[#F4F4F5]">Resumo financeiro direto</h3>
              <p className="mt-2 text-base leading-relaxed text-[#B5BAC4]">
                Enxergue entradas, saídas e o movimento do período com comparação fácil.
              </p>
            </div>
          </article>

          {/* Card 4 — Estoque */}
          <article className="pub-surface-card flex flex-col justify-between rounded-2xl p-6 sm:p-7 lg:col-span-4">
            <div className="space-y-2.5 rounded-xl border border-[#262A33] bg-[#0B0C0F] p-4">
              {[
                { name: 'Café torrado 500g', qty: '3 un.', alert: true },
                { name: 'Óleo 5W30 sintético', qty: '18 un.', alert: false },
                { name: 'Shampoo neutro', qty: '2 un.', alert: true },
              ].map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between gap-2 border-b border-[#262A33] pb-2.5 last:border-b-0 last:pb-0 text-sm"
                >
                  <span className="inline-flex items-center gap-2 text-[#F4F4F5] min-w-0 truncate">
                    <Package className="h-3.5 w-3.5 shrink-0 text-[#B5BAC4]" aria-hidden="true" />
                    <span className="truncate">{item.name}</span>
                  </span>
                  <span
                    className={
                      item.alert
                        ? 'shrink-0 tabular-nums text-xs font-medium text-[#9DB38F]'
                        : 'shrink-0 tabular-nums text-xs text-[#B5BAC4]'
                    }
                  >
                    {item.qty}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-6">
              <h3 className="text-xl text-[#F4F4F5]">Estoque sob controle</h3>
              <p className="mt-2 text-base leading-relaxed text-[#B5BAC4]">
                Histórico de cada entrada e saída para você saber exatamente o que tem na prateleira.
              </p>
            </div>
          </article>

          {/* Card 5 — Equipe e permissões */}
          <article className="pub-surface-card flex flex-col justify-between rounded-2xl p-6 sm:p-7 lg:col-span-4">
            <div className="space-y-2.5 rounded-xl border border-[#262A33] bg-[#0B0C0F] p-4">
              {[
                { role: 'Proprietário', access: 'Acesso completo' },
                { role: 'Gerente', access: 'Equipe e relatórios' },
                { role: 'Funcionário', access: 'Rotina diária' },
              ].map((row) => (
                <div
                  key={row.role}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#262A33] bg-[#14161B] px-3 py-2 text-sm"
                >
                  <span className="inline-flex items-center gap-2 font-medium text-[#F4F4F5]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#9DB38F]" aria-hidden="true" />
                    {row.role}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-[#B5BAC4]">
                    <Check className="h-3 w-3 text-[#9DB38F]" aria-hidden="true" />
                    {row.access}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-6">
              <h3 className="text-xl text-[#F4F4F5]">Cada pessoa vê o que precisa</h3>
              <p className="mt-2 text-base leading-relaxed text-[#B5BAC4]">
                Controle simples por função e dados totalmente separados entre estabelecimentos.
              </p>
            </div>
          </article>
        </div>

        <p className="mt-6 text-center text-xs text-[#B5BAC4]">
          Exemplos ilustrativos de uso dentro do painel.
        </p>
      </div>
    </section>
  );
}
