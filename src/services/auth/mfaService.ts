import { getSupabaseClient } from '@/src/services/supabase/client';
import { normalizeAppError } from '@/src/lib/errors';

export type AssuranceLevel = 'aal1' | 'aal2' | null;

export interface MfaFactorSummary {
  id: string;
  friendlyName: string;
  factorType: string;
  status: 'verified' | 'unverified';
  createdAt: string;
}

export interface MfaStatus {
  currentLevel: AssuranceLevel;
  nextLevel: AssuranceLevel;
  requiresChallenge: boolean;
  verifiedFactors: MfaFactorSummary[];
  unverifiedFactors: MfaFactorSummary[];
}

export interface MfaEnrollmentResult {
  factorId: string;
  qrCode: string | null;
  secret: string;
  uri: string;
}

export interface MfaServiceResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

/**
 * Permite somente data URI SVG explícito gerado pelo Supabase Auth para o QR code TOTP.
 * Bloqueia qualquer esquema perigoso (javascript:, http:, html, etc.).
 */
export function sanitizeTotpQrCodeSrc(rawQrCode: string | null | undefined): string | null {
  if (!rawQrCode || typeof rawQrCode !== 'string') return null;
  const trimmed = rawQrCode.trim();
  if (!trimmed.startsWith('data:image/svg+xml')) {
    return null;
  }
  return trimmed;
}

export function isValidTotpCode(rawCode: string): boolean {
  return /^\d{6}$/.test(rawCode.trim());
}

/**
 * Consulta o nível de garantia de autenticação (aal1/aal2) e fatores reais
 * registrados no Supabase Auth. Não simula nem armazena códigos no cliente.
 */
export async function getMfaStatus(): Promise<MfaServiceResult<MfaStatus>> {
  const client = getSupabaseClient();
  if (!client || !client.auth.mfa) {
    return {
      ok: false,
      error: 'Autenticação em duas etapas indisponível sem conexão ativa com o Supabase Auth.',
    };
  }

  try {
    const [aalRes, factorsRes] = await Promise.all([
      client.auth.mfa.getAuthenticatorAssuranceLevel(),
      client.auth.mfa.listFactors(),
    ]);

    if (aalRes.error) {
      return {
        ok: false,
        error: normalizeAppError(
          aalRes.error,
          'Não foi possível verificar o nível de autenticação da sessão.'
        ).message,
      };
    }

    if (factorsRes.error) {
      return {
        ok: false,
        error: normalizeAppError(
          factorsRes.error,
          'Não foi possível listar os fatores de verificação em duas etapas.'
        ).message,
      };
    }

    const currentLevel = (aalRes.data?.currentLevel ?? null) as AssuranceLevel;
    const nextLevel = (aalRes.data?.nextLevel ?? null) as AssuranceLevel;
    const allFactors = factorsRes.data?.all ?? [];

    const mapped: MfaFactorSummary[] = allFactors.map((factor) => ({
      id: factor.id,
      friendlyName: factor.friendly_name?.trim() || 'Aplicativo autenticador',
      factorType: factor.factor_type,
      status: factor.status === 'verified' ? 'verified' : 'unverified',
      createdAt: factor.created_at,
    }));

    const verifiedFactors = mapped.filter((f) => f.status === 'verified');
    const unverifiedFactors = mapped.filter((f) => f.status === 'unverified');

    return {
      ok: true,
      data: {
        currentLevel,
        nextLevel,
        requiresChallenge: nextLevel === 'aal2' && currentLevel !== 'aal2' && verifiedFactors.length > 0,
        verifiedFactors,
        unverifiedFactors,
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: normalizeAppError(error, 'Falha ao consultar configuração de MFA.').message,
    };
  }
}

export async function enrollTotpFactor(
  friendlyName = 'BREVIO Autenticador'
): Promise<MfaServiceResult<MfaEnrollmentResult>> {
  const client = getSupabaseClient();
  if (!client || !client.auth.mfa) {
    return {
      ok: false,
      error: 'Configuração de MFA indisponível sem conexão ativa com o Supabase Auth.',
    };
  }

  const safeName = friendlyName.trim().slice(0, 60) || 'BREVIO Autenticador';

  try {
    const { data, error } = await client.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: safeName,
    });

    if (error || !data) {
      return {
        ok: false,
        error: normalizeAppError(error, 'Não foi possível iniciar o cadastro do autenticador.').message,
      };
    }

    return {
      ok: true,
      data: {
        factorId: data.id,
        qrCode: sanitizeTotpQrCodeSrc(data.totp?.qr_code),
        secret: data.totp?.secret ?? '',
        uri: data.totp?.uri ?? '',
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: normalizeAppError(error, 'Erro ao iniciar cadastro do autenticador.').message,
    };
  }
}

export async function verifyTotpFactor(
  factorId: string,
  rawCode: string
): Promise<MfaServiceResult<{ verified: true }>> {
  const client = getSupabaseClient();
  if (!client || !client.auth.mfa) {
    return {
      ok: false,
      error: 'Verificação de MFA indisponível sem conexão ativa com o Supabase Auth.',
    };
  }

  if (!factorId.trim()) {
    return { ok: false, error: 'Identificador do fator de verificação inválido.' };
  }

  const code = rawCode.trim();
  if (!isValidTotpCode(code)) {
    return { ok: false, error: 'Informe o código numérico de 6 dígitos do aplicativo autenticador.' };
  }

  try {
    const challengeRes = await client.auth.mfa.challenge({ factorId });
    if (challengeRes.error || !challengeRes.data) {
      return {
        ok: false,
        error: normalizeAppError(challengeRes.error, 'Não foi possível iniciar o desafio MFA.').message,
      };
    }

    const verifyRes = await client.auth.mfa.verify({
      factorId,
      challengeId: challengeRes.data.id,
      code,
    });

    if (verifyRes.error) {
      return {
        ok: false,
        error: normalizeAppError(
          verifyRes.error,
          'Código inválido ou expirado. Confira o aplicativo autenticador e tente novamente.'
        ).message,
      };
    }

    return { ok: true, data: { verified: true } };
  } catch (error) {
    return {
      ok: false,
      error: normalizeAppError(error, 'Não foi possível validar o código de verificação.').message,
    };
  }
}

export async function unenrollMfaFactor(factorId: string): Promise<MfaServiceResult<{ removed: true }>> {
  const client = getSupabaseClient();
  if (!client || !client.auth.mfa) {
    return {
      ok: false,
      error: 'Remoção de MFA indisponível sem conexão ativa com o Supabase Auth.',
    };
  }

  if (!factorId.trim()) {
    return { ok: false, error: 'Identificador do fator de verificação inválido.' };
  }

  try {
    const { error } = await client.auth.mfa.unenroll({ factorId });
    if (error) {
      return {
        ok: false,
        error: normalizeAppError(error, 'Não foi possível remover o fator de autenticação.').message,
      };
    }
    return { ok: true, data: { removed: true } };
  } catch (error) {
    return {
      ok: false,
      error: normalizeAppError(error, 'Erro ao remover o fator de autenticação.').message,
    };
  }
}
