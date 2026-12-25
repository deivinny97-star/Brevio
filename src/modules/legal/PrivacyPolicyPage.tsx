import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { PublicHeader } from '@/src/components/layout/PublicHeader';
import { PublicFooter } from '@/src/components/layout/PublicFooter';
import { Breadcrumbs, buildBreadcrumbJsonLd } from '@/src/components/seo/Breadcrumbs';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { Alert } from '@/src/components/ui';
import { APP_ROUTES } from '@/src/types/routes';

const BREADCRUMBS = [
  { label: 'Início', to: APP_ROUTES.home },
  { label: 'Política de Privacidade' },
];

export function PrivacyPolicyPage() {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const structuredData = useMemo(
    () => (origin ? buildBreadcrumbJsonLd(BREADCRUMBS, origin) : undefined),
    [origin]
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#101114] text-[#F4F4F5]">
      <PageMeta
        title="Política de Privacidade — BREVIO"
        description="Entenda como a BREVIO estrutura o tratamento de dados pessoais, segurança, direitos dos titulares e princípios da LGPD."
        canonicalPath={APP_ROUTES.privacy}
        structuredData={structuredData}
      />
      <PublicHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-16">
        <Breadcrumbs items={BREADCRUMBS} />

        <h1 className="font-display text-3xl font-semibold tracking-[-0.02em] text-[#F4F4F5]">
          Política de Privacidade
        </h1>
        <p className="mt-3 text-sm text-[#8E95A2]">
          Estrutura inicial preparada conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD).
        </p>

        <Alert tone="warning" title="Documento em preparação para revisão jurídica" className="mt-8">
          Antes da operação comercial, este texto deve ser revisado por assessoria jurídica e
          atualizado com a razão social, CNPJ, endereço (se aplicável), bases legais definitivas e
          canal oficial do Encarregado (DPO).
        </Alert>

        <div className="mt-10 space-y-10 text-sm leading-relaxed text-[#B5BAC4]">
          <section className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-[#F4F4F5]">
              1. Dados pessoais previstos no tratamento
            </h2>
            <p>
              Quando os módulos de autenticação e gestão forem ativados com o banco de dados
              configurado, a plataforma poderá tratar:
            </p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Dados de conta e perfil: nome completo, e-mail, telefone e identificador UUID.</li>
              <li>Dados do estabelecimento: nome comercial, telefone, e-mail, cidade, estado e documento empresarial quando informado.</li>
              <li>Dados de registros operacionais inseridos pelo próprio cliente (ex.: clientes finais e histórico de atendimentos).</li>
              <li>Preferências de consentimento de cookies e logs administrativos essenciais de segurança.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-[#F4F4F5]">
              2. Finalidades
            </h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Permitir autenticação segura, gestão de sessão e recuperação de acesso.</li>
              <li>Operar o isolamento de dados por estabelecimento e permissões por papel.</li>
              <li>Manter auditoria básica de operações administrativas relevantes.</li>
              <li>Medir uso de páginas públicas somente se o visitante autorizar cookies analíticos.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-[#F4F4F5]">
              3. Fornecedores e compartilhamento
            </h2>
            <p>
              Nenhum dado é vendido a terceiros. As categorias de infraestrutura previstas são:
            </p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li><strong>Supabase:</strong> infraestrutura prevista para autenticação, banco PostgreSQL e armazenamento (quando configurado pelo operador do sistema).</li>
              <li><strong>Google Analytics 4:</strong> somente se um ID oficial for configurado e mediante consentimento explícito em páginas públicas (sem parâmetros de consulta, dados pessoais, rotas privadas ou relatórios de erro). O prazo de retenção no GA4 deve ser definido no painel da ferramenta antes da entrada em produção.</li>
              <li><strong>Mercado Pago (etapa futura):</strong> previsto para cobrança de assinaturas em fase posterior, sem coleta ativa nesta versão.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-[#F4F4F5]">
              4. Retenção e segurança
            </h2>
            <p>
              A arquitetura prevê isolamento lógico por estabelecimento (Row Level Security),
              comunicação protegida por HTTPS, ausência de segredos administrativos no navegador e
              auditoria sem gravação de senhas ou tokens. Prazos formais de retenção e descarte
              serão definidos antes da entrada em produção.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-[#F4F4F5]">
              5. Direitos dos titulares
            </h2>
            <p>
              Conforme a LGPD, titulares podem solicitar confirmação de tratamento, acesso,
              correção, eliminação quando cabível, portabilidade e revogação de consentimento.
              Preferências de cookies podem ser alteradas imediatamente na{' '}
              <Link to={APP_ROUTES.cookies} className="text-[#F4F4F5] underline underline-offset-4">
                Política de Cookies
              </Link>
              .
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-[#F4F4F5]">
              6. Canal de contato para privacidade
            </h2>
            <p>
              O e-mail oficial do Encarregado de Dados (DPO) e o prazo formal de atendimento serão
              publicados nesta seção e na página de{' '}
              <Link to={APP_ROUTES.contact} className="text-[#F4F4F5] underline underline-offset-4">
                Contato
              </Link>{' '}
              antes do lançamento comercial.
            </p>
          </section>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
