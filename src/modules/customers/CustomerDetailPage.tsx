import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Archive, ArrowLeft, Pencil, RotateCcw } from 'lucide-react';
import { AppShell } from '@/src/components/layout/AppShell';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { Alert, Button, Card, CardHeader, EmptyState, Modal, Spinner } from '@/src/components/ui';
import { useAuth } from '@/src/hooks/useAuth';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import {
  getBusinessCustomerById,
  setCustomerActiveStatus,
  updateCustomer,
} from '@/src/services/customers/customersService';
import type { BusinessRole, CustomerFormInput, CustomerRecord } from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';
import { CustomerFormModal } from './CustomerFormModal';

function formatDateTimeBr(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(isoDate));
  } catch {
    return '—';
  }
}

function CustomerDetailContent({
  businessId,
  customerId,
  role,
}: {
  businessId: string;
  customerId: string;
  role: BusinessRole;
}) {
  const { permissions } = useActiveBusiness();

  const [customer, setCustomer] = useState<CustomerRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; message: string } | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const loadCustomer = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await getBusinessCustomerById({ businessId, customerId });
    if (!result.ok || !result.data) {
      setCustomer(null);
      setError(result.error ?? 'Cliente não encontrado ou sem permissão de acesso.');
      setLoading(false);
      return;
    }
    setCustomer(result.data);
    setLoading(false);
  }, [businessId, customerId]);

  useEffect(() => {
    void loadCustomer();
  }, [loadCustomer]);

  const handleEditSubmit = async (input: CustomerFormInput) => {
    if (!customer) return { ok: false, error: 'Cliente inválido.' };
    setFeedback(null);
    const result = await updateCustomer({
      businessId,
      customerId: customer.id,
      role,
      input,
    });
    if (!result.ok || !result.data) {
      return { ok: false, error: result.error ?? 'Não foi possível salvar as alterações.' };
    }
    setCustomer(result.data);
    setEditOpen(false);
    setFeedback({ tone: 'success', message: 'Cadastro atualizado com sucesso.' });
    return { ok: true };
  };

  const handleConfirmStatusToggle = async () => {
    if (!customer || updatingStatus) return;
    setUpdatingStatus(true);
    setStatusError(null);
    setFeedback(null);

    const nextActive = !customer.isActive;
    const result = await setCustomerActiveStatus({
      businessId,
      customerId: customer.id,
      role,
      isActive: nextActive,
    });

    setUpdatingStatus(false);

    if (!result.ok || !result.data) {
      setStatusError(result.error ?? 'Não foi possível alterar o status do cliente.');
      return;
    }

    setCustomer(result.data);
    setStatusModalOpen(false);
    setFeedback({
      tone: 'success',
      message: nextActive ? 'Cliente reativado com sucesso.' : 'Cliente arquivado com sucesso.',
    });
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner label="Carregando detalhes do cliente..." />
      </div>
    );
  }

  if (error || !customer) {
    return (
      <Alert tone="danger" title="Acesso indisponível">
        <p>{error ?? 'Cliente não encontrado ou sem permissão de acesso.'}</p>
        <div className="mt-4">
          <Link
            to={APP_ROUTES.customers}
            className="inline-flex min-h-[44px] h-11 sm:h-9 sm:min-h-0 items-center gap-2 rounded-md border border-[#262A33] bg-[#191C22] px-3.5 text-xs font-medium text-[#F4F4F5] hover:border-[#363C49]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Voltar para clientes
          </Link>
        </div>
      </Alert>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          to={APP_ROUTES.customers}
          className="inline-flex min-h-[44px] items-center gap-2 text-sm text-[#B5BAC4] hover:text-[#F4F4F5] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar para clientes
        </Link>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

      <Card>
        <CardHeader
          title={customer.fullName}
          description={`Status: ${customer.isActive ? 'Ativo' : 'Arquivado'}`}
          action={
            <div className="flex flex-wrap items-center justify-end gap-2">
              {permissions.canEditCustomers && (
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<Pencil className="h-3.5 w-3.5" />}
                  onClick={() => setEditOpen(true)}
                >
                  Editar
                </Button>
              )}
              {permissions.canArchiveCustomers && (
                <Button
                  size="sm"
                  variant={customer.isActive ? 'danger' : 'secondary'}
                  leftIcon={
                    customer.isActive ? (
                      <Archive className="h-3.5 w-3.5" />
                    ) : (
                      <RotateCcw className="h-3.5 w-3.5" />
                    )
                  }
                  onClick={() => {
                    setStatusError(null);
                    setStatusModalOpen(true);
                  }}
                >
                  {customer.isActive ? 'Arquivar' : 'Reativar'}
                </Button>
              )}
            </div>
          }
        />

        <dl className="mt-6 grid gap-5 border-t border-[#262A33] pt-6 sm:grid-cols-2 text-sm">
          <div>
            <dt className="text-xs text-[#9BA2B0]">Telefone</dt>
            <dd className="mt-1 text-[#F4F4F5] tabular-nums">{customer.phone ?? 'Não informado'}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#9BA2B0]">E-mail</dt>
            <dd className="mt-1 text-[#F4F4F5] break-all">{customer.email ?? 'Não informado'}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-[#9BA2B0]">Observações</dt>
            <dd className="mt-1 whitespace-pre-wrap text-[#B5BAC4] leading-relaxed">
              {customer.notes ?? 'Nenhuma observação cadastrada.'}
            </dd>
          </div>
        </dl>

        <dl className="mt-6 grid gap-4 border-t border-[#262A33] pt-6 sm:grid-cols-3 text-xs">
          <div>
            <dt className="text-[#9BA2B0]">Data de cadastro</dt>
            <dd className="mt-1 tabular-nums text-[#B5BAC4]">
              {formatDateTimeBr(customer.createdAt)}
            </dd>
          </div>
          <div>
            <dt className="text-[#9BA2B0]">Última atualização</dt>
            <dd className="mt-1 tabular-nums text-[#B5BAC4]">
              {formatDateTimeBr(customer.updatedAt)}
            </dd>
          </div>
          {!customer.isActive && (
            <div>
              <dt className="text-[#9BA2B0]">Arquivado em</dt>
              <dd className="mt-1 tabular-nums text-[#B5BAC4]">
                {formatDateTimeBr(customer.archivedAt)}
              </dd>
            </div>
          )}
        </dl>
      </Card>

      <CustomerFormModal
        open={editOpen}
        mode="edit"
        initialCustomer={customer}
        onClose={() => setEditOpen(false)}
        onSubmit={handleEditSubmit}
      />

      <Modal
        open={statusModalOpen}
        onClose={() => {
          if (!updatingStatus) {
            setStatusModalOpen(false);
            setStatusError(null);
          }
        }}
        title={customer.isActive ? 'Arquivar cliente' : 'Reativar cliente'}
        description={
          customer.isActive
            ? 'O registro será mantido como arquivado, preservando integridade para módulos futuros.'
            : 'O cliente voltará a aparecer na listagem principal de ativos.'
        }
        footer={
          <>
            <Button
              variant="secondary"
              disabled={updatingStatus}
              onClick={() => {
                setStatusModalOpen(false);
                setStatusError(null);
              }}
            >
              Cancelar
            </Button>
            <Button
              variant={customer.isActive ? 'danger' : 'primary'}
              loading={updatingStatus}
              onClick={() => void handleConfirmStatusToggle()}
            >
              {customer.isActive ? 'Confirmar arquivamento' : 'Confirmar reativação'}
            </Button>
          </>
        }
      >
        {statusError && (
          <Alert tone="danger" className="mb-4">
            {statusError}
          </Alert>
        )}
        <p className="text-sm text-[#B5BAC4]">
          Cliente: <span className="font-medium text-[#F4F4F5]">{customer.fullName}</span>
        </p>
      </Modal>
    </div>
  );
}

export function CustomerDetailPage() {
  const { customerId } = useParams<{ customerId: string }>();
  const navigate = useNavigate();
  const { supabaseStatus } = useAuth();
  const { activeBusiness, loading, switchVersion } = useActiveBusiness();

  return (
    <AppShell
      breadcrumb={activeBusiness ? `${activeBusiness.name} · Clientes` : 'Clientes'}
      title="Detalhes do cliente"
    >
      <PageMeta
        title="Detalhes do cliente — BREVIO"
        description="Consulta individual protegida dos dados cadastrais do cliente."
        noindex={true}
        canonicalPath={APP_ROUTES.customers}
      />

      <div className="mx-auto max-w-4xl">
        {!supabaseStatus.configured ? (
          <Alert tone="warning" title="Banco de dados Supabase não conectado">
            Conecte um projeto Supabase real para consultar detalhes individuais de clientes.
          </Alert>
        ) : loading && !activeBusiness ? (
          <div className="flex justify-center py-12">
            <Spinner label="Carregando contexto do estabelecimento..." />
          </div>
        ) : !activeBusiness ? (
          <EmptyState
            title="Nenhum estabelecimento selecionado"
            description="Selecione um estabelecimento para visualizar seus clientes."
            action={
              <Button onClick={() => navigate(APP_ROUTES.businesses)}>
                Ir para estabelecimentos
              </Button>
            }
          />
        ) : !customerId ? (
          <Alert tone="danger">Identificador de cliente inválido.</Alert>
        ) : (
          <CustomerDetailContent
            key={`${activeBusiness.id}:${customerId}:${switchVersion}`}
            businessId={activeBusiness.id}
            customerId={customerId}
            role={activeBusiness.role}
          />
        )}
      </div>
    </AppShell>
  );
}
