import type { CreateBusinessInput, SegmentSlug, UpdateBusinessInput } from '@/src/types/domain';
import { isValidSegmentSlug } from '@/src/segments/registry';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const BRAZILIAN_STATES = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

const BRAZILIAN_STATE_SET = new Set<string>(BRAZILIAN_STATES);

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

export function validatePassword(password: string): string | null {
  if (password.length < 8) {
    return 'A senha deve ter pelo menos 8 caracteres.';
  }
  return null;
}

export function validateRequiredText(value: string, fieldLabel: string, minLength = 2): string | null {
  if (value.trim().length < minLength) {
    return `Informe ${fieldLabel} com pelo menos ${minLength} caracteres.`;
  }
  return null;
}

export function isValidPhone(phone: string): boolean {
  if (!phone.trim()) return true;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 13;
}

export function normalizeCep(cep: string): string {
  return cep.replace(/\D/g, '').slice(0, 8);
}

export function isValidCep(cep: string): boolean {
  if (!cep.trim()) return true;
  return cep.replace(/\D/g, '').length === 8;
}

export function formatCep(cep: string | null | undefined): string {
  if (!cep) return '';
  const digits = normalizeCep(cep);
  if (digits.length !== 8) return cep;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

export function isValidBrazilianState(state: string): boolean {
  if (!state.trim()) return true;
  return BRAZILIAN_STATE_SET.has(state.trim().toUpperCase());
}

export interface BusinessValidationResult {
  valid: boolean;
  error?: string;
  fieldErrors: Partial<Record<
    'name' | 'segmentSlug' | 'description' | 'phone' | 'email' | 'address' | 'city' | 'state' | 'postalCode',
    string
  >>;
  normalized: {
    name: string;
    segmentSlug?: SegmentSlug;
    description: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    postalCode: string | null;
    timezone: string;
  };
}

export function validateBusinessForm(
  input: CreateBusinessInput | UpdateBusinessInput,
  options: { requireSegment: boolean }
): BusinessValidationResult {
  const fieldErrors: BusinessValidationResult['fieldErrors'] = {};

  const name = input.name.trim();
  const description = input.description?.trim() ?? '';
  const phone = input.phone?.trim() ?? '';
  const email = input.email?.trim().toLowerCase() ?? '';
  const address = input.address?.trim() ?? '';
  const city = input.city?.trim() ?? '';
  const state = input.state?.trim().toUpperCase() ?? '';
  const rawCep = input.postalCode?.trim() ?? '';
  const postalCode = rawCep ? normalizeCep(rawCep) : '';
  const timezone = input.timezone?.trim() || 'America/Sao_Paulo';
  const rawSegment = 'segmentSlug' in input ? (input.segmentSlug ?? '') : '';

  const nameError = validateRequiredText(name, 'o nome do estabelecimento', 2);
  if (nameError) {
    fieldErrors.name = nameError;
  } else if (name.length > 120) {
    fieldErrors.name = 'O nome do estabelecimento deve ter no máximo 120 caracteres.';
  }

  let validatedSegment: SegmentSlug | undefined;
  if (options.requireSegment) {
    if (!rawSegment || !isValidSegmentSlug(rawSegment)) {
      fieldErrors.segmentSlug = 'Selecione um segmento válido para o estabelecimento.';
    } else {
      validatedSegment = rawSegment;
    }
  } else if (rawSegment) {
    if (!isValidSegmentSlug(rawSegment)) {
      fieldErrors.segmentSlug = 'Selecione um segmento válido para o estabelecimento.';
    } else {
      validatedSegment = rawSegment;
    }
  }

  if (description.length > 500) {
    fieldErrors.description = 'A descrição deve ter no máximo 500 caracteres.';
  }

  if (phone && !isValidPhone(phone)) {
    fieldErrors.phone = 'Informe um telefone com DDD válido.';
  }

  if (email && !isValidEmail(email)) {
    fieldErrors.email = 'Informe um e-mail comercial válido.';
  }

  if (address.length > 200) {
    fieldErrors.address = 'O endereço deve ter no máximo 200 caracteres.';
  }

  if (city.length > 100) {
    fieldErrors.city = 'A cidade deve ter no máximo 100 caracteres.';
  }

  if (state && !isValidBrazilianState(state)) {
    fieldErrors.state = 'Selecione uma sigla de estado (UF) válida.';
  }

  if (rawCep && !isValidCep(rawCep)) {
    fieldErrors.postalCode = 'Informe um CEP válido com 8 dígitos.';
  }

  const firstError = Object.values(fieldErrors)[0];

  return {
    valid: !firstError,
    error: firstError,
    fieldErrors,
    normalized: {
      name,
      segmentSlug: validatedSegment,
      description: description || null,
      phone: phone || null,
      email: email || null,
      address: address || null,
      city: city || null,
      state: state || null,
      postalCode: postalCode || null,
      timezone,
    },
  };
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string | null | undefined): boolean {
  if (!value) return false;
  return UUID_REGEX.test(value.trim());
}

/**
 * Normaliza telefone mantendo suporte a formatos brasileiros (10/11 dígitos)
 * e números internacionais válidos (8 a 15 dígitos com ou sem prefixo +).
 */
export function normalizeCustomerPhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;

  if (!hasPlus && digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  if (!hasPlus && digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (hasPlus) {
    return `+${digits}`;
  }
  return trimmed.replace(/\s+/g, ' ');
}

export function isValidFlexiblePhone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (!/^[+\d()\-\s.]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
}

export interface CustomerValidationResult {
  valid: boolean;
  error?: string;
  fieldErrors: Partial<Record<'fullName' | 'phone' | 'email' | 'notes', string>>;
  normalized: {
    fullName: string;
    phone: string | null;
    email: string | null;
    notes: string | null;
  };
}

export function validateCustomerForm(input: {
  fullName: string;
  phone?: string;
  email?: string;
  notes?: string;
}): CustomerValidationResult {
  const fieldErrors: CustomerValidationResult['fieldErrors'] = {};

  const fullName = input.fullName.trim();
  const rawPhone = input.phone?.trim() ?? '';
  const rawEmail = input.email?.trim().toLowerCase() ?? '';
  const notes = input.notes?.trim() ?? '';

  const nameError = validateRequiredText(fullName, 'o nome do cliente', 2);
  if (nameError) {
    fieldErrors.fullName = nameError;
  } else if (fullName.length > 120) {
    fieldErrors.fullName = 'O nome do cliente deve ter no máximo 120 caracteres.';
  }

  if (rawPhone && !isValidFlexiblePhone(rawPhone)) {
    fieldErrors.phone = 'Informe um telefone válido (8 a 15 dígitos).';
  }

  if (rawEmail) {
    if (rawEmail.length > 160 || !isValidEmail(rawEmail)) {
      fieldErrors.email = 'Informe um e-mail válido.';
    }
  }

  if (notes.length > 1000) {
    fieldErrors.notes = 'As observações devem ter no máximo 1000 caracteres.';
  }

  const firstError = Object.values(fieldErrors)[0];

  return {
    valid: !firstError,
    error: firstError,
    fieldErrors,
    normalized: {
      fullName,
      phone: rawPhone ? normalizeCustomerPhone(rawPhone) : null,
      email: rawEmail || null,
      notes: notes || null,
    },
  };
}
