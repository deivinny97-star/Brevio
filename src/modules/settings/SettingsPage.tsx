import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, LogOut, ShieldCheck, ShieldOff, Trash2 } from 'lucide-react';
import { AppShell } from '@/src/components/layout/AppShell';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { Alert, Button, Card, CardHeader, Input, Modal, Spinner } from '@/src/components/ui';
import { useAuth } from '@/src/hooks/useAuth';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import {
  enrollTotpFactor,
  getMfaStatus,
  isValidTotpCode,
  unenrollMfaFactor,
  verifyTotpFactor,
  type MfaEnrollmentResult,
  type MfaStatus,
} from '@/src/services/auth/mfaService';
import {
  buildPersonalDataExport,
  triggerJsonDownload,
} from '@/src/services/privacy/dataExportService';
import { normalizeAppError } from '@/src/lib/errors';
import { isValidEmail } from '@/src/lib/validation';
import { getSupabaseClient } from '@/src/services/supabase/client';
import { BUSINESS_ROLE_LABELS } from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';

function formatSessionExpiration(expiresAtSeconds: number | undefined): string {
  if (typeof expiresAtSeconds !== 'number' || !Number.isFinite(expiresAtSeconds)) {
    return 'Não informado pelo provedor de sessão';
  }
  return new Date(expiresAtSeconds * 1000).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

export function SettingsPage() {
  const navigate = useNavigate();
  const {
    user,
    session,
    mfaAssuranceLevel,
    supabaseStatus,
    refreshMfaState,
    signOut,
    signOutOtherSessions,
  } = useAuth();
  const { activeBusiness, businesses } = useActiveBusiness();

  const [mfaLoading, setMfaLoading] = useState(false);
  const [mfaStatus, setMfaStatus] = useState<MfaStatus | null>(null);
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [mfaFeedback, setMfaFeedback] = useState<string | null>(null);

  const [enrollment, setEnrollment] = useState<MfaEnrollmentResult | null>(null);
  const [friendlyName, setFriendlyName] = useState('Aplicativo autenticador');
  const [verifyCode, setVerifyCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [removeTargetId, setRemoveTargetId] = useState<string | null>(null);

  const [sessionBusy, setSessionBusy] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionFeedback, setSessionFeedback] = useState<string | null>(null);

  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  const [newEmail, setNewEmail] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailFeedback, setEmailFeedback] = useState<string | null>(null);

  const loadMfa = useCallback(async () => {
    if (!supabaseStatus.configured || !user) {
      setMfaStatus(null);
      return;
    }
    setMfaLoading(true);
    setMfaError(null);
    const res = await getMfaStatus();
    setMfaLoading(false);
    if (!res.ok || !res.data) {
      setMfaError(res.error ?? 'Não foi possível consultar o status de MFA.');
      return;
    }
    setMfaStatus(res.data);
  }, [supabaseStatus.configured, user]);

  useEffect(() => {
    void loadMfa();
  }, [loadMfa]);

  const handleStartEnrollment = async () => {
    if (mfaBusy) return;
    setMfaError(null);
    setMfaFeedback(null);
    setMfaBusy(true);
    const res = await enrollTotpFactor(friendlyName);
    setMfaBusy(false);
    if (!res.ok || !res.data) {
      setMfaError(res.error ?? 'Não foi possível iniciar o cadastro do autenticador.');
      return;
    }
    setEnrollment(res.data);
    setVerifyCode('');
  };

  const handleConfirmEnrollment = async (event: FormEvent) => {
    event.preventDefault();
    if (!enrollment || mfaBusy) return;
    setMfaError(null);
    setMfaFeedback(null);

    if (!isValidTotpCode(verifyCode)) {
      setMfaError('Informe o código numérico de 6 dígitos exibido no aplicativo autenticador.');
      return;
    }

    setMfaBusy(true);
    const res = await verifyTotpFactor(enrollment.factorId, verifyCode);
    setMfaBusy(false);
    if (!res.ok) {
      setMfaError(res.error ?? 'Código inválido ou expirado.');
      return;
    }

    setEnrollment(null);
    setVerifyCode('');
    setMfaFeedback('Autenticação em duas etapas (TOTP) ativada com sucesso.');
    await refreshMfaState();
    await loadMfa();
  };

  const handleCancelEnrollment = async () => {
    if (!enrollment || mfaBusy) return;
    setMfaBusy(true);
    setMfaError(null);
    // Remove o fator pendente não verificado no Supabase Auth para evitar lixo de cadastro.
    await unenrollMfaFactor(enrollment.factorId);
    setEnrollment(null);
    setVerifyCode('');
    setMfaBusy(false);
    await loadMfa();
  };

  const handleRemoveFactor = async () => {
    if (!removeTargetId || mfaBusy) return;
    setMfaBusy(true);
    setMfaError(null);
    setMfaFeedback(null);
    const res = await unenrollMfaFactor(removeTargetId);
    setMfaBusy(false);
    setRemoveTargetId(null);
    if (!res.ok) {
      setMfaError(res.error ?? 'Não foi possível remover o autenticador.');
      return;
    }
    setMfaFeedback('Fator de autenticação removido da sua conta.');
    await refreshMfaState();
    await loadMfa();
  };

  const handleSignOutOthers = async () => {
    if (sessionBusy) return;
    setSessionBusy(true);
    setSessionError(null);
    setSessionFeedback(null);
    const res = await signOutOtherSessions();
    setSessionBusy(false);
    if (!res.ok) {
      setSessionError(res.error ?? 'Não foi possível encerrar as outras sessões.');
      return;
    }
    setSessionFeedback(res.message ?? 'Outras sessões encerradas com sucesso.');
  };

  const handleSignOutCurrent = async () => {
    if (sessionBusy) return;
    setSessionBusy(true);
    setSessionError(null);
    const res = await signOut();
    setSessionBusy(false);
    if (!res.ok) {
      setSessionError(res.error ?? 'Não foi possível encerrar esta sessão.');
      return;
    }
    navigate(APP_ROUTES.home, { replace: true });
  };

  const handleExportPersonalData = async () => {
    if (!user || exportBusy) return;
    setExportBusy(true);
    setExportError(null);
    setExportFeedback(null);
    const res = await buildPersonalDataExport({ id: user.id, email: user.email });
    setExportBusy(false);
    if (!res.ok || !res.data) {
      setExportError(res.error ?? 'Não foi possível exportar seus dados pessoais.');
      return;
    }
    triggerJsonDownload(res.data);
    setExportFeedback('Arquivo JSON com seus dados de perfil e vínculos gerado com sucesso.');
  };

  const handleUpdateEmail = async (event: FormEvent) => {
    event.preventDefault();
    if (emailBusy) return;

    setEmailError(null);
    setEmailFeedback(null);

    const normalizedEmail = newEmail.trim().toLowerCase();
    if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
      setEmailError('Informe um endereço de e-mail válido.');
      return;
    }

    if (user?.email && normalizedEmail === user.email.trim().toLowerCase()) {
      setEmailError('O novo e-mail deve ser diferente do e-mail atual.');
      return;
    }

    const client = getSupabaseClient();
    if (!client) {
      setEmailError('Alteração de e-mail indisponível sem conexão ativa com o Supabase Auth.');
      return;
    }

    setEmailBusy(true);
    try {
      // Atualiza exclusivamente pelo fluxo seguro do Supabase Auth; nunca grava em public.profiles.email.
      const { error } = await client.auth.updateUser({ email: normalizedEmail });
      if (error) {
        setEmailError(
          normalizeAppError(error, 'Não foi possível solicitar a alteração de e-mail agora.').message
        );
        return;
      }
      setNewEmail('');
      setEmailFeedback(
        'Solicitação enviada. A alteração só será concluída após você confirmar pelo link enviado para o e-mail informado.'
      );
    } catch (error) {
      setEmailError(
        normalizeAppError(error, 'Não foi possível solicitar a alteração de e-mail agora.').message
      );
    } finally {
      setEmailBusy(false);
    }
  };

  const verifiedCount = mfaStatus?.verifiedFactors.length ?? 0;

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

          <form
            onSubmit={handleUpdateEmail}
            className="mt-6 space-y-4 border-t border-[#292E38] pt-6"
            noValidate
          >
            <div>
              <p className="text-sm font-medium text-[#F4F4F5]">Alterar e-mail de acesso</p>
              <p className="mt-1 text-xs text-[#8E95A2]">
                A troca é processada pelo Supabase Auth e só entra em vigor após a confirmação pelo
                link enviado por e-mail.
              </p>
            </div>

            {emailError && <Alert tone="danger">{emailError}</Alert>}
            {emailFeedback && <Alert tone="success">{emailFeedback}</Alert>}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Input
                  label="Novo e-mail"
                  type="email"
                  autoComplete="email"
                  value={newEmail}
                  maxLength={160}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="novo-email@exemplo.com"
                  disabled={!supabaseStatus.configured || !user || emailBusy}
                />
              </div>
              <Button
                type="submit"
                variant="secondary"
                disabled={!supabaseStatus.configured || !user || emailBusy}
                loading={emailBusy}
              >
                Solicitar troca de e-mail
              </Button>
            </div>
          </form>
        </Card>

        <Card>
          <CardHeader
            title="Autenticação em duas etapas (MFA)"
            description="Proteção adicional via aplicativo autenticador (TOTP) gerenciada diretamente pelo Supabase Auth."
          />
          <div className="mt-6 space-y-4 border-t border-[#292E38] pt-6">
            {!supabaseStatus.configured ? (
              <Alert tone="warning" title="Requer Supabase Auth configurado">
                A ativação real de MFA (TOTP) depende das variáveis públicas do Supabase e da
                habilitação do recurso no painel do projeto. Nenhuma simulação é realizada no
                navegador.
              </Alert>
            ) : (
              <>
                {mfaError && <Alert tone="danger">{mfaError}</Alert>}
                {mfaFeedback && <Alert tone="success">{mfaFeedback}</Alert>}

                {mfaLoading ? (
                  <Spinner label="Consultando fatores de segurança..." />
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#292E38] bg-[#14171D] p-4 text-sm">
                      <div className="flex items-center gap-3">
                        {verifiedCount > 0 ? (
                          <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0" aria-hidden="true" />
                        ) : (
                          <ShieldOff className="h-5 w-5 text-[#8E95A2] shrink-0" aria-hidden="true" />
                        )}
                        <div>
                          <p className="font-medium text-[#F4F4F5]">
                            {verifiedCount > 0
                              ? 'Verificação em duas etapas ativa'
                              : 'Verificação em duas etapas não ativada'}
                          </p>
                          <p className="text-xs text-[#8E95A2]">
                            Nível atual da sessão:{' '}
                            <span className="font-mono text-[#B5BAC4]">
                              {mfaStatus?.currentLevel ?? mfaAssuranceLevel ?? '—'}
                            </span>
                          </p>
                        </div>
                      </div>
                    </div>

                    {verifiedCount > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-[#8E95A2]">
                          Autenticadores ativos
                        </p>
                        {mfaStatus?.verifiedFactors.map((factor) => (
                          <div
                            key={factor.id}
                            className="flex items-center justify-between gap-3 rounded-md border border-[#292E38] bg-[#191C22] px-4 py-3 text-sm"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-[#F4F4F5]">
                                {factor.friendlyName}
                              </p>
                              <p className="text-xs text-[#8E95A2]">
                                Tipo: {factor.factorType.toUpperCase()}
                              </p>
                            </div>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={mfaBusy}
                              onClick={() => setRemoveTargetId(factor.id)}
                            >
                              <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                              Remover
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}

                    {!enrollment ? (
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                        <div className="flex-1">
                          <Input
                            label="Nome do autenticador"
                            type="text"
                            value={friendlyName}
                            maxLength={60}
                            onChange={(e) => setFriendlyName(e.target.value)}
                            placeholder="Ex.: Celular corporativo"
                          />
                        </div>
                        <Button
                          type="button"
                          onClick={() => void handleStartEnrollment()}
                          loading={mfaBusy}
                        >
                          Ativar autenticador (TOTP)
                        </Button>
                      </div>
                    ) : (
                      <form
                        onSubmit={handleConfirmEnrollment}
                        className="space-y-4 rounded-md border border-[#292E38] bg-[#14171D] p-4"
                        noValidate
                      >
                        <p className="text-sm font-medium text-[#F4F4F5]">
                          Concluir configuração do autenticador
                        </p>
                        <p className="text-xs text-[#B5BAC4]">
                          Escaneie o QR code no seu aplicativo autenticador (ou insira a chave manual
                          abaixo) e digite o código de 6 dígitos gerado.
                        </p>

                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                          {enrollment.qrCode && (
                            <div className="w-fit rounded-md bg-white p-2">
                              <img
                                src={enrollment.qrCode}
                                alt="QR Code para configuração do aplicativo autenticador TOTP"
                                className="h-36 w-36"
                              />
                            </div>
                          )}
                          <div className="min-w-0 flex-1 space-y-2 text-xs">
                            <p className="text-[#8E95A2]">Chave manual (Base32)</p>
                            <p className="break-all rounded border border-[#292E38] bg-[#191C22] px-3 py-2 font-mono text-[#F4F4F5]">
                              {enrollment.secret || 'Não disponível'}
                            </p>
                          </div>
                        </div>

                        <Input
                          label="Código de 6 dígitos"
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          placeholder="000000"
                          maxLength={6}
                          value={verifyCode}
                          onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          required
                        />

                        <div className="flex flex-wrap gap-2">
                          <Button type="submit" loading={mfaBusy}>
                            Confirmar e ativar
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={mfaBusy}
                            onClick={() => void handleCancelEnrollment()}
                          >
                            Cancelar
                          </Button>
                        </div>
                      </form>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Sessão e dispositivos"
            description="A sessão é sincronizada entre abas e renovada automaticamente pelo Supabase Auth."
          />
          <div className="mt-6 space-y-4 border-t border-[#292E38] pt-6 text-sm">
            {sessionError && <Alert tone="danger">{sessionError}</Alert>}
            {sessionFeedback && <Alert tone="success">{sessionFeedback}</Alert>}

            <div>
              <p className="text-xs text-[#8E95A2]">Expiração atual do token de acesso</p>
              <p className="mt-1 tabular-nums text-[#B5BAC4]">
                {formatSessionExpiration(session?.expires_at)}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={!supabaseStatus.configured || sessionBusy}
                loading={sessionBusy}
                onClick={() => void handleSignOutOthers()}
              >
                Encerrar outras sessões
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={sessionBusy}
                onClick={() => void handleSignOutCurrent()}
              >
                <LogOut className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Sair deste dispositivo
              </Button>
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
            title="Meus dados e privacidade"
            description="Exportação parcial dos dados do titular autenticado (perfil e vínculos autorizados), respeitando o isolamento via RLS."
          />
          <div className="mt-6 space-y-4 border-t border-[#292E38] pt-6 text-sm">
            {exportError && <Alert tone="danger">{exportError}</Alert>}
            {exportFeedback && <Alert tone="success">{exportFeedback}</Alert>}

            <p className="text-xs text-[#8E95A2]">
              O arquivo JSON inclui apenas seu perfil e vínculos de estabelecimento — nunca tokens,
              senhas ou dados de terceiros. Exclusão definitiva e anonimização aguardam validação
              da política formal de retenção e revisão jurídica.
            </p>

            <div>
              <Button
                type="button"
                variant="secondary"
                disabled={!supabaseStatus.configured || !user || exportBusy}
                loading={exportBusy}
                onClick={() => void handleExportPersonalData()}
              >
                <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Exportar meus dados (JSON)
              </Button>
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

      <Modal
        open={Boolean(removeTargetId)}
        onClose={() => {
          if (!mfaBusy) setRemoveTargetId(null);
        }}
        title="Remover autenticador"
        description="Tem certeza que deseja remover este fator de verificação em duas etapas?"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#B5BAC4]">
            Ao remover o último autenticador verificado, sua conta voltará a exigir apenas e-mail e
            senha no login.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={mfaBusy}
              onClick={() => setRemoveTargetId(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              loading={mfaBusy}
              onClick={() => void handleRemoveFactor()}
            >
              Confirmar remoção
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
