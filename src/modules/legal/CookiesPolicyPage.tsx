import { useMemo } from 'react';
import { PublicHeader } from '@/src/components/layout/PublicHeader';
import { PublicFooter } from '@/src/components/layout/PublicFooter';
import { Breadcrumbs, buildBreadcrumbJsonLd } from '@/src/components/seo/Breadcrumbs';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { Button, DataTable, type TableColumn } from '@/src/components/ui';
import { useConsent } from '@/src/app/providers/ConsentProvider';
import { APP_ROUTES } from '@/src/types/routes';

interface CookieItem {
  name: string;
  provider: string;
  category: string;
  purpose: string;
}

const COOKIE_INVENTORY: CookieItem[] = [
  {
    name: 'brevio_cookie_consent_v1',
    provider: 'BREVIO (localStorage)',
    category: 'Necessário',
    purpose: 'Armazena sua escolha de aceitação, rejeição ou personalização de cookies.',
  },
  {
    name: 'sb-*-auth-token',
    provider: 'Supabase Auth (quando configurado)',
    category: 'Necessário',
    purpose: 'Mantém a sessão autenticada do usuário com segurança.',
  },
  {
    name: 'brevio_selected_segment_draft',
    provider: 'BREVIO (localStorage)',
    category: 'Funcional',
    purpose: 'Lembra o segmento selecionado durante a etapa inicial de configuração.',
  },
  {
    name: '_ga / _ga_*',
    provider: 'Google Analytics 4 (opcional)',
    category: 'Analítico',
    purpose: 'Medição agregada de visitas públicas somente após consentimento explícito e configuração de ID real.',
  },
];

const COLUMNS: TableColumn<CookieItem>[] = [
  {
    key: 'name',
    header: 'Identificador',
    render: (row) => <span className="font-mono text-xs text-[#F4F4F5]">{row.name}</span>,
  },
  {
    key: 'provider',
    header: 'Origem',
    render: (row) => <span className="text-xs text-[#B5BAC4]">{row.provider}</span>,
  },
  {
    key: 'category',
    header: 'Categoria',
    render: (row) => <span className="text-xs text-[#F4F4F5]">{row.category}</span>,
  },
  {
    key: 'purpose',
    header: 'Finalidade',
    render: (row) => <span className="text-xs text-[#B5BAC4]">{row.purpose}</span>,
  },
];

const BREADCRUMBS = [
  { label: 'Início', to: APP_ROUTES.home },
  { label: 'Política de Cookies' },
];

export function CookiesPolicyPage() {
  const { openPreferencesModal, preferences } = useConsent();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const structuredData = useMemo(
    () => (origin ? buildBreadcrumbJsonLd(BREADCRUMBS, origin) : undefined),
    [origin]
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#101114] text-[#F4F4F5]">
      <PageMeta
        title="Política de Cookies — BREVIO"
        description="Consulte quais cookies e chaves de armazenamento são usados pela BREVIO e gerencie suas preferências de consentimento."
        canonicalPath={APP_ROUTES.cookies}
        structuredData={structuredData}
      />
      <PublicHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-16">
        <Breadcrumbs items={BREADCRUMBS} />

        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-[-0.02em] text-[#F4F4F5]">
              Política de Cookies
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#B5BAC4]">
              A plataforma funciona normalmente mesmo quando cookies opcionais são rejeitados.
              Rastreadores não essenciais permanecem bloqueados até autorização explícita.
            </p>
          </div>
          <Button variant="secondary" onClick={openPreferencesModal}>
            Gerenciar preferências
          </Button>
        </div>

        <div className="mt-8 rounded-lg border border-[#292E38] bg-[#191C22] p-5 text-sm text-[#B5BAC4]">
          <p className="font-medium text-[#F4F4F5]">Sua escolha atual</p>
          {preferences ? (
            <p className="mt-2">
              Necessários: <span className="text-[#F4F4F5]">ativos</span> · Funcionais:{' '}
              <span className="text-[#F4F4F5]">{preferences.functional ? 'autorizados' : 'rejeitados'}</span>{' '}
              · Analíticos:{' '}
              <span className="text-[#F4F4F5]">{preferences.analytics ? 'autorizados' : 'rejeitados'}</span>{' '}
              · Publicitários:{' '}
              <span className="text-[#F4F4F5]">{preferences.marketing ? 'autorizados' : 'rejeitados'}</span>
            </p>
          ) : (
            <p className="mt-2">
              Você ainda não registrou uma preferência. Somente o armazenamento estritamente
              necessário está em uso.
            </p>
          )}
        </div>

        <section className="mt-12">
          <h2 className="mb-5 font-display text-lg font-semibold text-[#F4F4F5]">
            Tecnologias de armazenamento utilizadas ou previstas
          </h2>
          <DataTable columns={COLUMNS} rows={COOKIE_INVENTORY} rowKey={(row) => row.name} />
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
