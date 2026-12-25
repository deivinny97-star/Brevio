import { useMemo } from 'react';
import { PublicHeader } from '@/src/components/layout/PublicHeader';
import { PublicFooter } from '@/src/components/layout/PublicFooter';
import { Breadcrumbs, buildBreadcrumbJsonLd } from '@/src/components/seo/Breadcrumbs';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { Alert, Card, CardHeader } from '@/src/components/ui';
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
    <div className="flex min-h-screen flex-col bg-[#101114] text-[#F4F4F5]">
      <PageMeta
        title="Contato e Suporte — BREVIO"
        description="Informações sobre canais de atendimento e disponibilidade de suporte da plataforma BREVIO."
        canonicalPath={APP_ROUTES.contact}
        structuredData={structuredData}
      />
      <PublicHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-16">
        <Breadcrumbs items={BREADCRUMBS} />

        <h1 className="font-display text-3xl font-semibold tracking-[-0.02em] text-[#F4F4F5]">
          Contato e atendimento
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#B5BAC4]">
          Esta página centraliza os canais oficiais de suporte, atendimento comercial e solicitações
          de privacidade da BREVIO.
        </p>

        <Alert tone="info" title="Canais e prazos aguardando definição operacional" className="mt-8">
          Para evitar informações fictícias, nenhum e-mail, telefone, horário de atendimento, SLA de
          resposta ou endereço físico foi preenchido automaticamente. Defina os dados oficiais antes
          do lançamento comercial.
        </Alert>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader
              title="Prazo e horário de resposta"
              description="Será exibido de forma visível assim que a operação de suporte definir o SLA real."
            />
            <p className="mt-5 border-t border-[#292E38] pt-4 text-sm text-[#8E95A2]">
              Status: aguardando definição oficial.
            </p>
          </Card>

          <Card>
            <CardHeader
              title="Localização física"
              description="Nenhum endereço ou mapa é exibido enquanto não houver sede presencial confirmada para atendimento ao público."
            />
            <p className="mt-5 border-t border-[#292E38] pt-4 text-sm text-[#8E95A2]">
              Atendimento presencial: não informado nesta etapa.
            </p>
          </Card>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
