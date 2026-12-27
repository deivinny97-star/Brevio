import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from './AuthLayout';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { Alert, Button, Input, Spinner } from '@/src/components/ui';
import { useAuth } from '@/src/hooks/useAuth';
import { validatePassword } from '@/src/lib/validation';
import { APP_ROUTES } from '@/src/types/routes';

function extractRecoveryErrorFromUrl(search: string, hash: string): string | null {
  const cleanHash = hash.startsWith('#') ? hash.slice(1) : hash;
  const searchParams = new URLSearchParams(search);
  const hashParams = new URLSearchParams(cleanHash);

  const errorCode = hashParams.get('error_code') ?? searchParams.get('error_code');
  const errorParam = hashParams.get('error') ?? searchParams.get('error');

  if (!errorCode && !errorParam) {
    return null;
  }

  if (errorCode === 'otp_expired' || errorCode === 'token_expired') {
    return 'O link de recuperação expirou. Solicite um novo link para redefinir sua senha.';
  }

  return 'O link de recuperação é inválido ou já foi utilizado. Solicite um novo link.';
}

function hasSensitiveUrlParams(search: string, hash: string): boolean {
  const combined = `${search}&${hash}`.toLowerCase();
  return (
    combined.includes('access_token=') ||
    combined.includes('refresh_token=') ||
    combined.includes('token_hash=') ||
    combined.includes('code=') ||
    combined.includes('error=') ||
    combined.includes('error_code=') ||
    combined.includes('error_description=') ||
    combined.includes('type=recovery')
  );
}

export function ResetPasswordPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    session,
    loading,
    isPasswordRecovery,
    supabaseStatus,
    updatePassword,
    clearPasswordRecovery,
  } = useAuth();

  const [linkError] = useState<string | null>(() =>
    extractRecoveryErrorFromUrl(location.search, location.hash)
  );
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Remove tokens/códigos/erros da barra de endereço após a leitura inicial pelo SDK
  useEffect(() => {
    if (loading && !linkError) return;
    if (hasSensitiveUrlParams(window.location.search, window.location.hash)) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [loading, linkError]);

  const canReset = Boolean(!linkError && supabaseStatus.configured && (session || isPasswordRecovery));

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting || !canReset) return;
    setError(null);

    const passwordError = validatePassword(password);
    if (passwordError) {
      setError(passwordError);
      return;
    }

    if (password !== confirmPassword) {
      setError('As senhas digitadas não coincidem.');
      return;
    }

    setSubmitting(true);
    const result = await updatePassword(password);
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error ?? 'Não foi possível redefinir sua senha agora.');
      return;
    }

    setPassword('');
    setConfirmPassword('');
    clearPasswordRecovery();

    navigate(APP_ROUTES.confirmation, {
      replace: true,
      state: {
        verified: true,
        title: 'Senha redefinida',
        message: 'Sua nova senha foi salva com segurança. Você já pode acessar sua conta normalmente.',
        nextLabel: 'Acessar painel',
        nextTo: APP_ROUTES.dashboard,
      },
    });
  };

  return (
    <AuthLayout
      title="Redefinir senha"
      description="Defina uma nova senha segura para acessar sua conta BREVIO."
      footer={
        <>
          Precisa de um novo link?{' '}
          <Link to={APP_ROUTES.forgotPassword} className="font-medium text-[#F4F4F5] hover:underline">
            Solicitar recuperação
          </Link>
        </>
      }
    >
      <PageMeta
        title="Redefinir senha — BREVIO"
        description="Defina uma nova senha para sua conta na plataforma BREVIO."
        noindex={true}
        canonicalPath={APP_ROUTES.resetPassword}
      />

      {loading ? (
        <div className="flex justify-center py-8" aria-live="polite">
          <Spinner label="Validando link de recuperação..." />
        </div>
      ) : !supabaseStatus.configured ? (
        <div className="flex flex-col gap-5">
          <Alert tone="warning" title="Conexão com Supabase pendente">
            Configure <span className="font-mono text-xs text-[#F4F4F5]">VITE_SUPABASE_URL</span> e{' '}
            <span className="font-mono text-xs text-[#F4F4F5]">VITE_SUPABASE_ANON_KEY</span> para
            concluir a redefinição real de senha.
          </Alert>
          <Link
            to={APP_ROUTES.login}
            className="inline-flex h-12 w-full items-center justify-center rounded-lg border border-[#262A33] bg-[#0B0C0F] text-sm font-medium text-[#F4F4F5] hover:bg-[#14161B] transition-colors"
          >
            Voltar ao login
          </Link>
        </div>
      ) : !canReset ? (
        <div className="flex flex-col gap-5">
          <Alert tone="danger" title="Link inválido ou expirado">
            {linkError ??
              'Não foi encontrada uma sessão válida de recuperação. Solicite um novo link por e-mail para continuar.'}
          </Alert>
          <Link
            to={APP_ROUTES.forgotPassword}
            className="inline-flex h-12 w-full items-center justify-center rounded-lg bg-[#F4F4F5] text-sm font-semibold text-[#101114] hover:bg-[#E4E4E7] transition-colors"
          >
            Solicitar novo link
          </Link>
        </div>
      ) : (
        <>
          {error && (
            <Alert tone="danger" className="mb-5">
              {error}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            <Input
              label="Nova senha"
              type="password"
              name="password"
              autoComplete="new-password"
              placeholder="Mínimo de 8 caracteres"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <Input
              label="Confirmar nova senha"
              type="password"
              name="confirmPassword"
              autoComplete="new-password"
              placeholder="Repita a nova senha"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />

            <Button type="submit" size="lg" loading={submitting} className="mt-2 w-full">
              Salvar nova senha
            </Button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
