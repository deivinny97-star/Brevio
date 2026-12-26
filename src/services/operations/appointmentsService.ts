import { getSupabaseClient } from '@/src/services/supabase/client';
import { normalizeAppError } from '@/src/lib/errors';
import { isValidUuid } from '@/src/lib/validation';
import { generateIdempotencyKey } from '@/src/lib/catalogValidation';
import type { ServiceResult } from '@/src/services/businesses/businessesService';
import type {
  AppointmentItemRecord,
  AppointmentRecord,
  AppointmentStatus,
  BusinessHourRecord,
  CustomerPetRecord,
  CustomerVehicleRecord,
  PaymentMethod,
  ProfessionalRecord,
  UnavailableDateRecord,
} from '@/src/types/domain';

const SUPABASE_UNCONFIGURED = {
  ok: false as const,
  code: 'supabase_unconfigured',
  error: 'Banco de dados Supabase ainda não conectado neste ambiente.',
  retryable: false,
};

export async function listProfessionals(businessId: string): Promise<ServiceResult<ProfessionalRecord[]>> {
  if (!isValidUuid(businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { data, error } = await client
      .from('professionals')
      .select('id, business_id, name, role_label, is_active')
      .eq('business_id', businessId)
      .order('name', { ascending: true });

    if (error) {
      const n = normalizeAppError(error, 'Não foi possível carregar os profissionais.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }

    return {
      ok: true,
      data: (data ?? []).map((r) => ({
        id: r.id,
        businessId: r.business_id,
        name: r.name,
        roleLabel: r.role_label,
        isActive: r.is_active,
      })),
    };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível carregar os profissionais.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function createProfessional(params: {
  businessId: string;
  name: string;
  roleLabel?: string;
}): Promise<ServiceResult<ProfessionalRecord>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;
  const cleanName = params.name.trim();
  if (cleanName.length < 2) {
    return { ok: false, code: 'validation_error', error: 'Informe o nome do profissional (mínimo 2 caracteres).', retryable: false };
  }

  try {
    const { data, error } = await client
      .from('professionals')
      .insert({
        business_id: params.businessId,
        name: cleanName,
        role_label: params.roleLabel?.trim() || null,
      })
      .select('id, business_id, name, role_label, is_active')
      .single();

    if (error) {
      const n = normalizeAppError(error, 'Não foi possível cadastrar o profissional.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }

    return {
      ok: true,
      data: {
        id: data.id,
        businessId: data.business_id,
        name: data.name,
        roleLabel: data.role_label,
        isActive: data.is_active,
      },
    };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível cadastrar o profissional.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function setProfessionalActiveStatus(params: {
  businessId: string;
  professionalId: string;
  isActive: boolean;
}): Promise<ServiceResult<void>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { error } = await client
      .from('professionals')
      .update({ is_active: params.isActive })
      .eq('id', params.professionalId)
      .eq('business_id', params.businessId);
    if (error) {
      const n = normalizeAppError(error, 'Não foi possível atualizar o status do profissional.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: undefined };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível atualizar o status do profissional.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function listBusinessHours(businessId: string): Promise<ServiceResult<BusinessHourRecord[]>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { data, error } = await client
      .from('business_hours')
      .select('id, business_id, day_of_week, is_open, open_time, close_time, break_start, break_end')
      .eq('business_id', businessId)
      .order('day_of_week', { ascending: true });

    if (error) {
      const n = normalizeAppError(error, 'Não foi possível carregar os horários de funcionamento.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }

    return {
      ok: true,
      data: (data ?? []).map((r) => ({
        id: r.id,
        businessId: r.business_id,
        dayOfWeek: r.day_of_week,
        isOpen: r.is_open,
        openTime: r.open_time.slice(0, 5),
        closeTime: r.close_time.slice(0, 5),
        breakStart: r.break_start ? r.break_start.slice(0, 5) : null,
        breakEnd: r.break_end ? r.break_end.slice(0, 5) : null,
      })),
    };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível carregar os horários de funcionamento.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function saveBusinessHour(record: BusinessHourRecord): Promise<ServiceResult<void>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { error } = await client
      .from('business_hours')
      .upsert(
        {
          business_id: record.businessId,
          day_of_week: record.dayOfWeek,
          is_open: record.isOpen,
          open_time: record.openTime,
          close_time: record.closeTime,
          break_start: record.breakStart || null,
          break_end: record.breakEnd || null,
        },
        { onConflict: 'business_id,day_of_week' }
      );
    if (error) {
      const n = normalizeAppError(error, 'Não foi possível salvar o horário.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: undefined };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível salvar o horário.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function listUnavailableDates(businessId: string): Promise<ServiceResult<UnavailableDateRecord[]>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { data, error } = await client
      .from('business_unavailable_dates')
      .select('id, business_id, unavailable_date, reason')
      .eq('business_id', businessId)
      .order('unavailable_date', { ascending: true });

    if (error) {
      const n = normalizeAppError(error, 'Não foi possível carregar datas indisponíveis.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return {
      ok: true,
      data: (data ?? []).map((r) => ({
        id: r.id,
        businessId: r.business_id,
        unavailableDate: r.unavailable_date,
        reason: r.reason,
      })),
    };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível carregar datas indisponíveis.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function addUnavailableDate(params: {
  businessId: string;
  unavailableDate: string;
  reason: string;
}): Promise<ServiceResult<void>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { error } = await client.from('business_unavailable_dates').insert({
      business_id: params.businessId,
      unavailable_date: params.unavailableDate,
      reason: params.reason.trim() || 'Feriado ou folga',
    });
    if (error) {
      const n = normalizeAppError(error, 'Não foi possível adicionar a data indisponível.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: undefined };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível adicionar a data indisponível.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function removeUnavailableDate(params: {
  businessId: string;
  id: string;
}): Promise<ServiceResult<void>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { error } = await client
      .from('business_unavailable_dates')
      .delete()
      .eq('id', params.id)
      .eq('business_id', params.businessId);
    if (error) {
      const n = normalizeAppError(error, 'Não foi possível remover a data indisponível.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: undefined };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível remover a data indisponível.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function listCustomerPets(businessId: string): Promise<ServiceResult<CustomerPetRecord[]>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { data, error } = await client
      .from('customer_pets')
      .select('id, business_id, customer_id, name, species, breed, size_label, notes, is_active')
      .eq('business_id', businessId)
      .eq('is_active', true)
      .order('name', { ascending: true });

    if (error) {
      const n = normalizeAppError(error, 'Não foi possível carregar os animais.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }

    return {
      ok: true,
      data: (data ?? []).map((r) => ({
        id: r.id,
        businessId: r.business_id,
        customerId: r.customer_id,
        name: r.name,
        species: r.species,
        breed: r.breed,
        sizeLabel: r.size_label,
        notes: r.notes,
        isActive: r.is_active,
      })),
    };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível carregar os animais.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function createCustomerPet(params: {
  businessId: string;
  customerId: string;
  name: string;
  species: string;
  breed?: string;
  sizeLabel?: string;
  notes?: string;
}): Promise<ServiceResult<CustomerPetRecord>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  if (!isValidUuid(params.customerId) || !params.name.trim()) {
    return { ok: false, code: 'validation_error', error: 'Selecione o tutor e informe o nome do pet.', retryable: false };
  }

  try {
    const { data, error } = await client
      .from('customer_pets')
      .insert({
        business_id: params.businessId,
        customer_id: params.customerId,
        name: params.name.trim(),
        species: params.species.trim() || 'Cão',
        breed: params.breed?.trim() || null,
        size_label: params.sizeLabel?.trim() || null,
        notes: params.notes?.trim() || null,
      })
      .select('id, business_id, customer_id, name, species, breed, size_label, notes, is_active')
      .single();

    if (error) {
      const n = normalizeAppError(error, 'Não foi possível cadastrar o animal.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }

    return {
      ok: true,
      data: {
        id: data.id,
        businessId: data.business_id,
        customerId: data.customer_id,
        name: data.name,
        species: data.species,
        breed: data.breed,
        sizeLabel: data.size_label,
        notes: data.notes,
        isActive: data.is_active,
      },
    };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível cadastrar o animal.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function listCustomerVehicles(businessId: string): Promise<ServiceResult<CustomerVehicleRecord[]>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { data, error } = await client
      .from('customer_vehicles')
      .select('id, business_id, customer_id, brand, model, year, plate, color, notes, is_active')
      .eq('business_id', businessId)
      .eq('is_active', true)
      .order('brand', { ascending: true });

    if (error) {
      const n = normalizeAppError(error, 'Não foi possível carregar os veículos.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }

    return {
      ok: true,
      data: (data ?? []).map((r) => ({
        id: r.id,
        businessId: r.business_id,
        customerId: r.customer_id,
        brand: r.brand,
        model: r.model,
        year: r.year,
        plate: r.plate,
        color: r.color,
        notes: r.notes,
        isActive: r.is_active,
      })),
    };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível carregar os veículos.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function createCustomerVehicle(params: {
  businessId: string;
  customerId: string;
  brand: string;
  model: string;
  year?: string;
  plate?: string;
  color?: string;
  notes?: string;
}): Promise<ServiceResult<CustomerVehicleRecord>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  if (!isValidUuid(params.customerId) || !params.brand.trim() || !params.model.trim()) {
    return { ok: false, code: 'validation_error', error: 'Informe cliente, marca e modelo do veículo.', retryable: false };
  }

  const parsedYear = params.year?.trim() ? Number(params.year.trim()) : null;
  if (parsedYear !== null && (!Number.isInteger(parsedYear) || parsedYear < 1950 || parsedYear > 2100)) {
    return { ok: false, code: 'validation_error', error: 'Informe um ano válido entre 1950 e 2100.', retryable: false };
  }

  try {
    const { data, error } = await client
      .from('customer_vehicles')
      .insert({
        business_id: params.businessId,
        customer_id: params.customerId,
        brand: params.brand.trim(),
        model: params.model.trim(),
        year: parsedYear,
        plate: params.plate?.trim().toUpperCase() || null,
        color: params.color?.trim() || null,
        notes: params.notes?.trim() || null,
      })
      .select('id, business_id, customer_id, brand, model, year, plate, color, notes, is_active')
      .single();

    if (error) {
      const n = normalizeAppError(error, 'Não foi possível cadastrar o veículo.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }

    return {
      ok: true,
      data: {
        id: data.id,
        businessId: data.business_id,
        customerId: data.customer_id,
        brand: data.brand,
        model: data.model,
        year: data.year,
        plate: data.plate,
        color: data.color,
        notes: data.notes,
        isActive: data.is_active,
      },
    };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível cadastrar o veículo.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function listAppointments(params: {
  businessId: string;
  startIso?: string;
  endIso?: string;
}): Promise<ServiceResult<AppointmentRecord[]>> {
  const { businessId, startIso, endIso } = params;
  if (!isValidUuid(businessId)) {
    return { ok: false, code: 'invalid_business', error: 'Estabelecimento inválido.', retryable: false };
  }
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    let query = client
      .from('appointments')
      .select(
        'id, business_id, customer_id, professional_id, pet_id, vehicle_id, status, starts_at, ends_at, duration_minutes, total_cents, queue_number, notes, payment_method, canceled_reason, created_at'
      )
      .eq('business_id', businessId)
      .order('starts_at', { ascending: true })
      .limit(100);

    if (startIso) query = query.gte('starts_at', startIso);
    if (endIso) query = query.lt('starts_at', endIso);

    const { data: rows, error } = await query;
    if (error) {
      const n = normalizeAppError(error, 'Não foi possível carregar a agenda.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }

    const appts = rows ?? [];
    if (appts.length === 0) return { ok: true, data: [] };

    const apptIds = appts.map((a) => a.id);
    const [itemsRes, customersRes, profsRes, petsRes, vehiclesRes] = await Promise.all([
      client
        .from('appointment_items')
        .select('id, appointment_id, service_id, service_name, duration_minutes, price_cents')
        .eq('business_id', businessId)
        .in('appointment_id', apptIds),
      client
        .from('customers')
        .select('id, full_name')
        .eq('business_id', businessId)
        .in('id', [...new Set(appts.map((a) => a.customer_id))]),
      client
        .from('professionals')
        .select('id, name')
        .eq('business_id', businessId)
        .in('id', [...new Set(appts.map((a) => a.professional_id))]),
      appts.some((a) => a.pet_id)
        ? client
            .from('customer_pets')
            .select('id, name')
            .eq('business_id', businessId)
            .in('id', [...new Set(appts.map((a) => a.pet_id).filter(Boolean) as string[])])
        : Promise.resolve({ data: [] as Array<{ id: string; name: string }>, error: null }),
      appts.some((a) => a.vehicle_id)
        ? client
            .from('customer_vehicles')
            .select('id, brand, model, plate')
            .eq('business_id', businessId)
            .in('id', [...new Set(appts.map((a) => a.vehicle_id).filter(Boolean) as string[])])
        : Promise.resolve({ data: [] as Array<{ id: string; brand: string; model: string; plate: string | null }>, error: null }),
    ]);

    if (itemsRes.error) {
      const n = normalizeAppError(itemsRes.error, 'Não foi possível carregar os serviços dos agendamentos.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    if (customersRes.error) {
      const n = normalizeAppError(customersRes.error, 'Não foi possível carregar os clientes dos agendamentos.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    if (profsRes.error) {
      const n = normalizeAppError(profsRes.error, 'Não foi possível carregar os profissionais dos agendamentos.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    if (petsRes.error) {
      const n = normalizeAppError(petsRes.error, 'Não foi possível carregar os pets dos agendamentos.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    if (vehiclesRes.error) {
      const n = normalizeAppError(vehiclesRes.error, 'Não foi possível carregar os veículos dos agendamentos.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }

    const itemsByAppt = new Map<string, AppointmentItemRecord[]>();
    for (const it of itemsRes.data ?? []) {
      const list = itemsByAppt.get(it.appointment_id) ?? [];
      list.push({
        id: it.id,
        serviceId: it.service_id,
        serviceName: it.service_name,
        durationMinutes: it.duration_minutes,
        priceCents: it.price_cents,
      });
      itemsByAppt.set(it.appointment_id, list);
    }

    const custMap = new Map((customersRes.data ?? []).map((c) => [c.id, c.full_name]));
    const profMap = new Map((profsRes.data ?? []).map((p) => [p.id, p.name]));
    const petMap = new Map((petsRes.data ?? []).map((p) => [p.id, p.name]));
    const vehMap = new Map(
      (vehiclesRes.data ?? []).map((v) => [
        v.id,
        `${v.brand} ${v.model}${v.plate ? ` (${v.plate})` : ''}`,
      ])
    );

    return {
      ok: true,
      data: appts.map((a) => ({
        id: a.id,
        businessId: a.business_id,
        customerId: a.customer_id,
        customerName: custMap.get(a.customer_id) ?? 'Cliente',
        professionalId: a.professional_id,
        professionalName: profMap.get(a.professional_id) ?? 'Profissional',
        petId: a.pet_id,
        petName: a.pet_id ? petMap.get(a.pet_id) ?? null : null,
        vehicleId: a.vehicle_id,
        vehicleLabel: a.vehicle_id ? vehMap.get(a.vehicle_id) ?? null : null,
        status: a.status,
        startsAt: a.starts_at,
        endsAt: a.ends_at,
        durationMinutes: a.duration_minutes,
        totalCents: a.total_cents,
        queueNumber: a.queue_number,
        notes: a.notes,
        paymentMethod: a.payment_method,
        canceledReason: a.canceled_reason,
        items: itemsByAppt.get(a.id) ?? [],
        createdAt: a.created_at,
      })),
    };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível carregar os agendamentos.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

function isAppointmentIdempotencyConflict(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const record = error as { code?: unknown; message?: unknown; details?: unknown; constraint?: unknown };
  if (record.code !== '23505') return false;
  const haystack = [record.message, record.details, record.constraint]
    .filter((v): v is string => typeof v === 'string')
    .join(' ')
    .toLowerCase();
  return haystack.includes('uq_appointments_business_idempotency');
}

export async function createAppointment(params: {
  businessId: string;
  customerId: string;
  professionalId: string;
  serviceIds: string[];
  startsAtIso: string;
  petId?: string | null;
  vehicleId?: string | null;
  notes?: string;
}): Promise<ServiceResult<string>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  if (!isValidUuid(params.customerId) || !isValidUuid(params.professionalId) || params.serviceIds.length === 0) {
    return { ok: false, code: 'validation_error', error: 'Selecione cliente, profissional e pelo menos um serviço.', retryable: false };
  }

  const rpcArgs = {
    p_business_id: params.businessId,
    p_customer_id: params.customerId,
    p_professional_id: params.professionalId,
    p_service_ids: params.serviceIds,
    p_starts_at: params.startsAtIso,
    p_duration_override: null,
    p_pet_id: params.petId || null,
    p_vehicle_id: params.vehicleId || null,
    p_notes: params.notes?.trim() || null,
    p_idempotency_key: generateIdempotencyKey('appt'),
  };

  try {
    let result = await client.rpc('create_appointment_atomic', rpcArgs);
    if (result.error && isAppointmentIdempotencyConflict(result.error)) {
      result = await client.rpc('create_appointment_atomic', rpcArgs);
    }

    if (result.error) {
      const n = normalizeAppError(result.error, 'Não foi possível criar o agendamento.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: String(result.data) };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível criar o agendamento.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function rescheduleAppointment(params: {
  businessId: string;
  appointmentId: string;
  professionalId: string;
  startsAtIso: string;
  durationMinutes?: number;
  notes?: string;
}): Promise<ServiceResult<void>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { error } = await client.rpc('reschedule_appointment_atomic', {
      p_business_id: params.businessId,
      p_appointment_id: params.appointmentId,
      p_professional_id: params.professionalId,
      p_starts_at: params.startsAtIso,
      p_duration_minutes: params.durationMinutes ?? null,
      p_notes: params.notes?.trim() || null,
    });
    if (error) {
      const n = normalizeAppError(error, 'Não foi possível reagendar o atendimento.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: undefined };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível reagendar o atendimento.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}

export async function changeAppointmentStatus(params: {
  businessId: string;
  appointmentId: string;
  newStatus: AppointmentStatus;
  reason?: string;
  paymentMethod?: PaymentMethod;
}): Promise<ServiceResult<void>> {
  const client = getSupabaseClient();
  if (!client) return SUPABASE_UNCONFIGURED;

  try {
    const { error } = await client.rpc('change_appointment_status', {
      p_business_id: params.businessId,
      p_appointment_id: params.appointmentId,
      p_new_status: params.newStatus,
      p_reason: params.reason?.trim() || null,
      p_payment_method: params.paymentMethod ?? null,
    });
    if (error) {
      const n = normalizeAppError(error, 'Não foi possível atualizar o status do agendamento.');
      return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
    }
    return { ok: true, data: undefined };
  } catch (error) {
    const n = normalizeAppError(error, 'Não foi possível atualizar o status do agendamento.');
    return { ok: false, code: n.code, error: n.message, retryable: n.retryable };
  }
}
