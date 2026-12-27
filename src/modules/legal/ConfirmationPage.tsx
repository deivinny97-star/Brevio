import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { PublicHeader } from '@/src/components/layout/PublicHeader';
import { PublicFooter } from '@/src/components/layout/PublicFooter';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { APP_ROUTES } from '@/src/types/routes';

interface ConfirmationLocationState {
  verified?: boolean;
  title?: string;
  message?: string;
  nextLabel?: string;
  nextTo?: string;
}

/**
 * Página de confirmação / obrigado (noindex, sem dados pessoais na URL).
 * Exibe mensagem de sucesso somente quando recebeu `state.verified === true`
 * de uma operação realmente concluída.
 */
export function ConfirmationPage() {
  const location = useLocation();
  const state = (location.state as ConfirmationLocationState | null) ?? null;
  const isVerified = Boolean(state?.verified);

  return (
    <div className="brevio-public flex min-h-screen flex-col bg-[#0B0C0F] text-[#F4F4F5]">
      <PageMeta
        title="Confirmação — BREVIO"
        description="Confirmação de operação concluída na plataforma BREVIO."
        noindex={true}
        canonicalPath={APP_ROUTES.confirmation}
      />
      <PublicHeader />

      <main className="flex flex-1 items-center justify-center px-5 py-20 sm:px-6">
        <div className="pub-glass w-full max-w-lg rounded-2xl p-8 text-center shadow-[0_24px_70px_rgba(0,0,0,0.55)]">
          {isVerified ? (
            <>
              <CheckCircle2
                className="mx-auto h-9 w-9 text-[#9DB38F]"
                aria-hidden="true"
              />
              <h1 className="pub-title-gradient mt-4 text-2xl font-semibold">
                {state?.title ?? 'Operação concluída'}
              </h1>
              <p className="mt-3 text-base leading-relaxed text-[#B5BAC4]">
                {state?.message ?? 'Sua solicitação foi processada com segurança.'}
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link
                  to={state?.nextTo ?? APP_ROUTES.home}
                  className="inline-flex h-12 items-center justify-center rounded-lg bg-[#F4F4F5] px-6 text-sm font-semibold text-[#101114] hover:bg-[#E4E4E7] transition-colors"
                >
                  {state?.nextLabel ?? 'Continuar'}
                </Link>
              </div>
            </>
          ) : (
            <>
              <h1 className="pub-title-gradient text-2xl font-semibold">
                Nenhuma operação pendente
              </h1>
              <p className="mt-3 text-base leading-relaxed text-[#B5BAC4]">
                Esta página é exibida somente após a validação real de um cadastro ou solicitação.
              </p>
              <div className="mt-8">
                <Link
                  to={APP_ROUTES.home}
                  className="inline-flex h-12 items-center justify-center rounded-lg border border-[#262A33] bg-[#0B0C0F] px-6 text-sm font-medium text-[#F4F4F5] hover:bg-[#14161B] transition-colors"
                >
                  Voltar ao início
                </Link>
              </div>
            </>
          )}
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
