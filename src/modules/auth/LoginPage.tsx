import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from './AuthLayout';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { Alert, Button, Input } from '@/src/components/ui';
import { useAuth } from '@/src/hooks/useAuth';
import { sanitizeRedirectPath } from '@/src/lib/navigation';
import { isValidEmail } from '@/src/lib/validation';
import { APP_ROUTES } from '@/src/types/routes';

interface LoginLocationState {
  from?: unknown;
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, session, loading, authError, clearAuthError, signIn, supabaseStatus } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const locationState = (location.state as LoginLocationState | null) ?? null;
  const redirectTarget = sanitizeRedirectPath(locationState?.from, APP_ROUTES.dashboard);

  if (!loading && user && session && !submitting) {
    return <Navigate to={redirectTarget} replace />;
  }

  const displayedError = error ?? authError;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting || loading) return;
    setError(null);
    clearAuthError();

    if (!isValidEmail(email)) {
      setError('Informe um endereço de e-mail válido.');
      return;
    }
    if (!password) {
      setError('Informe sua senha para continuar.');
      return;
    }

    setSubmitting(true);
    const result = await signIn(email, password);
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error ?? 'Não foi possível entrar agora.');
      return;
    }

    navigate(redirectTarget, { replace: true });
  };

  return (
    <AuthLayout
      title="Acessar sua conta"
      description="Entre com seu e-mail e senha para gerenciar seu estabelecimento."
      footer={
        <>
          Ainda não possui conta?{' '}
          <Link to={APP_ROUTES.register} className="font-medium text-[#F4F4F5] hover:underline">
            Criar conta
          </Link>
        </>
      }
    >
      <PageMeta
        title="Entrar — BREVIO"
        description="Acesse sua conta BREVIO para gerenciar seu estabelecimento."
        noindex={true}
        canonicalPath={APP_ROUTES.login}
      />
      {!supabaseStatus.configured && (
        <Alert tone="warning" title="Conexão com Supabase pendente" className="mb-5">
          Configure <span className="font-mono text-xs text-[#F4F4F5]">VITE_SUPABASE_URL</span> e{' '}
          <span className="font-mono text-xs text-[#F4F4F5]">VITE_SUPABASE_ANON_KEY</span> para
          ativar a autenticação real.
        </Alert>
      )}

      {displayedError && (
        <Alert tone="danger" className="mb-5">
          {displayedError}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <Input
          label="E-mail"
          type="email"
          name="email"
          autoComplete="email"
          placeholder="voce@empresa.com.br"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <Input
          label="Senha"
          type="password"
          name="password"
          autoComplete="current-password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <div className="flex justify-end">
          <Link
            to={APP_ROUTES.forgotPassword}
            className="text-xs font-medium text-[#B5BAC4] hover:text-[#F4F4F5] transition-colors"
          >
            Esqueci minha senha
          </Link>
        </div>

        <Button
          type="submit"
          size="lg"
          loading={submitting}
          disabled={loading}
          className="mt-2 w-full"
        >
          Entrar
        </Button>
      </form>
    </AuthLayout>
  );
}
