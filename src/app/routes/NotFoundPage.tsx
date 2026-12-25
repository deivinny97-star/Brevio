import { Link } from 'react-router-dom';
import { PublicHeader } from '@/src/components/layout/PublicHeader';
import { PublicFooter } from '@/src/components/layout/PublicFooter';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { APP_ROUTES } from '@/src/types/routes';

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#101114] text-[#F4F4F5]">
      <PageMeta
        title="Página não encontrada (404) — BREVIO"
        description="O endereço acessado não foi encontrado na plataforma BREVIO."
        noindex={true}
      />
      <PublicHeader />
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center">
        <p className="font-mono text-sm text-[#8E95A2]">404</p>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-[#F4F4F5]">
          Página não encontrada
        </h1>
        <p className="mt-3 max-w-md text-sm text-[#B5BAC4]">
          O endereço acessado não existe ou foi movido.
        </p>
        <Link
          to={APP_ROUTES.home}
          className="mt-8 inline-flex h-11 items-center justify-center rounded-md bg-[#F4F4F5] px-6 text-sm font-medium text-[#101114] hover:bg-[#E4E4E7] transition-colors"
        >
          Voltar para o início
        </Link>
      </main>
      <PublicFooter />
    </div>
  );
}
