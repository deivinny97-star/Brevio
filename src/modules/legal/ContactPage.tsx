import { useMemo } from 'react';
import { Clock, Info, MapPin } from 'lucide-react';
import { PublicHeader } from '@/src/components/layout/PublicHeader';
import { PublicFooter } from '@/src/components/layout/PublicFooter';
import { Breadcrumbs, buildBreadcrumbJsonLd } from '@/src/components/seo/Breadcrumbs';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { APP_ROUTES } from '@/src/types/routes';

const BREADCRUMBS = [
  { label: 'Início', to: APP_ROUTES.home },
  { label: 'Contato' },
];

export function ContactPage() {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const structuredData = useMemo(
    () => (origin ? buildBreadcrumbJsonLd(BREADCRUMBS, origin) : undefined),
    [origin]
  );

  return (
    <div className="brevio-public flex min-h-screen flex-col bg-[#0B0C0F] text-[#F4F4F5]">
      <PageMeta
        title="Contato e Suporte — BREVIO"
        description="Informações sobre canais de atendimento e disponibilidade de suporte da plataforma BREVIO."
        canonicalPath={APP_ROUTES.contact}
        structuredData={structuredData}
      />
      <PublicHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-14 sm:px-6 sm:py-20">
        <Breadcrumbs items={BREADCRUMBS} />

        <p className="text-sm font-medium text-[#9DB38F]">Atendimento</p>
        <h1 className="pub-title-gradient mt-2 text-[clamp(2rem,4.5vw,3.2rem)] leading-[1.08] [text-wrap:balance]">
          Contato e <span className="pub-serif">atendimento</span>.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#B5BAC4]">
          Esta página centraliza os canais oficiais de suporte, atendimento comercial e solicitações
          de privacidade da BREVIO.
        </p>

        <div className="mt-8 flex items-start gap-3 rounded-2xl border border-[#262A33] bg-[#14161B] p-5 text-sm text-[#B5BAC4] sm:p-6">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#9DB38F]" aria-hidden="true" />
          <div>
            <p className="font-semibold text-[#F4F4F5]">
              Canais e prazos aguardando definição operacional
            </p>
            <p className="mt-1.5 leading-relaxed">
              Para evitar informações fictícias, nenhum e-mail, telefone, horário de atendimento, SLA de
              resposta ou endereço físico foi preenchido automaticamente. Defina os dados oficiais antes
              do lançamento comercial.
            </p>
          </div>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2">
          <article className="pub-surface-card rounded-2xl p-6 sm:p-7">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#262A33] bg-[#0B0C0F]">
              <Clock className="h-4 w-4 text-[#9DB38F]" aria-hidden="true" />
            </span>
            <h2 className="mt-5 text-lg font-semibold text-[#F4F4F5]">
              Prazo e horário de resposta
            </h2>
            <p className="mt-2 text-base leading-relaxed text-[#B5BAC4]">
              Será exibido de forma visível assim que a operação de suporte definir o SLA real.
            </p>
            <p className="mt-5 border-t border-[#262A33] pt-4 text-sm text-[#B5BAC4]">
              Status: aguardando definição oficial.
            </p>
          </article>

          <article className="pub-surface-card rounded-2xl p-6 sm:p-7">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#262A33] bg-[#0B0C0F]">
              <MapPin className="h-4 w-4 text-[#9DB38F]" aria-hidden="true" />
            </span>
            <h2 className="mt-5 text-lg font-semibold text-[#F4F4F5]">
              Localização física
            </h2>
            <p className="mt-2 text-base leading-relaxed text-[#B5BAC4]">
              Nenhum endereço ou mapa é exibido enquanto não houver sede presencial confirmada para atendimento ao público.
            </p>
            <p className="mt-5 border-t border-[#262A33] pt-4 text-sm text-[#B5BAC4]">
              Atendimento presencial: não informado nesta etapa.
            </p>
          </article>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
