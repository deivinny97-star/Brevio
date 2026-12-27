import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Archive, Check, Eye, Pencil, Plus, RotateCcw } from 'lucide-react';
import { AppShell } from '@/src/components/layout/AppShell';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { Alert, Button, Card, EmptyState, Modal, Spinner } from '@/src/components/ui';
import { useAuth } from '@/src/hooks/useAuth';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import {
  setBusinessActiveStatus,
  updateBusiness,
} from '@/src/services/businesses/businessesService';
import { getBusinessPermissions, getSegmentOperationalCategory } from '@/src/lib/permissions';
import { getSegmentBySlug } from '@/src/segments/registry';
import { formatCep, validateBusinessForm } from '@/src/lib/validation';
import { BUSINESS_ROLE_LABELS, type BusinessRecord } from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';
import { BusinessFormFields, type BusinessFormValues } from './BusinessFormFields';
import { cn } from '@/src/lib/cn';

function recordToFormValues(business: BusinessRecord): BusinessFormValues {
  return {
    name: business.name,
    segmentSlug: business.segmentSlug,
    description: business.description ?? '',
    phone: business.phone ?? '',
    email: business.email ?? '',
    address: business.address ?? '',
    city: business.city ?? '',
    state: business.state ?? '',
    postalCode: formatCep(business.postalCode),
  };
}

export function BusinessesPage() {
  const navigate = useNavigate();
  const { supabaseStatus } = useAuth();
  const {
    businesses,
    activeBusiness,
    loading,
    error,
    refreshBusinesses,
    switchBusiness,
    applyBusinessUpdate,
  } = useActiveBusiness();

  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; message: string } | null>(null);
  const [editingBusiness, setEditingBusiness] = useState<BusinessRecord | null>(null);
  const [editValues, setEditValues] = useState<BusinessFormValues | null>(null);
  const [editFieldErrors, setEditFieldErrors] = useState<Partial<Record<keyof BusinessFormValues, string>>>({});
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [statusTarget, setStatusTarget] = useState<BusinessRecord | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const openEditModal = (business: BusinessRecord) => {
    setEditingBusiness(business);
    setEditValues(recordToFormValues(business));
    setEditFieldErrors({});
    setEditError(null);
  };

  const closeEditModal = () => {
    if (savingEdit) return;
    setEditingBusiness(null);
    setEditValues(null);
    setEditFieldErrors({});
    setEditError(null);
  };

  const handleEditFieldChange = <K extends keyof BusinessFormValues>(
    field: K,
    value: BusinessFormValues[K]
  ) => {
    setEditValues((prev) => (prev ? { ...prev, [field]: value } : prev));
    setEditFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSaveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingBusiness || !editValues || savingEdit) return;

    const perms = getBusinessPermissions(editingBusiness.role);
    if (!perms.canEditOperationalInfo) {
      setEditError('Seu papel não permite editar as informações deste estabelecimento.');
      return;
    }

    const validation = validateBusinessForm(
      {
        name: editValues.name,
        segmentSlug: perms.canChangeSegment ? (editValues.segmentSlug || undefined) : undefined,
        description: editValues.description,
        phone: editValues.phone,
        email: editValues.email,
        address: editValues.address,
        city: editValues.city,
        state: editValues.state,
        postalCode: editValues.postalCode,
      },
      { requireSegment: false }
    );

    if (!validation.valid) {
      setEditFieldErrors(validation.fieldErrors);
      setEditError(validation.error ?? 'Verifique os campos destacados.');
      return;
    }

    setSavingEdit(true);
    setEditError(null);

    const result = await updateBusiness({
      businessId: editingBusiness.id,
      membershipId: editingBusiness.membershipId,
      role: editingBusiness.role,
      currentSegmentSlug: editingBusiness.segmentSlug,
      input: {
        name: editValues.name,
        segmentSlug: perms.canChangeSegment ? (editValues.segmentSlug || undefined) : undefined,
        description: editValues.description,
        phone: editValues.phone,
        email: editValues.email,
        address: editValues.address,
        city: editValues.city,
        state: editValues.state,
        postalCode: editValues.postalCode,
      },
    });

    setSavingEdit(false);

    if (!result.ok || !result.data) {
      setEditError(result.error ?? 'Não foi possível salvar as alterações.');
      return;
    }

    applyBusinessUpdate(result.data);
    setFeedback({
      tone: 'success',
      message: `Estabelecimento "${result.data.name}" atualizado com sucesso.`,
    });
    setEditingBusiness(null);
    setEditValues(null);
  };

  const handleConfirmStatusToggle = async () => {
    if (!statusTarget || updatingStatus) return;

    setUpdatingStatus(true);
    setStatusError(null);

    const nextActive = !statusTarget.isActive;
    const result = await setBusinessActiveStatus({
      businessId: statusTarget.id,
      membershipId: statusTarget.membershipId,
      role: statusTarget.role,
      isActive: nextActive,
    });

    setUpdatingStatus(false);

    if (!result.ok || !result.data) {
      setStatusError(result.error ?? 'Não foi possível alterar o status do estabelecimento.');
      return;
    }

    applyBusinessUpdate(result.data);
    setFeedback({
      tone: 'success',
      message: nextActive
        ? `Estabelecimento "${result.data.name}" reativado.`
        : `Estabelecimento "${result.data.name}" arquivado.`,
    });
    setStatusTarget(null);
  };

  const editingPermissions = getBusinessPermissions(editingBusiness?.role);

  return (
    <AppShell
      breadcrumb="Núcleo operacional"
      title="Estabelecimentos"
      headerAction={
        <Button
          size="sm"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => navigate(APP_ROUTES.onboardingSegment)}
        >
          Novo estabelecimento
        </Button>
      }
    >
      <PageMeta
        title="Estabelecimentos — BREVIO"
        description="Gerencie os estabelecimentos vinculados à sua conta, alterne o contexto ativo e respeite permissões por papel."
        noindex={true}
        canonicalPath={APP_ROUTES.businesses}
      />

      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        {!supabaseStatus.configured && (
          <Alert tone="warning" title="Banco de dados Supabase não conectado">
            A listagem, edição e arquivamento reais dependem da configuração de{' '}
            <span className="font-mono text-xs text-[#F4F4F5]">VITE_SUPABASE_URL</span> e{' '}
            <span className="font-mono text-xs text-[#F4F4F5]">VITE_SUPABASE_ANON_KEY</span> com as
            migrations aplicadas. Nenhum estabelecimento fictício é exibido.
          </Alert>
        )}

        {feedback && (
          <Alert tone={feedback.tone}>{feedback.message}</Alert>
        )}

        {error && (
          <Alert tone="danger" title="Não foi possível carregar os estabelecimentos">
            <p>{error}</p>
            <div className="mt-3">
              <Button size="sm" variant="secondary" onClick={() => void refreshBusinesses()}>
                Tentar novamente
              </Button>
            </div>
          </Alert>
        )}

        {loading && (
          <div className="flex justify-center py-12">
            <Spinner label="Carregando estabelecimentos autorizados..." />
          </div>
        )}

        {supabaseStatus.configured && !loading && !error && businesses.length === 0 && (
          <EmptyState
            title="Nenhum estabelecimento vinculado à sua conta"
            description="Crie seu primeiro estabelecimento para ativar o painel operacional e definir seu segmento."
            action={
              <Button
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => navigate(APP_ROUTES.onboardingSegment)}
              >
                Criar primeiro estabelecimento
              </Button>
            }
          />
        )}

        {!loading && businesses.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2">
            {businesses.map((biz) => {
              const isSelected = activeBusiness?.id === biz.id;
              const perms = getBusinessPermissions(biz.role);
              const seg = getSegmentBySlug(biz.segmentSlug);
              const category = getSegmentOperationalCategory(seg);
              const locationLabel = [biz.city, biz.state].filter(Boolean).join(' / ');

              return (
                <Card
                  key={biz.id}
                  className={cn(
                    'flex flex-col justify-between gap-5',
                    isSelected && 'border-[#B5BAC4]/70'
                  )}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-[#9BA2B0]">
                          {biz.segmentName}
                          {category ? ` · ${category}` : ''}
                        </p>
                        <h2 className="mt-1 truncate font-display text-lg font-semibold text-[#F4F4F5]">
                          {biz.name}
                        </h2>
                      </div>
                      <span className="shrink-0 text-xs font-medium text-[#B5BAC4]">
                        {biz.isActive ? 'Ativo' : 'Arquivado'}
                      </span>
                    </div>

                    {biz.description && (
                      <p className="mt-3 text-sm leading-relaxed text-[#B5BAC4] line-clamp-2">
                        {biz.description}
                      </p>
                    )}

                    <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-[#262A33] pt-4 text-xs">
                      <div>
                        <dt className="text-[#9BA2B0]">Seu papel</dt>
                        <dd className="mt-0.5 font-medium text-[#F4F4F5]">
                          {BUSINESS_ROLE_LABELS[biz.role]}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#9BA2B0]">Localização</dt>
                        <dd className="mt-0.5 text-[#B5BAC4]">
                          {locationLabel || 'Não informada'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#9BA2B0]">Telefone</dt>
                        <dd className="mt-0.5 text-[#B5BAC4]">{biz.phone || 'Não informado'}</dd>
                      </div>
                      <div>
                        <dt className="text-[#9BA2B0]">E-mail comercial</dt>
                        <dd className="mt-0.5 truncate text-[#B5BAC4]">
                          {biz.email || 'Não informado'}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-[#262A33] pt-4">
                    <Button
                      size="sm"
                      variant={isSelected ? 'secondary' : 'primary'}
                      disabled={isSelected}
                      leftIcon={isSelected ? <Check className="h-3.5 w-3.5" /> : undefined}
                      onClick={() => {
                        const switched = switchBusiness(biz.id);
                        if (switched) {
                          setFeedback({
                            tone: 'success',
                            message: `Contexto ativo alterado para "${biz.name}".`,
                          });
                        }
                      }}
                    >
                      {isSelected ? 'Ativo no painel' : 'Selecionar'}
                    </Button>

                    <Button
                      size="sm"
                      variant="secondary"
                      leftIcon={
                        perms.canEditOperationalInfo ? (
                          <Pencil className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )
                      }
                      onClick={() => openEditModal(biz)}
                    >
                      {perms.canEditOperationalInfo ? 'Editar' : 'Detalhes'}
                    </Button>

                    {perms.canArchiveBusiness && (
                      <Button
                        size="sm"
                        variant={biz.isActive ? 'danger' : 'secondary'}
                        leftIcon={
                          biz.isActive ? (
                            <Archive className="h-3.5 w-3.5" />
                          ) : (
                            <RotateCcw className="h-3.5 w-3.5" />
                          )
                        }
                        onClick={() => {
                          setStatusError(null);
                          setStatusTarget(biz);
                        }}
                      >
                        {biz.isActive ? 'Arquivar' : 'Reativar'}
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(editingBusiness && editValues)}
        onClose={closeEditModal}
        maxWidthClassName="max-w-2xl"
        title={
          editingPermissions.canEditOperationalInfo
            ? 'Editar estabelecimento'
            : 'Detalhes do estabelecimento'
        }
        description={
          editingBusiness
            ? `Papel atual: ${BUSINESS_ROLE_LABELS[editingBusiness.role]}. As permissões também são validadas no PostgreSQL.`
            : undefined
        }
      >
        {editingBusiness && editValues && (
          <form onSubmit={handleSaveEdit} className="flex flex-col gap-6" noValidate>
            {editError && <Alert tone="danger">{editError}</Alert>}

            {!editingPermissions.canEditOperationalInfo && (
              <Alert tone="info">
                Usuários com papel <strong>Funcionário</strong> têm acesso somente leitura aos dados
                cadastrais do estabelecimento.
              </Alert>
            )}

            <BusinessFormFields
              values={editValues}
              onChange={handleEditFieldChange}
              fieldErrors={editFieldErrors}
              disabled={!editingPermissions.canEditOperationalInfo || savingEdit}
              segmentDisabled={!editingPermissions.canChangeSegment}
              segmentHelperText={
                editingPermissions.canChangeSegment
                  ? 'Somente proprietários podem alterar o segmento.'
                  : 'Alteração de segmento restrita ao proprietário.'
              }
            />

            <div className="flex items-center justify-end gap-3 border-t border-[#262A33] pt-4">
              <Button variant="secondary" disabled={savingEdit} onClick={closeEditModal}>
                {editingPermissions.canEditOperationalInfo ? 'Cancelar' : 'Fechar'}
              </Button>
              {editingPermissions.canEditOperationalInfo && (
                <Button type="submit" loading={savingEdit} disabled={savingEdit}>
                  Salvar alterações
                </Button>
              )}
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(statusTarget)}
        onClose={() => {
          if (!updatingStatus) {
            setStatusTarget(null);
            setStatusError(null);
          }
        }}
        title={statusTarget?.isActive ? 'Arquivar estabelecimento' : 'Reativar estabelecimento'}
        description={
          statusTarget?.isActive
            ? 'O estabelecimento ficará marcado como arquivado (is_active = false), preservando o histórico e podendo ser reativado pelo proprietário.'
            : 'O estabelecimento voltará a constar como ativo na sua conta.'
        }
        footer={
          <>
            <Button
              variant="secondary"
              disabled={updatingStatus}
              onClick={() => {
                setStatusTarget(null);
                setStatusError(null);
              }}
            >
              Cancelar
            </Button>
            <Button
              variant={statusTarget?.isActive ? 'danger' : 'primary'}
              loading={updatingStatus}
              disabled={updatingStatus}
              onClick={() => void handleConfirmStatusToggle()}
            >
              {statusTarget?.isActive ? 'Confirmar arquivamento' : 'Confirmar reativação'}
            </Button>
          </>
        }
      >
        {statusError && <Alert tone="danger" className="mb-4">{statusError}</Alert>}
        <p className="text-sm text-[#B5BAC4]">
          Estabelecimento:{' '}
          <span className="font-medium text-[#F4F4F5]">{statusTarget?.name}</span>
        </p>
      </Modal>
    </AppShell>
  );
}
