import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { PublicHeader } from '@/src/components/layout/PublicHeader';
import { PublicFooter } from '@/src/components/layout/PublicFooter';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { Alert, Button } from '@/src/components/ui';
import { getSegmentBySlug, isValidSegmentSlug } from '@/src/segments/registry';
import { useAuth } from '@/src/hooks/useAuth';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import { createBusiness } from '@/src/services/businesses/businessesService';
import { validateBusinessForm } from '@/src/lib/validation';
import { APP_ROUTES } from '@/src/types/routes';
import { BusinessFormFields, type BusinessFormValues } from './BusinessFormFields';

export function BusinessSetupPage() {
  const navigate = useNavigate();
  const { selectedSegmentSlug, setSelectedSegmentSlug, supabaseStatus, user } = useAuth();
  const { businesses, applyBusinessUpdate } = useActiveBusiness();

  const [values, setValues] = useState<BusinessFormValues>({
    name: '',
    segmentSlug: selectedSegmentSlug ?? '',
    description: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    state: '',
    postalCode: '',
  });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof BusinessFormValues, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [validationOnlyMessage, setValidationOnlyMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const activeSegment = getSegmentBySlug(values.segmentSlug || null);

  const handleFieldChange = <K extends keyof BusinessFormValues>(
    field: K,
    value: BusinessFormValues[K]
  ) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (field === 'segmentSlug' && typeof value === 'string' && isValidSegmentSlug(value)) {
      setSelectedSegmentSlug(value);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submittingRef.current) return;

    setError(null);
    setSuccessMessage(null);
    setValidationOnlyMessage(null);

    const validation = validateBusinessForm(
      {
        name: values.name,
        segmentSlug: values.segmentSlug,
        description: values.description,
        phone: values.phone,
        email: values.email,
        address: values.address,
        city: values.city,
        state: values.state,
        postalCode: values.postalCode,
      },
      { requireSegment: true }
    );

    if (!validation.valid) {
      setFieldErrors(validation.fieldErrors);
      setError(validation.error ?? 'Verifique os campos destacados.');
      return;
    }

    setFieldErrors({});

    if (!supabaseStatus.configured || !user) {
      setValidationOnlyMessage(
        'Campos validados localmente conforme o schema SQL. Nenhuma gravação foi realizada porque o Supabase ainda não está conectado neste ambiente.'
      );
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    const result = await createBusiness({
      name: values.name,
      segmentSlug: values.segmentSlug,
      description: values.description,
      phone: values.phone,
      email: values.email,
      address: values.address,
      city: values.city,
      state: values.state,
      postalCode: values.postalCode,
    });

    submittingRef.current = false;
    setSubmitting(false);

    if (!result.ok || !result.data) {
      setError(result.error ?? 'Não foi possível criar o estabelecimento agora.');
      return;
    }

    applyBusinessUpdate(result.data, { setActive: true });
    setSuccessMessage(
      `Estabelecimento "${result.data.name}" criado com vínculo de proprietário confirmado.`
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0C0F] text-[#F4F4F5]">
      <PageMeta
        title="Cadastrar estabelecimento — BREVIO"
        description="Informe os dados básicos do seu estabelecimento para concluir a configuração."
        noindex={true}
        canonicalPath={APP_ROUTES.onboardingBusiness}
      />
      <PublicHeader />

      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12 sm:py-16">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            to={APP_ROUTES.onboardingSegment}
            className="inline-flex min-h-[44px] items-center gap-2 text-sm text-[#B5BAC4] hover:text-[#F4F4F5] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Alterar segmento
          </Link>

          {businesses.length > 0 && (
            <Link
              to={APP_ROUTES.businesses}
              className="inline-flex min-h-[44px] items-center text-sm text-[#B5BAC4] hover:text-[#F4F4F5] transition-colors"
            >
              Ver meus estabelecimentos ({businesses.length})
            </Link>
          )}
        </div>

        <div className="mt-6">
          <p className="text-xs font-medium text-[#9BA2B0]">Passo 2 de 2 · Dados do estabelecimento</p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.02em] text-[#F4F4F5]">
            Cadastrar estabelecimento
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#B5BAC4]">
            {activeSegment ? (
              <>
                Segmento selecionado:{' '}
                <span className="font-medium text-[#F4F4F5]">{activeSegment.name}</span>. A criação
                vincula automaticamente sua conta como proprietária.
              </>
            ) : (
              'Escolha o segmento e preencha as informações básicas para registrar seu estabelecimento.'
            )}
          </p>
        </div>

        <div className="mt-8 rounded-xl border border-[#262A33] bg-[#14161B] p-6 sm:p-7">
          {!supabaseStatus.configured && (
            <Alert tone="warning" title="Banco de dados Supabase não conectado" className="mb-6">
              Este formulário valida todos os campos conforme o schema SQL e usa a RPC transacional{' '}
              <span className="font-mono text-xs text-[#F4F4F5]">create_business_with_owner</span>,
              mas não simula persistência enquanto as credenciais públicas não forem configuradas.
            </Alert>
          )}

          {error && (
            <Alert tone="danger" className="mb-6">
              {error}
            </Alert>
          )}

          {validationOnlyMessage && (
            <Alert tone="info" title="Validação local concluída (sem gravação)" className="mb-6">
              <p>{validationOnlyMessage}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button
                  size="sm"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  onClick={() => navigate(APP_ROUTES.dashboard)}
                >
                  Ir para o painel
                </Button>
              </div>
            </Alert>
          )}

          {successMessage && (
            <Alert tone="success" title="Estabelecimento criado" className="mb-6">
              <p>{successMessage}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button
                  size="sm"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  onClick={() => navigate(APP_ROUTES.dashboard)}
                >
                  Abrir painel ativo
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => navigate(APP_ROUTES.businesses)}
                >
                  Gerenciar estabelecimentos
                </Button>
              </div>
            </Alert>
          )}

          {!successMessage && (
            <form onSubmit={handleSubmit} className="flex flex-col gap-6" noValidate>
              <BusinessFormFields
                values={values}
                onChange={handleFieldChange}
                fieldErrors={fieldErrors}
                disabled={submitting}
              />

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#262A33] pt-6">
                <Button
                  variant="secondary"
                  disabled={submitting}
                  onClick={() => navigate(businesses.length > 0 ? APP_ROUTES.businesses : APP_ROUTES.dashboard)}
                >
                  Cancelar
                </Button>
                <Button type="submit" loading={submitting} disabled={submitting}>
                  {supabaseStatus.configured ? 'Criar estabelecimento' : 'Validar dados'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
