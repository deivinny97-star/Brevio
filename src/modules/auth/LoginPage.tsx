import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from './AuthLayout';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { Alert, Button, Input } from '@/src/components/ui';
import { useAuth } from '@/src/hooks/useAuth';
import { sanitizeRedirectPath } from '@/src/lib/navigation';
import { isValidEmail } from '@/src/lib/validation';
import {
  getMfaStatus,
  isValidTotpCode,
  verifyTotpFactor,
  type MfaFactorSummary,
} from '@/src/services/auth/mfaService';
import { APP_ROUTES } from '@/src/types/routes';

interface LoginLocationState {
  from?: unknown;
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    session,
    loading,
    authError,
    mfaRequired,
    clearAuthError,
    refreshMfaState,
    signIn,
    signOut,
    supabaseStatus,
  } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [mfaFactors, setMfaFactors] = useState<MfaFactorSummary[]>([]);
  const [selectedFactorId, setSelectedFactorId] = useState('');
  const [loadingFactors, setLoadingFactors] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const locationState = (location.state as LoginLocationState | null) ?? null;
  const redirectTarget = sanitizeRedirectPath(locationState?.from, APP_ROUTES.dashboard);

  const showingMfaStep = Boolean(!loading && user && session && mfaRequired);

  useEffect(() => {
    if (!showingMfaStep) return;
    let cancelled = false;
    setLoadingFactors(true);
    void getMfaStatus().then((res) => {
      if (cancelled) return;
      setLoadingFactors(false);
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Não foi possível carregar os fatores de verificação.');
        return;
      }
      setMfaFactors(res.data.verifiedFactors);
      if (res.data.verifiedFactors.length > 0) {
        setSelectedFactorId((prev) => prev || res.data!.verifiedFactors[0].id);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [showingMfaStep]);

  if (!loading && user && session && !mfaRequired && !submitting) {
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

    if (result.requiresMfa) {
      return;
    }

    navigate(redirectTarget, { replace: true });
  };

  const handleMfaVerify = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting || loadingFactors) return;
    setError(null);
    clearAuthError();

    if (!selectedFactorId) {
      setError('Nenhum autenticador verificado foi encontrado para esta conta.');
      return;
    }
    if (!isValidTotpCode(totpCode)) {
      setError('Informe o código numérico de 6 dígitos do aplicativo autenticador.');
      return;
    }

    setSubmitting(true);
    const verifyRes = await verifyTotpFactor(selectedFactorId, totpCode);
    if (!verifyRes.ok) {
      setSubmitting(false);
      setError(verifyRes.error ?? 'Código inválido ou expirado.');
      return;
    }

    const stillRequiresMfa = await refreshMfaState();
    setSubmitting(false);
    if (stillRequiresMfa) {
      setError('Não foi possível confirmar o nível de verificação MFA. Tente novamente.');
      return;
    }

    navigate(redirectTarget, { replace: true });
  };

  const handleCancelMfa = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    setTotpCode('');
    await signOut();
    setSubmitting(false);
  };

  if (showingMfaStep) {
    return (
      <AuthLayout
        title="Verificação em duas etapas"
        description="Digite o código de 6 dígitos gerado pelo seu aplicativo autenticador para concluir o acesso."
      >
        <PageMeta
          title="Entrar — BREVIO"
          description="Acesse sua conta BREVIO para gerenciar seu estabelecimento."
          noindex={true}
          canonicalPath={APP_ROUTES.login}
        />

        {displayedError && (
          <Alert tone="danger" className="mb-5">
            {displayedError}
          </Alert>
        )}

        <form onSubmit={handleMfaVerify} className="flex flex-col gap-4" noValidate>
          {mfaFactors.length > 1 && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="mfa-factor" className="text-xs font-medium text-[#B5BAC4]">
                Autenticador
              </label>
              <select
                id="mfa-factor"
                value={selectedFactorId}
                onChange={(e) => setSelectedFactorId(e.target.value)}
                className="h-12 rounded-md border border-[#262A33] bg-[#0B0C0F] px-3 text-base text-[#F4F4F5]"
              >
                {mfaFactors.map((factor) => (
                  <option key={factor.id} value={factor.id}>
                    {factor.friendlyName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <Input
            label="Código do autenticador"
            type="text"
            name="totp"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000000"
            maxLength={6}
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            required
          />

          <Button
            type="submit"
            size="lg"
            loading={submitting}
            disabled={loadingFactors || !selectedFactorId}
            className="mt-2 w-full"
          >
            Confirmar código
          </Button>

          <Button
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={() => void handleCancelMfa()}
            className="w-full"
          >
            Cancelar e sair
          </Button>
        </form>
      </AuthLayout>
    );
  }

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
