import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from './AuthLayout';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { Alert, Button, Input } from '@/src/components/ui';
import { useAuth } from '@/src/hooks/useAuth';
import { isValidEmail, validatePassword, validateRequiredText } from '@/src/lib/validation';
import { APP_ROUTES } from '@/src/types/routes';

export function RegisterPage() {
  const navigate = useNavigate();
  const { signUp, supabaseStatus } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);

    const nameError = validateRequiredText(fullName, 'seu nome completo', 3);
    if (nameError) {
      setError(nameError);
      return;
    }
    if (!isValidEmail(email)) {
      setError('Informe um endereço de e-mail válido.');
      return;
    }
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
    const result = await signUp(fullName, email, password);
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error ?? 'Não foi possível criar a conta agora.');
      return;
    }

    setPassword('');
    setConfirmPassword('');

    if (result.requiresEmailConfirmation === false) {
      navigate(APP_ROUTES.onboardingSegment, { replace: true });
      return;
    }

    navigate(APP_ROUTES.confirmation, {
      replace: true,
      state: {
        verified: true,
        title: 'Verifique seu e-mail',
        message:
          result.message ??
          'Se este e-mail puder ser cadastrado, enviaremos um link de confirmação. Caso já possua conta, acesse a opção de entrar ou recuperar senha.',
        nextLabel: 'Ir para login',
        nextTo: APP_ROUTES.login,
      },
    });
  };

  return (
    <AuthLayout
      title="Criar conta na BREVIO"
      description="Cadastre seus dados iniciais para configurar seu estabelecimento."
      footer={
        <>
          Já possui conta?{' '}
          <Link to={APP_ROUTES.login} className="font-medium text-[#F4F4F5] hover:underline">
            Entrar
          </Link>
        </>
      }
    >
      <PageMeta
        title="Criar conta — BREVIO"
        description="Crie sua conta na BREVIO para iniciar a configuração do seu estabelecimento."
        noindex={true}
        canonicalPath={APP_ROUTES.register}
      />
      {!supabaseStatus.configured && (
        <Alert tone="warning" title="Conexão com Supabase pendente" className="mb-5">
          Configure <span className="font-mono text-xs text-[#F4F4F5]">VITE_SUPABASE_URL</span> e{' '}
          <span className="font-mono text-xs text-[#F4F4F5]">VITE_SUPABASE_ANON_KEY</span> para
          habilitar o cadastro real de usuários.
        </Alert>
      )}

      {error && (
        <Alert tone="danger" className="mb-5">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <Input
          label="Nome completo"
          type="text"
          name="fullName"
          autoComplete="name"
          placeholder="Seu nome"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
        />

        <Input
          label="E-mail profissional"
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
          autoComplete="new-password"
          placeholder="Mínimo de 8 caracteres"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <Input
          label="Confirmar senha"
          type="password"
          name="confirmPassword"
          autoComplete="new-password"
          placeholder="Repita sua senha"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />

        <Button type="submit" size="lg" loading={submitting} className="mt-2 w-full">
          Criar conta
        </Button>
      </form>
    </AuthLayout>
  );
}
