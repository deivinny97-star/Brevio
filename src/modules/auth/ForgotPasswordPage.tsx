import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AuthLayout } from './AuthLayout';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { Alert, Button, Input } from '@/src/components/ui';
import { useAuth } from '@/src/hooks/useAuth';
import { isValidEmail } from '@/src/lib/validation';
import { APP_ROUTES } from '@/src/types/routes';

export function ForgotPasswordPage() {
  const { sendPasswordReset, supabaseStatus } = useAuth();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccess(null);

    if (!isValidEmail(email)) {
      setError('Informe um endereço de e-mail válido.');
      return;
    }

    setSubmitting(true);
    const result = await sendPasswordReset(email);
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error ?? 'Não foi possível enviar o link agora.');
      return;
    }

    setSuccess(
      result.message ??
        'Se o e-mail estiver cadastrado, enviaremos um link para redefinição de senha.'
    );
  };

  return (
    <AuthLayout
      title="Recuperar senha"
      description="Informe seu e-mail para receber um link seguro de redefinição."
      footer={
        <>
          Lembrou sua senha?{' '}
          <Link to={APP_ROUTES.login} className="font-medium text-[#F4F4F5] hover:underline">
            Voltar ao login
          </Link>
        </>
      }
    >
      <PageMeta
        title="Recuperar senha — BREVIO"
        description="Solicite um link seguro para redefinir sua senha de acesso à BREVIO."
        noindex={true}
        canonicalPath={APP_ROUTES.forgotPassword}
      />
      {!supabaseStatus.configured && (
        <Alert tone="warning" title="Conexão com Supabase pendente" className="mb-5">
          Configure as variáveis públicas do Supabase para ativar o envio real de e-mails de
          recuperação.
        </Alert>
      )}

      {error && (
        <Alert tone="danger" className="mb-5">
          {error}
        </Alert>
      )}

      {success && (
        <Alert tone="success" className="mb-5">
          {success}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <Input
          label="E-mail cadastrado"
          type="email"
          name="email"
          autoComplete="email"
          placeholder="voce@empresa.com.br"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <Button type="submit" size="lg" loading={submitting} className="mt-2 w-full">
          Enviar link de recuperação
        </Button>
      </form>
    </AuthLayout>
  );
}
