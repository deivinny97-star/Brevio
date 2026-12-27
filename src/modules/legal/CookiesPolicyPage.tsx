import { useMemo } from 'react';
import { PublicHeader } from '@/src/components/layout/PublicHeader';
import { PublicFooter } from '@/src/components/layout/PublicFooter';
import { Breadcrumbs, buildBreadcrumbJsonLd } from '@/src/components/seo/Breadcrumbs';
import { PageMeta } from '@/src/components/seo/PageMeta';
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
    <div className="brevio-public flex min-h-screen flex-col bg-[#0B0C0F] text-[#F4F4F5]">
      <PageMeta
        title="Política de Cookies — BREVIO"
        description="Consulte quais cookies e chaves de armazenamento são usados pela BREVIO e gerencie suas preferências de consentimento."
        canonicalPath={APP_ROUTES.cookies}
        structuredData={structuredData}
      />
      <PublicHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-14 sm:px-6 sm:py-20">
        <Breadcrumbs items={BREADCRUMBS} />

        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium text-[#9DB38F]">Privacidade</p>
            <h1 className="pub-title-gradient mt-2 text-[clamp(2rem,4.5vw,3.1rem)] leading-[1.08]">
              Política de <span className="pub-serif">Cookies</span>.
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#B5BAC4]">
              A plataforma funciona normalmente mesmo quando cookies opcionais são rejeitados.
              Rastreadores não essenciais permanecem bloqueados até autorização explícita.
            </p>
          </div>
          <button
            type="button"
            onClick={openPreferencesModal}
            className="inline-flex h-11 shrink-0 items-center justify-center rounded-lg border border-[#262A33] bg-[#14161B] px-5 text-sm font-medium text-[#F4F4F5] transition-colors hover:border-[#B5BAC4] cursor-pointer whitespace-nowrap"
          >
            Gerenciar preferências
          </button>
        </div>

        <div className="mt-8 rounded-2xl border border-[#262A33] bg-[#14161B] p-6 text-base text-[#B5BAC4]">
          <p className="font-semibold text-[#F4F4F5]">Sua escolha atual</p>
          {preferences ? (
            <p className="mt-2 leading-relaxed">
              Necessários: <span className="text-[#9DB38F]">ativos</span> · Funcionais:{' '}
              <span className="text-[#F4F4F5]">{preferences.functional ? 'autorizados' : 'rejeitados'}</span>{' '}
              · Analíticos:{' '}
              <span className="text-[#F4F4F5]">{preferences.analytics ? 'autorizados' : 'rejeitados'}</span>{' '}
              · Publicitários:{' '}
              <span className="text-[#F4F4F5]">{preferences.marketing ? 'autorizados' : 'rejeitados'}</span>
            </p>
          ) : (
            <p className="mt-2 leading-relaxed">
              Você ainda não registrou uma preferência. Somente o armazenamento estritamente
              necessário está em uso.
            </p>
          )}
        </div>

        <section className="mt-12">
          <h2 className="mb-5 text-xl font-semibold text-[#F4F4F5]">
            Tecnologias de armazenamento utilizadas ou previstas
          </h2>
          <div className="overflow-x-auto rounded-2xl border border-[#262A33] bg-[#14161B]">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#262A33] text-xs font-medium text-[#B5BAC4]">
                  <th className="px-5 py-4">Identificador</th>
                  <th className="px-5 py-4">Origem</th>
                  <th className="px-5 py-4">Categoria</th>
                  <th className="px-5 py-4">Finalidade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262A33]">
                {COOKIE_INVENTORY.map((row) => (
                  <tr key={row.name}>
                    <td className="px-5 py-4 font-mono text-xs text-[#F4F4F5]">{row.name}</td>
                    <td className="px-5 py-4 text-xs text-[#B5BAC4]">{row.provider}</td>
                    <td className="px-5 py-4 text-xs text-[#F4F4F5]">{row.category}</td>
                    <td className="px-5 py-4 text-xs leading-relaxed text-[#B5BAC4]">{row.purpose}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
