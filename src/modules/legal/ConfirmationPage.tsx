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
    <div className="flex min-h-screen flex-col bg-[#101114] text-[#F4F4F5]">
      <PageMeta
        title="Confirmação — BREVIO"
        description="Confirmação de operação concluída na plataforma BREVIO."
        noindex={true}
        canonicalPath={APP_ROUTES.confirmation}
      />
      <PublicHeader />

      <main className="flex flex-1 items-center justify-center px-6 py-24">
        <div className="w-full max-w-lg rounded-lg border border-[#292E38] bg-[#191C22] p-8 text-center">
          {isVerified ? (
            <>
              <CheckCircle2
                className="mx-auto h-8 w-8 text-[#4ADE80]"
                aria-hidden="true"
              />
              <h1 className="mt-4 font-display text-2xl font-semibold text-[#F4F4F5]">
                {state?.title ?? 'Operação concluída'}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#B5BAC4]">
                {state?.message ?? 'Sua solicitação foi processada com segurança.'}
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link
                  to={state?.nextTo ?? APP_ROUTES.home}
                  className="inline-flex h-11 items-center justify-center rounded-md bg-[#F4F4F5] px-6 text-sm font-medium text-[#101114] hover:bg-[#E4E4E7] transition-colors"
                >
                  {state?.nextLabel ?? 'Continuar'}
                </Link>
              </div>
            </>
          ) : (
            <>
              <h1 className="font-display text-xl font-semibold text-[#F4F4F5]">
                Nenhuma operação pendente
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#B5BAC4]">
                Esta página é exibida somente após a validação real de um cadastro ou solicitação.
              </p>
              <div className="mt-8">
                <Link
                  to={APP_ROUTES.home}
                  className="inline-flex h-11 items-center justify-center rounded-md border border-[#292E38] bg-[#101114] px-6 text-sm font-medium text-[#F4F4F5] hover:bg-[#20242C] transition-colors"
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
