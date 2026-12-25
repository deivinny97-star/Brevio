import { AppShell } from '@/src/components/layout/AppShell';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { Alert, Card, CardHeader } from '@/src/components/ui';
import { useAuth } from '@/src/hooks/useAuth';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import { BUSINESS_ROLE_LABELS } from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';

export function SettingsPage() {
  const { user, supabaseStatus } = useAuth();
  const { activeBusiness, businesses } = useActiveBusiness();

  return (
    <AppShell breadcrumb="Conta" title="Configurações">
      <PageMeta
        title="Configurações da conta — BREVIO"
        description="Configurações privadas de perfil e integração da sua conta BREVIO."
        noindex={true}
        canonicalPath={APP_ROUTES.settings}
      />
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <Card>
          <CardHeader
            title="Perfil do usuário"
            description="Gerenciado pela tabela public.profiles com acesso restrito ao próprio titular."
          />
          <div className="mt-6 grid gap-4 border-t border-[#292E38] pt-6 sm:grid-cols-2 text-sm">
            <div>
              <p className="text-xs text-[#8E95A2]">E-mail autenticado</p>
              <p className="mt-1 font-medium text-[#F4F4F5]">{user?.email ?? 'Não autenticado'}</p>
            </div>
            <div>
              <p className="text-xs text-[#8E95A2]">Identificador da conta (UUID)</p>
              <p className="mt-1 font-mono text-xs text-[#B5BAC4]">{user?.id ?? '—'}</p>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Contexto multiestabelecimento"
            description="A seleção ativa organiza apenas a navegação; toda operação continua validada no banco via RLS."
          />
          <div className="mt-6 grid gap-4 border-t border-[#292E38] pt-6 sm:grid-cols-3 text-sm">
            <div>
              <p className="text-xs text-[#8E95A2]">Estabelecimento ativo</p>
              <p className="mt-1 font-medium text-[#F4F4F5]">
                {activeBusiness?.name ?? 'Nenhum selecionado'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#8E95A2]">Papel no estabelecimento</p>
              <p className="mt-1 text-[#B5BAC4]">
                {activeBusiness ? BUSINESS_ROLE_LABELS[activeBusiness.role] : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#8E95A2]">Vínculos autorizados</p>
              <p className="mt-1 tabular-nums text-[#B5BAC4]">{businesses.length}</p>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Integração de infraestrutura"
            description="As credenciais administrativas do servidor nunca são expostas no navegador."
          />
          <div className="mt-6 border-t border-[#292E38] pt-6">
            {supabaseStatus.configured ? (
              <Alert tone="success" title="Variáveis públicas detectadas">
                O cliente Supabase está configurado utilizando apenas a chave pública anônima.
              </Alert>
            ) : (
              <Alert tone="warning" title="Variáveis públicas pendentes">
                {supabaseStatus.reason} Consulte{' '}
                <span className="font-mono text-xs text-[#F4F4F5]">.env.example</span> e{' '}
                <span className="font-mono text-xs text-[#F4F4F5]">supabase/README.md</span> para
                conectar seu projeto com segurança.
              </Alert>
            )}
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
