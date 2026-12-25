import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, Trash2 } from 'lucide-react';
import { AppShell } from '@/src/components/layout/AppShell';
import { PageMeta } from '@/src/components/seo/PageMeta';
import {
  Alert,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Modal,
  Select,
  Spinner,
} from '@/src/components/ui';
import { useAuth } from '@/src/hooks/useAuth';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import {
  listBusinessMembers,
  removeBusinessMember,
  setMemberActiveStatus,
  updateMemberRole,
} from '@/src/services/businesses/businessMembersService';
import {
  BUSINESS_ROLE_LABELS,
  type BusinessMemberRecord,
  type BusinessRole,
} from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';

const ROLE_OPTIONS: Array<{ value: BusinessRole; label: string }> = [
  { value: 'owner', label: 'Proprietário' },
  { value: 'manager', label: 'Gerente' },
  { value: 'staff', label: 'Funcionário' },
];

function BusinessMembersContent({ businessId }: { businessId: string }) {
  const { user } = useAuth();
  const { activeBusiness, permissions } = useActiveBusiness();

  const [members, setMembers] = useState<BusinessMemberRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; message: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<BusinessMemberRecord | null>(null);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await listBusinessMembers(businessId);
    if (!result.ok || !result.data) {
      setMembers([]);
      setError(result.error ?? 'Não foi possível carregar os membros.');
      setLoading(false);
      return;
    }
    setMembers(result.data);
    setLoading(false);
  }, [businessId]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const activeOwnersCount = members.filter((m) => m.role === 'owner' && m.isActive).length;

  const isLastActiveOwner = (member: BusinessMemberRecord) =>
    member.role === 'owner' && member.isActive && activeOwnersCount <= 1;

  const handleRoleChange = async (member: BusinessMemberRecord, nextRole: BusinessRole) => {
    if (!activeBusiness || member.role === nextRole || busyId) return;
    setFeedback(null);

    if (isLastActiveOwner(member) && nextRole !== 'owner') {
      setFeedback({
        tone: 'danger',
        message: 'O estabelecimento precisa manter pelo menos um proprietário ativo.',
      });
      return;
    }

    setBusyId(member.membershipId);
    const result = await updateMemberRole({
      businessId: activeBusiness.id,
      membershipId: member.membershipId,
      nextRole,
      actorRole: activeBusiness.role,
    });
    setBusyId(null);

    if (!result.ok) {
      setFeedback({
        tone: 'danger',
        message: result.error ?? 'Não foi possível alterar o papel do membro.',
      });
      return;
    }

    setFeedback({ tone: 'success', message: 'Papel do membro atualizado.' });
    await loadMembers();
  };

  const handleToggleActive = async (member: BusinessMemberRecord) => {
    if (!activeBusiness || busyId) return;
    setFeedback(null);

    if (isLastActiveOwner(member) && member.isActive) {
      setFeedback({
        tone: 'danger',
        message: 'O estabelecimento precisa manter pelo menos um proprietário ativo.',
      });
      return;
    }

    setBusyId(member.membershipId);
    const result = await setMemberActiveStatus({
      businessId: activeBusiness.id,
      membershipId: member.membershipId,
      isActive: !member.isActive,
      actorRole: activeBusiness.role,
    });
    setBusyId(null);

    if (!result.ok) {
      setFeedback({
        tone: 'danger',
        message: result.error ?? 'Não foi possível alterar o status do membro.',
      });
      return;
    }

    setFeedback({
      tone: 'success',
      message: member.isActive ? 'Membro desativado.' : 'Membro reativado.',
    });
    await loadMembers();
  };

  const handleConfirmRemove = async () => {
    if (!activeBusiness || !removeTarget || busyId) return;
    setFeedback(null);

    if (isLastActiveOwner(removeTarget)) {
      setFeedback({
        tone: 'danger',
        message: 'O estabelecimento precisa manter pelo menos um proprietário ativo.',
      });
      setRemoveTarget(null);
      return;
    }

    setBusyId(removeTarget.membershipId);
    const result = await removeBusinessMember({
      businessId: activeBusiness.id,
      membershipId: removeTarget.membershipId,
      actorRole: activeBusiness.role,
    });
    setBusyId(null);
    setRemoveTarget(null);

    if (!result.ok) {
      setFeedback({
        tone: 'danger',
        message: result.error ?? 'Não foi possível remover o membro.',
      });
      return;
    }

    setFeedback({ tone: 'success', message: 'Vínculo do membro removido.' });
    await loadMembers();
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner label="Carregando equipe do estabelecimento ativo..." />
      </div>
    );
  }

  if (error) {
    return (
      <Alert tone="danger" title="Não foi possível carregar os membros">
        <p>{error}</p>
        <div className="mt-3">
          <Button size="sm" variant="secondary" onClick={() => void loadMembers()}>
            Tentar novamente
          </Button>
        </div>
      </Alert>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

      <Alert tone="info" title="Convites por e-mail previstos para próxima etapa">
        O gerenciamento de vínculos existentes (papéis, ativação e remoção) já usa a tabela{' '}
        <span className="font-mono text-xs text-[#F4F4F5]">public.business_members</span> com RLS e
        proteção do último proprietário. O envio de convites por e-mail exige Edge Function segura,
        SMTP configurado e tabela de tokens (fora do escopo da Etapa F1).
      </Alert>

      {!permissions.canManageMembers && (
        <Alert tone="neutral">
          Seu papel atual é <strong>{activeBusiness ? BUSINESS_ROLE_LABELS[activeBusiness.role] : '—'}</strong>.
          Apenas proprietários podem alterar papéis, ativar, desativar ou remover vínculos.
        </Alert>
      )}

      <Card>
        <CardHeader
          title={`Equipe · ${activeBusiness?.name ?? ''}`}
          description="Dados retornados via RPC get_business_members com controle de acesso e privacidade no banco."
        />

        {members.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title="Nenhum membro encontrado"
              description="Não há vínculos registrados para este estabelecimento."
            />
          </div>
        ) : (
          <div className="mt-6 divide-y divide-[#292E38] border-t border-[#292E38]">
            {members.map((member) => {
              const lastOwner = isLastActiveOwner(member);
              const isSelf = user?.id === member.userId;
              const isBusy = busyId === member.membershipId;

              return (
                <div
                  key={member.membershipId}
                  className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium text-[#F4F4F5]">
                        {member.fullName}
                        {isSelf ? ' (você)' : ''}
                      </p>
                      <span className="text-xs text-[#8E95A2]">
                        {member.isActive ? 'Ativo' : 'Inativo'}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#B5BAC4]">
                      {member.email ?? 'E-mail oculto por política de menor privilégio'}
                    </p>
                    {lastOwner && (
                      <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#8E95A2]">
                        <Shield className="h-3 w-3" aria-hidden="true" />
                        Último proprietário ativo (protegido)
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    {permissions.canManageMembers ? (
                      <>
                        <div className="w-36">
                          <Select
                            aria-label={`Papel de ${member.fullName}`}
                            options={ROLE_OPTIONS}
                            value={member.role}
                            disabled={isBusy || lastOwner}
                            onChange={(e) =>
                              void handleRoleChange(member, e.target.value as BusinessRole)
                            }
                          />
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isBusy || (lastOwner && member.isActive)}
                          onClick={() => void handleToggleActive(member)}
                        >
                          {member.isActive ? 'Desativar' : 'Reativar'}
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={isBusy || lastOwner}
                          aria-label={`Remover ${member.fullName}`}
                          leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                          onClick={() => setRemoveTarget(member)}
                        >
                          Remover
                        </Button>
                      </>
                    ) : (
                      <span className="text-xs font-medium text-[#B5BAC4]">
                        {BUSINESS_ROLE_LABELS[member.role]}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(removeTarget)}
        onClose={() => {
          if (!busyId) setRemoveTarget(null);
        }}
        title="Remover membro"
        description="O usuário perderá acesso imediato aos dados deste estabelecimento."
        footer={
          <>
            <Button variant="secondary" disabled={Boolean(busyId)} onClick={() => setRemoveTarget(null)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              loading={Boolean(busyId)}
              onClick={() => void handleConfirmRemove()}
            >
              Confirmar remoção
            </Button>
          </>
        }
      >
        <p className="text-sm text-[#B5BAC4]">
          Deseja remover o vínculo de{' '}
          <span className="font-medium text-[#F4F4F5]">{removeTarget?.fullName}</span> neste
          estabelecimento?
        </p>
      </Modal>
    </div>
  );
}

export function BusinessMembersPage() {
  const navigate = useNavigate();
  const { supabaseStatus } = useAuth();
  const { activeBusiness, loading, switchVersion } = useActiveBusiness();

  return (
    <AppShell
      breadcrumb={activeBusiness ? activeBusiness.name : 'Núcleo operacional'}
      title="Equipe e permissões"
    >
      <PageMeta
        title="Equipe e permissões — BREVIO"
        description="Gerencie vínculos e papéis por estabelecimento na BREVIO."
        noindex={true}
        canonicalPath={APP_ROUTES.team}
      />

      <div className="mx-auto max-w-5xl">
        {!supabaseStatus.configured ? (
          <Alert tone="warning" title="Banco de dados Supabase não conectado">
            A consulta e gestão de membros usam <span className="font-mono text-xs text-[#F4F4F5]">public.business_members</span>{' '}
            e a RPC <span className="font-mono text-xs text-[#F4F4F5]">get_business_members</span>.
            Conecte um projeto Supabase real para visualizar e gerenciar a equipe.
          </Alert>
        ) : loading && !activeBusiness ? (
          <div className="flex justify-center py-12">
            <Spinner label="Carregando contexto do estabelecimento..." />
          </div>
        ) : !activeBusiness ? (
          <EmptyState
            title="Nenhum estabelecimento selecionado"
            description="Crie ou selecione um estabelecimento para visualizar e gerenciar os vínculos da equipe."
            action={
              <Button onClick={() => navigate(APP_ROUTES.onboardingSegment)}>
                Criar estabelecimento
              </Button>
            }
          />
        ) : (
          // A key garante desmontagem completa ao trocar de estabelecimento, impedindo dados residuais na tela
          <BusinessMembersContent
            key={`${activeBusiness.id}:${switchVersion}`}
            businessId={activeBusiness.id}
          />
        )}
      </div>
    </AppShell>
  );
}
