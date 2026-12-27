import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Car, PawPrint, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { AppShell } from '@/src/components/layout/AppShell';
import { PageMeta } from '@/src/components/seo/PageMeta';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  SegmentedTabs,
  Select,
  Spinner,
  type TabItem,
} from '@/src/components/ui';
import { useAuth } from '@/src/hooks/useAuth';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import { formatCentsToBrl } from '@/src/lib/catalogValidation';
import { formatDateTimeBr, formatIsoDateBr, formatPlate, getTodayIsoDate } from '@/src/lib/operationsValidation';
import { APPOINTMENT_STATUS_CHIP_CLASSES, formatTimeBr } from './appointmentDisplay';
import { listBusinessCustomers } from '@/src/services/customers/customersService';
import { listBusinessServices } from '@/src/services/catalog/servicesService';
import {
  addUnavailableDate,
  changeAppointmentStatus,
  createAppointment,
  createCustomerPet,
  createCustomerVehicle,
  createProfessional,
  listAppointments,
  listBusinessHours,
  listCustomerPets,
  listCustomerVehicles,
  listProfessionals,
  listUnavailableDates,
  removeUnavailableDate,
  rescheduleAppointment,
  saveBusinessHour,
  setProfessionalActiveStatus,
} from '@/src/services/operations/appointmentsService';
import {
  APPOINTMENT_STATUS_LABELS,
  DAY_OF_WEEK_LABELS,
  PAYMENT_METHOD_LABELS,
  type AppointmentRecord,
  type AppointmentStatus,
  type BusinessHourRecord,
  type CustomerPetRecord,
  type CustomerRecord,
  type CustomerVehicleRecord,
  type PaymentMethod,
  type ProfessionalRecord,
  type ServiceRecord,
  type UnavailableDateRecord,
} from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';

type Tab = 'agenda' | 'professionals' | 'hours' | 'pets' | 'vehicles';

function AppointmentsWorkspace({
  businessId,
  segmentSlug,
  timezone,
}: {
  businessId: string;
  segmentSlug: string;
  timezone: string;
}) {
  const { permissions } = useActiveBusiness();
  const isPetShop = segmentSlug === 'pet-shop';
  const isCarWash = segmentSlug === 'car-wash';
  const createFormId = useId();
  const rescheduleFormId = useId();

  const tabs: TabItem<Tab>[] = [
    { value: 'agenda', label: isCarWash ? 'Fila e agenda' : 'Agenda' },
    { value: 'professionals', label: 'Profissionais' },
    { value: 'hours', label: 'Horários e feriados' },
    ...(isPetShop ? [{ value: 'pets' as Tab, label: 'Pets' }] : []),
    ...(isCarWash ? [{ value: 'vehicles' as Tab, label: 'Veículos' }] : []),
  ];

  const [tab, setTab] = useState<Tab>('agenda');
  const [dateFilter, setDateFilter] = useState(() => getTodayIsoDate(timezone));
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [professionals, setProfessionals] = useState<ProfessionalRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [pets, setPets] = useState<CustomerPetRecord[]>([]);
  const [vehicles, setVehicles] = useState<CustomerVehicleRecord[]>([]);
  const [hours, setHours] = useState<BusinessHourRecord[]>([]);
  const [unavailableDates, setUnavailableDates] = useState<UnavailableDateRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; message: string } | null>(null);

  // Modal: Novo agendamento
  const [createOpen, setCreateOpen] = useState(false);
  const [formCustomerId, setFormCustomerId] = useState('');
  const [formProfId, setFormProfId] = useState('');
  const [formServiceIds, setFormServiceIds] = useState<string[]>([]);
  const [formPetId, setFormPetId] = useState('');
  const [formVehicleId, setFormVehicleId] = useState('');
  const [formDate, setFormDate] = useState(() => getTodayIsoDate(timezone));
  const [formTime, setFormTime] = useState('09:00');
  const [formNotes, setFormNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Modal: Reagendar
  const [rescheduleTarget, setRescheduleTarget] = useState<AppointmentRecord | null>(null);
  const [rsDate, setRsDate] = useState('');
  const [rsTime, setRsTime] = useState('');
  const [rsProfId, setRsProfId] = useState('');
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);

  // Modal: Concluir com pagamento registrado
  const [completeTarget, setCompleteTarget] = useState<AppointmentRecord | null>(null);
  const [completePayment, setCompletePayment] = useState<PaymentMethod>('pix');

  // Cadastros auxiliares
  const [newProfName, setNewProfName] = useState('');
  const [newProfRole, setNewProfRole] = useState('');
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayReason, setNewHolidayReason] = useState('');
  const [newPet, setNewPet] = useState({ customerId: '', name: '', species: 'Cão', breed: '', sizeLabel: '' });
  const [newVeh, setNewVeh] = useState({ customerId: '', brand: '', model: '', year: '', plate: '', color: '' });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    const startIso = new Date(`${dateFilter}T00:00:00`).toISOString();
    const endIso = new Date(`${dateFilter}T23:59:59`).toISOString();

    const [aRes, pRes, cRes, sRes, hRes, uRes, petRes, vehRes] = await Promise.all([
      listAppointments({ businessId, startIso, endIso }),
      listProfessionals(businessId),
      listBusinessCustomers({ businessId, status: 'active', page: 1, pageSize: 50 }),
      listBusinessServices({ businessId, status: 'active', page: 1, pageSize: 50 }),
      listBusinessHours(businessId),
      listUnavailableDates(businessId),
      isPetShop ? listCustomerPets(businessId) : Promise.resolve({ ok: true as const, data: [] as CustomerPetRecord[] }),
      isCarWash ? listCustomerVehicles(businessId) : Promise.resolve({ ok: true as const, data: [] as CustomerVehicleRecord[] }),
    ]);

    setLoading(false);
    const firstError =
      (!aRes.ok && aRes.error) ||
      (!pRes.ok && pRes.error) ||
      (!cRes.ok && cRes.error) ||
      (!sRes.ok && sRes.error) ||
      (!hRes.ok && hRes.error) ||
      (!uRes.ok && uRes.error) ||
      (!petRes.ok && petRes.error) ||
      (!vehRes.ok && vehRes.error) ||
      null;
    if (firstError) setError(firstError);
    if (aRes.ok && aRes.data) setAppointments(aRes.data);
    if (pRes.ok && pRes.data) setProfessionals(pRes.data);
    if (cRes.ok && cRes.data) setCustomers(cRes.data.items);
    if (sRes.ok && sRes.data) setServices(sRes.data.items);
    if (hRes.ok && hRes.data) setHours(hRes.data);
    if (uRes.ok && uRes.data) setUnavailableDates(uRes.data);
    if (petRes.ok && petRes.data) setPets(petRes.data);
    if (vehRes.ok && vehRes.data) setVehicles(vehRes.data);
  }, [businessId, dateFilter, isPetShop, isCarWash]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const toggleService = (id: string) => {
    setFormServiceIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleCreateAppointment = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setCreateError(null);
    setFeedback(null);
    setSubmitting(true);
    try {
      const startsAtIso = new Date(`${formDate}T${formTime}:00`).toISOString();
      const res = await createAppointment({
        businessId,
        customerId: formCustomerId,
        professionalId: formProfId,
        serviceIds: formServiceIds,
        startsAtIso,
        petId: isPetShop && formPetId ? formPetId : null,
        vehicleId: isCarWash && formVehicleId ? formVehicleId : null,
        notes: formNotes,
      });
      if (!res.ok) {
        setCreateError(res.error ?? 'Não foi possível criar o agendamento.');
        return;
      }
      setCreateOpen(false);
      setCreateError(null);
      setFormServiceIds([]);
      setFormNotes('');
      setFeedback({ tone: 'success', message: 'Agendamento criado. O sistema impede horários em conflito.' });
      await loadAll();
    } catch {
      setCreateError('Não foi possível criar o agendamento. Verifique a data e o horário informados.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (appt: AppointmentRecord, newStatus: AppointmentStatus, paymentMethod?: PaymentMethod) => {
    setFeedback(null);
    const res = await changeAppointmentStatus({
      businessId,
      appointmentId: appt.id,
      newStatus,
      paymentMethod,
    });
    if (!res.ok) {
      setFeedback({ tone: 'danger', message: res.error ?? 'Não foi possível atualizar o status.' });
      return;
    }
    setCompleteTarget(null);
    setFeedback({ tone: 'success', message: `Status alterado para ${APPOINTMENT_STATUS_LABELS[newStatus]}.` });
    await loadAll();
  };

  const handleReschedule = async (e: FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget || submitting) return;
    setRescheduleError(null);
    setSubmitting(true);
    try {
      const startsAtIso = new Date(`${rsDate}T${rsTime}:00`).toISOString();
      const res = await rescheduleAppointment({
        businessId,
        appointmentId: rescheduleTarget.id,
        professionalId: rsProfId,
        startsAtIso,
      });
      if (!res.ok) {
        setRescheduleError(res.error ?? 'Não foi possível reagendar.');
        return;
      }
      setRescheduleTarget(null);
      setRescheduleError(null);
      setFeedback({ tone: 'success', message: 'Agendamento reagendado com segurança.' });
      await loadAll();
    } catch {
      setRescheduleError('Não foi possível reagendar. Verifique a data e o horário informados.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddProf = async (e: FormEvent) => {
    e.preventDefault();
    const res = await createProfessional({ businessId, name: newProfName, roleLabel: newProfRole });
    if (!res.ok) {
      setFeedback({ tone: 'danger', message: res.error ?? 'Erro ao cadastrar profissional.' });
      return;
    }
    setNewProfName('');
    setNewProfRole('');
    setFeedback({ tone: 'success', message: 'Profissional cadastrado.' });
    await loadAll();
  };

  const handleToggleDay = async (dow: number) => {
    const existing = hours.find((h) => h.dayOfWeek === dow);
    const next: BusinessHourRecord = existing
      ? { ...existing, isOpen: !existing.isOpen }
      : { businessId, dayOfWeek: dow, isOpen: true, openTime: '08:00', closeTime: '18:00', breakStart: null, breakEnd: null };
    const res = await saveBusinessHour(next);
    if (!res.ok) {
      setFeedback({ tone: 'danger', message: res.error ?? 'Erro ao salvar horário.' });
      return;
    }
    await loadAll();
  };

  const handleSaveHourRow = async (record: BusinessHourRecord) => {
    const res = await saveBusinessHour(record);
    if (!res.ok) {
      setFeedback({ tone: 'danger', message: res.error ?? 'Erro ao atualizar expediente.' });
      return;
    }
    setFeedback({ tone: 'success', message: `Horário de ${DAY_OF_WEEK_LABELS[record.dayOfWeek]} atualizado.` });
    await loadAll();
  };

  const handleAddHoliday = async (e: FormEvent) => {
    e.preventDefault();
    if (!newHolidayDate) return;
    const res = await addUnavailableDate({ businessId, unavailableDate: newHolidayDate, reason: newHolidayReason });
    if (!res.ok) {
      setFeedback({ tone: 'danger', message: res.error ?? 'Erro ao registrar data.' });
      return;
    }
    setNewHolidayDate('');
    setNewHolidayReason('');
    await loadAll();
  };

  const handleAddPet = async (e: FormEvent) => {
    e.preventDefault();
    const res = await createCustomerPet({ businessId, ...newPet });
    if (!res.ok) {
      setFeedback({ tone: 'danger', message: res.error ?? 'Erro ao cadastrar animal.' });
      return;
    }
    setNewPet({ customerId: '', name: '', species: 'Cão', breed: '', sizeLabel: '' });
    setFeedback({ tone: 'success', message: 'Pet cadastrado com sucesso.' });
    await loadAll();
  };

  const handleAddVehicle = async (e: FormEvent) => {
    e.preventDefault();
    const res = await createCustomerVehicle({ businessId, ...newVeh });
    if (!res.ok) {
      setFeedback({ tone: 'danger', message: res.error ?? 'Erro ao cadastrar veículo.' });
      return;
    }
    setNewVeh({ customerId: '', brand: '', model: '', year: '', plate: '', color: '' });
    setFeedback({ tone: 'success', message: 'Veículo cadastrado com sucesso.' });
    await loadAll();
  };

  return (
    <div className="flex flex-col gap-6">
      {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs items={tabs} value={tab} onChange={setTab} />
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => void loadAll()} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
            Atualizar
          </Button>
          <Button
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setCreateError(null);
              setFormDate(dateFilter);
              setCreateOpen(true);
            }}
          >
            Novo agendamento
          </Button>
        </div>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner label="Carregando agenda..." />
        </div>
      ) : (
        <>
          {tab === 'agenda' && (
            <>
              <Card padded={false} className="p-4 flex flex-wrap items-center gap-3">
                <CalendarDays className="h-4 w-4 text-[#B5BAC4]" aria-hidden="true" />
                <div className="w-44">
                  <Input
                    type="date"
                    aria-label="Filtrar data da agenda"
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                  />
                </div>
                <span className="text-xs text-[#9BA2B0] tabular-nums">
                  {appointments.length} agendamento(s) na data selecionada
                </span>
              </Card>

              {appointments.length === 0 ? (
                <EmptyState
                  title="Nenhum agendamento para esta data"
                  description="Reserve um horário para organizar a agenda do dia. O sistema impede horários em conflito."
                  action={
                    <Button
                      leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                      onClick={() => {
                        setCreateError(null);
                        setFormDate(dateFilter);
                        setCreateOpen(true);
                      }}
                    >
                      Agendar horário
                    </Button>
                  }
                />
              ) : (
                <div className="flex flex-col gap-3">
                  {appointments.map((appt) => {
                    const closed = ['completed', 'canceled', 'no_show'].includes(appt.status);
                    return (
                      <Card key={appt.id} padded={false} className="p-4 sm:p-5">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                          <div className="flex items-start gap-3.5 min-w-0">
                            <div className="shrink-0 rounded-lg border border-[#262A33] bg-[#0B0C0F] px-3 py-2 text-center">
                              <p className="font-display text-lg font-semibold leading-none tabular-nums text-[#F4F4F5]">
                                {formatTimeBr(appt.startsAt, timezone)}
                              </p>
                              <p className="mt-1 text-[11px] tabular-nums text-[#9BA2B0]">
                                {appt.durationMinutes} min
                              </p>
                            </div>

                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                {isCarWash && appt.queueNumber && (
                                  <span className="font-mono text-xs text-[#B5BAC4]">Fila #{appt.queueNumber}</span>
                                )}
                                <span className="text-base font-semibold text-[#F4F4F5]">{appt.customerName}</span>
                                <span
                                  className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-medium ${APPOINTMENT_STATUS_CHIP_CLASSES[appt.status]}`}
                                >
                                  {APPOINTMENT_STATUS_LABELS[appt.status]}
                                </span>
                              </div>
                              <p className="mt-1 text-sm text-[#B5BAC4]">
                                {appt.items.map((i) => i.serviceName).join(', ') || 'Atendimento'} ·{' '}
                                <span className="font-mono text-xs text-[#F4F4F5] tabular-nums">
                                  {formatCentsToBrl(appt.totalCents)}
                                </span>
                              </p>
                              <p className="mt-1 text-xs text-[#9BA2B0] tabular-nums">
                                {formatDateTimeBr(appt.startsAt, timezone)} · Profissional: {appt.professionalName}
                              </p>
                              {appt.petName && (
                                <p className="mt-1 inline-flex items-center gap-1 text-xs text-[#B5BAC4]">
                                  <PawPrint className="h-3 w-3" aria-hidden="true" /> Pet: {appt.petName}
                                </p>
                              )}
                              {appt.vehicleLabel && (
                                <p className="mt-1 inline-flex items-center gap-1 text-xs text-[#B5BAC4]">
                                  <Car className="h-3 w-3" aria-hidden="true" /> Veículo: {appt.vehicleLabel}
                                </p>
                              )}
                            </div>
                          </div>

                          {!closed && (
                            <div className="flex flex-wrap gap-2">
                              {appt.status === 'scheduled' && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  className="min-h-[44px] h-11"
                                  onClick={() => void handleStatusChange(appt, 'confirmed')}
                                >
                                  Confirmar
                                </Button>
                              )}
                              {(appt.status === 'scheduled' || appt.status === 'confirmed') && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  className="min-h-[44px] h-11"
                                  onClick={() => void handleStatusChange(appt, 'in_progress')}
                                >
                                  Iniciar
                                </Button>
                              )}
                              <Button
                                size="sm"
                                className="min-h-[44px] h-11"
                                onClick={() => setCompleteTarget(appt)}
                              >
                                Concluir
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="min-h-[44px] h-11"
                                onClick={() => {
                                  setRescheduleError(null);
                                  setRescheduleTarget(appt);
                                  setRsProfId(appt.professionalId);
                                  setRsDate(appt.startsAt.slice(0, 10));
                                  setRsTime('10:00');
                                }}
                              >
                                Reagendar
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="min-h-[44px] h-11"
                                onClick={() => void handleStatusChange(appt, 'no_show')}
                              >
                                Ausência
                              </Button>
                              {permissions.canCancelOperations && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="min-h-[44px] h-11"
                                  onClick={() => void handleStatusChange(appt, 'canceled')}
                                >
                                  Cancelar
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {tab === 'professionals' && (
            <div className="flex flex-col gap-4">
              {permissions.canManageScheduleConfig && (
                <Card>
                  <form onSubmit={handleAddProf} className="grid gap-3 sm:grid-cols-3 sm:items-end">
                    <Input label="Nome do profissional" value={newProfName} onChange={(e) => setNewProfName(e.target.value)} required />
                    <Input label="Função (opcional)" value={newProfRole} onChange={(e) => setNewProfRole(e.target.value)} placeholder="Ex.: Barbeiro, Esteticista" />
                    <Button type="submit">Adicionar</Button>
                  </form>
                </Card>
              )}
              {professionals.length === 0 ? (
                <EmptyState title="Nenhum profissional cadastrado" description="Cadastre pelo menos um profissional ou recurso para abrir agendamentos." />
              ) : (
                <Card padded={false} className="divide-y divide-[#262A33]">
                  {professionals.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm">
                      <div>
                        <p className="font-medium text-[#F4F4F5]">{p.name}</p>
                        <p className="text-xs text-[#9BA2B0]">{p.roleLabel ?? 'Responsável'} · {p.isActive ? 'Ativo' : 'Inativo'}</p>
                      </div>
                      {permissions.canManageScheduleConfig && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void setProfessionalActiveStatus({ businessId, professionalId: p.id, isActive: !p.isActive }).then(loadAll)}
                        >
                          {p.isActive ? 'Desativar' : 'Reativar'}
                        </Button>
                      )}
                    </div>
                  ))}
                </Card>
              )}
            </div>
          )}

          {tab === 'hours' && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <h3 className="text-sm font-semibold text-[#F4F4F5]">Horário de funcionamento</h3>
                <p className="mt-1 text-xs text-[#9BA2B0]">Agendamentos fora destes horários são recusados.</p>
                <div className="mt-4 flex flex-col gap-3">
                  {DAY_OF_WEEK_LABELS.map((label, dow) => {
                    const row = hours.find((h) => h.dayOfWeek === dow) ?? {
                      businessId,
                      dayOfWeek: dow,
                      isOpen: false,
                      openTime: '08:00',
                      closeTime: '18:00',
                      breakStart: null,
                      breakEnd: null,
                    };
                    return (
                      <div key={dow} className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262A33] pb-3 text-xs">
                        <label className="flex min-h-[44px] items-center gap-2 font-medium text-[#F4F4F5] cursor-pointer">
                          <input
                            type="checkbox"
                            className="h-5 w-5"
                            checked={row.isOpen}
                            disabled={!permissions.canManageScheduleConfig}
                            onChange={() => void handleToggleDay(dow)}
                          />
                          {label}
                        </label>
                        {row.isOpen && (
                          <div className="flex items-center gap-2">
                            <input
                              type="time"
                              aria-label={`Abertura ${label}`}
                              className="min-h-[44px] h-11 sm:h-9 sm:min-h-0 rounded-[10px] border border-[#262A33] bg-[#0B0C0F] px-2.5 py-1 text-base sm:text-xs tabular-nums text-[#F4F4F5]"
                              defaultValue={row.openTime}
                              disabled={!permissions.canManageScheduleConfig}
                              onBlur={(e) => void handleSaveHourRow({ ...row, openTime: e.target.value })}
                            />
                            <span className="text-[#9BA2B0]">às</span>
                            <input
                              type="time"
                              aria-label={`Fechamento ${label}`}
                              className="min-h-[44px] h-11 sm:h-9 sm:min-h-0 rounded-[10px] border border-[#262A33] bg-[#0B0C0F] px-2.5 py-1 text-base sm:text-xs tabular-nums text-[#F4F4F5]"
                              defaultValue={row.closeTime}
                              disabled={!permissions.canManageScheduleConfig}
                              onBlur={(e) => void handleSaveHourRow({ ...row, closeTime: e.target.value })}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Card>

              <Card>
                <h3 className="text-sm font-semibold text-[#F4F4F5]">Feriados e datas indisponíveis</h3>
                {permissions.canManageScheduleConfig && (
                  <form onSubmit={handleAddHoliday} className="mt-4 flex flex-col gap-3">
                    <Input type="date" label="Data" value={newHolidayDate} onChange={(e) => setNewHolidayDate(e.target.value)} required />
                    <Input label="Motivo" value={newHolidayReason} onChange={(e) => setNewHolidayReason(e.target.value)} placeholder="Ex.: Feriado nacional" required />
                    <Button type="submit" size="sm">Bloquear data</Button>
                  </form>
                )}
                <ul className="mt-4 divide-y divide-[#262A33]">
                  {unavailableDates.length === 0 ? (
                    <li className="py-3 text-xs text-[#9BA2B0]">Nenhuma data bloqueada.</li>
                  ) : (
                    unavailableDates.map((d) => (
                      <li key={d.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                        <span className="text-[#F4F4F5] tabular-nums">{formatIsoDateBr(d.unavailableDate)} — {d.reason}</span>
                        {permissions.canManageScheduleConfig && (
                          <button
                            type="button"
                            aria-label={`Remover ${formatIsoDateBr(d.unavailableDate)}`}
                            onClick={() => void removeUnavailableDate({ businessId, id: d.id }).then(loadAll)}
                            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-[#B5BAC4] hover:bg-[#191C22] hover:text-[#F87171] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </li>
                    ))
                  )}
                </ul>
              </Card>
            </div>
          )}

          {tab === 'pets' && isPetShop && (
            <div className="flex flex-col gap-4">
              <Card>
                <form onSubmit={handleAddPet} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 sm:items-end">
                  <Select
                    label="Tutor (cliente)"
                    options={[{ value: '', label: 'Selecione...' }, ...customers.map((c) => ({ value: c.id, label: c.fullName }))]}
                    value={newPet.customerId}
                    onChange={(e) => setNewPet((p) => ({ ...p, customerId: e.target.value }))}
                  />
                  <Input label="Nome do pet" value={newPet.name} onChange={(e) => setNewPet((p) => ({ ...p, name: e.target.value }))} required />
                  <Input label="Espécie" value={newPet.species} onChange={(e) => setNewPet((p) => ({ ...p, species: e.target.value }))} />
                  <Input label="Porte / raça (não clínico)" value={newPet.breed} onChange={(e) => setNewPet((p) => ({ ...p, breed: e.target.value }))} />
                  <Button type="submit">Cadastrar pet</Button>
                </form>
              </Card>
              <Card padded={false} className="divide-y divide-[#262A33]">
                {pets.length === 0 ? (
                  <p className="p-5 text-xs text-[#9BA2B0]">Nenhum pet cadastrado ainda.</p>
                ) : (
                  pets.map((p) => (
                    <div key={p.id} className="px-5 py-3 text-sm">
                      <span className="font-medium text-[#F4F4F5]">{p.name}</span>{' '}
                      <span className="text-xs text-[#9BA2B0]">· {p.species}{p.breed ? ` (${p.breed})` : ''}</span>
                    </div>
                  ))
                )}
              </Card>
            </div>
          )}

          {tab === 'vehicles' && isCarWash && (
            <div className="flex flex-col gap-4">
              <Card>
                <form onSubmit={handleAddVehicle} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 sm:items-end">
                  <Select
                    label="Cliente"
                    options={[{ value: '', label: 'Selecione...' }, ...customers.map((c) => ({ value: c.id, label: c.fullName }))]}
                    value={newVeh.customerId}
                    onChange={(e) => setNewVeh((v) => ({ ...v, customerId: e.target.value }))}
                  />
                  <Input label="Marca" value={newVeh.brand} onChange={(e) => setNewVeh((v) => ({ ...v, brand: e.target.value }))} required />
                  <Input label="Modelo" value={newVeh.model} onChange={(e) => setNewVeh((v) => ({ ...v, model: e.target.value }))} required />
                  <Input label="Placa (opcional)" value={newVeh.plate} onChange={(e) => setNewVeh((v) => ({ ...v, plate: formatPlate(e.target.value) }))} />
                  <Button type="submit">Cadastrar veículo</Button>
                </form>
              </Card>
              <Card padded={false} className="divide-y divide-[#262A33]">
                {vehicles.length === 0 ? (
                  <p className="p-5 text-xs text-[#9BA2B0]">Nenhum veículo cadastrado ainda.</p>
                ) : (
                  vehicles.map((v) => (
                    <div key={v.id} className="px-5 py-3 text-sm">
                      <span className="font-medium text-[#F4F4F5]">{v.brand} {v.model}</span>{' '}
                      <span className="font-mono text-xs text-[#9BA2B0]">{v.plate ?? 'Sem placa'}</span>
                    </div>
                  ))
                )}
              </Card>
            </div>
          )}
        </>
      )}

      {/* Modal: Novo Agendamento */}
      <Modal
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setCreateError(null);
        }}
        scrollable
        title="Novo agendamento"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setCreateOpen(false);
                setCreateError(null);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" form={createFormId} disabled={submitting}>
              {submitting ? 'Salvando...' : 'Agendar'}
            </Button>
          </>
        }
      >
        <form id={createFormId} onSubmit={handleCreateAppointment} className="flex flex-col gap-4">
          {createError && <Alert tone="danger">{createError}</Alert>}
          <Select
            label="Cliente"
            options={[{ value: '', label: 'Selecione um cliente' }, ...customers.map((c) => ({ value: c.id, label: c.fullName }))]}
            value={formCustomerId}
            onChange={(e) => setFormCustomerId(e.target.value)}
            required
          />
          <Select
            label="Profissional / responsável"
            options={[{ value: '', label: 'Selecione' }, ...professionals.filter((p) => p.isActive).map((p) => ({ value: p.id, label: p.name }))]}
            value={formProfId}
            onChange={(e) => setFormProfId(e.target.value)}
            required
          />
          <div>
            <p className="mb-2 text-xs font-medium text-[#B5BAC4]">Serviços (selecione um ou mais)</p>
            <div className="grid max-h-48 gap-1 overflow-y-auto rounded-md border border-[#262A33] bg-[#14161B] p-2">
              {services.length === 0 ? (
                <div className="p-2 text-xs text-[#9BA2B0]">
                  <p>Primeiro cadastre um serviço no menu Serviços.</p>
                  <Link
                    to={APP_ROUTES.services}
                    onClick={() => setCreateOpen(false)}
                    className="mt-2 inline-flex min-h-[44px] items-center font-medium text-[#9DB38F] hover:text-[#C7D7BC]"
                  >
                    Ir para Serviços
                  </Link>
                </div>
              ) : (
                services.map((s) => (
                  <label
                    key={s.id}
                    className="flex min-h-[44px] items-center justify-between gap-2 rounded-md px-2 text-xs text-[#F4F4F5] hover:bg-[#191C22] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        className="h-5 w-5 shrink-0 accent-[#9DB38F]"
                        checked={formServiceIds.includes(s.id)}
                        onChange={() => toggleService(s.id)}
                      />
                      {s.name} ({s.durationMinutes ?? 30} min)
                    </span>
                    <span className="shrink-0 font-mono text-[#B5BAC4] tabular-nums">{formatCentsToBrl(s.priceCents)}</span>
                  </label>
                ))
              )}
            </div>
          </div>
          {isPetShop && pets.length > 0 && (
            <Select
              label="Pet (opcional)"
              options={[{ value: '', label: 'Sem vínculo' }, ...pets.map((p) => ({ value: p.id, label: p.name }))]}
              value={formPetId}
              onChange={(e) => setFormPetId(e.target.value)}
            />
          )}
          {isCarWash && vehicles.length > 0 && (
            <Select
              label="Veículo (opcional)"
              options={[{ value: '', label: 'Sem vínculo' }, ...vehicles.map((v) => ({ value: v.id, label: `${v.brand} ${v.model} ${v.plate ?? ''}` }))]}
              value={formVehicleId}
              onChange={(e) => setFormVehicleId(e.target.value)}
            />
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Input type="date" label="Data" value={formDate} onChange={(e) => setFormDate(e.target.value)} required />
            <Input type="time" label="Horário" value={formTime} onChange={(e) => setFormTime(e.target.value)} required />
          </div>
          <Input label="Observações operacionais" value={formNotes} onChange={(e) => setFormNotes(e.target.value)} />
        </form>
      </Modal>

      {/* Modal: Reagendar */}
      <Modal
        open={Boolean(rescheduleTarget)}
        onClose={() => {
          setRescheduleTarget(null);
          setRescheduleError(null);
        }}
        scrollable
        title="Reagendar atendimento"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setRescheduleTarget(null);
                setRescheduleError(null);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" form={rescheduleFormId} disabled={submitting}>
              Confirmar reagendamento
            </Button>
          </>
        }
      >
        <form id={rescheduleFormId} onSubmit={handleReschedule} className="flex flex-col gap-4">
          {rescheduleError && <Alert tone="danger">{rescheduleError}</Alert>}
          <Select
            label="Profissional"
            options={professionals.filter((p) => p.isActive).map((p) => ({ value: p.id, label: p.name }))}
            value={rsProfId}
            onChange={(e) => setRsProfId(e.target.value)}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input type="date" label="Nova data" value={rsDate} onChange={(e) => setRsDate(e.target.value)} required />
            <Input type="time" label="Novo horário" value={rsTime} onChange={(e) => setRsTime(e.target.value)} required />
          </div>
        </form>
      </Modal>

      {/* Modal: Concluir com pagamento registrado */}
      <Modal
        open={Boolean(completeTarget)}
        onClose={() => setCompleteTarget(null)}
        scrollable
        title="Concluir atendimento"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCompleteTarget(null)}>Voltar</Button>
            <Button onClick={() => completeTarget && void handleStatusChange(completeTarget, 'completed', completePayment)}>
              Confirmar conclusão
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-[#B5BAC4]">
            Valor registrado no atendimento: <strong className="text-[#F4F4F5]">{formatCentsToBrl(completeTarget?.totalCents)}</strong>. Nenhum dado de cartão é armazenado.
          </p>
          <Select
            label="Forma de pagamento informada"
            options={Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => ({ value, label }))}
            value={completePayment}
            onChange={(e) => setCompletePayment(e.target.value as PaymentMethod)}
          />
        </div>
      </Modal>
    </div>
  );
}

export function AppointmentsPage() {
  const { supabaseStatus } = useAuth();
  const { activeBusiness, loading, switchVersion } = useActiveBusiness();

  return (
    <AppShell breadcrumb={activeBusiness ? activeBusiness.name : 'Operações'} title="Agenda e atendimentos">
      <PageMeta
        title="Agenda — BREVIO"
        description="Gerenciamento de agendamentos, profissionais, disponibilidade e conflitos de horário."
        noindex={true}
        canonicalPath={APP_ROUTES.appointments}
      />
      <div className="mx-auto max-w-6xl">
        {!supabaseStatus.configured ? (
          <Alert tone="warning" title="Banco de dados Supabase não conectado">
            A agenda utiliza prevenção de conflitos no PostgreSQL (<span className="font-mono text-xs">btree_gist</span>). Conecte o Supabase para operar com dados reais.
          </Alert>
        ) : loading && !activeBusiness ? (
          <div className="flex justify-center py-12"><Spinner label="Carregando contexto..." /></div>
        ) : !activeBusiness ? (
          <EmptyState title="Nenhum estabelecimento selecionado" description="Selecione um estabelecimento para acessar a agenda." />
        ) : (
          <AppointmentsWorkspace
            key={`${activeBusiness.id}:${switchVersion}`}
            businessId={activeBusiness.id}
            segmentSlug={activeBusiness.segmentSlug}
            timezone={activeBusiness.timezone || 'America/Sao_Paulo'}
          />
        )}
      </div>
    </AppShell>
  );
}
