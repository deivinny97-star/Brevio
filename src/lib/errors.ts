export interface AppError {
  code: string;
  message: string;
  retryable: boolean;
}

const KNOWN_AUTH_MESSAGES: Record<string, string> = {
  'Invalid login credentials': 'E-mail ou senha incorretos. Confira seus dados e tente novamente.',
  'Email not confirmed': 'Confirme seu e-mail antes de acessar a plataforma.',
  'User already registered':
    'Se este e-mail puder ser cadastrado, enviaremos um link de confirmação. Caso já possua conta, tente entrar ou recuperar sua senha.',
  'Password should be at least 6 characters': 'A senha precisa ter pelo menos 6 caracteres.',
  'New password should be different from the old password.':
    'A nova senha deve ser diferente da senha atual.',
  'Auth session missing!':
    'Sua sessão de recuperação expirou ou é inválida. Solicite um novo link.',
  'Token has expired or is invalid':
    'O link de recuperação expirou ou é inválido. Solicite um novo link.',
  'Email link is invalid or has expired':
    'O link de recuperação expirou ou é inválido. Solicite um novo link.',
  'For security purposes, you can only request this after':
    'Aguarde alguns instantes antes de solicitar um novo link.',
};

function extractErrorCode(error: unknown): string | null {
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  return null;
}

/**
 * As funções do banco lançam mensagens em português escritas para o usuário.
 * Erros técnicos do Postgres (em inglês, citando tabelas/constraints) não são exibidos.
 */
function databaseBusinessMessage(raw: string): string | null {
  if (!raw || /violates|relation|constraint|column|function|syntax|invalid input/i.test(raw)) return null;
  return raw.replace(/\b(\d{2}:\d{2}):00\b/g, '$1');
}

export function normalizeAppError(
  error: unknown,
  fallbackMessage = 'Não foi possível concluir a solicitação agora.'
): AppError {
  const pgCode = extractErrorCode(error);
  const rawMessage =
    error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
      ? error.message
      : '';

  if (pgCode === '42501') {
    const lowerMsg = rawMessage.toLowerCase();
    if (lowerMsg.includes('owner_id') || lowerMsg.includes('segment_id') || lowerMsg.includes('is_active')) {
      return {
        code: 'permission_denied',
        message: 'Apenas o proprietário pode alterar proprietário, segmento ou status do estabelecimento.',
        retryable: false,
      };
    }
    return {
      code: 'permission_denied',
      message: 'Você não tem permissão para executar esta operação neste estabelecimento.',
      retryable: false,
    };
  }

  if (pgCode === '23514') {
    if (rawMessage.toLowerCase().includes('proprietário ativo') || rawMessage.toLowerCase().includes('owner')) {
      return {
        code: 'last_owner_protected',
        message: 'O estabelecimento precisa manter pelo menos um proprietário ativo.',
        retryable: false,
      };
    }
    return {
      code: 'validation_error',
      message: databaseBusinessMessage(rawMessage) ?? 'Os dados enviados não atendem às regras do estabelecimento.',
      retryable: false,
    };
  }

  if (pgCode === '22023' || pgCode === 'P0001') {
    const business = databaseBusinessMessage(rawMessage);
    if (business) return { code: 'invalid_input', message: business, retryable: false };
  }

  if (pgCode === '22023') {
    return {
      code: 'invalid_input',
      message: 'Verifique os campos informados (nome, segmento, UF, CEP ou e-mail) e tente novamente.',
      retryable: false,
    };
  }

  if (pgCode === '23P01') {
    return {
      code: 'schedule_conflict',
      message: 'Já existe um agendamento conflitante para este profissional nesse horário.',
      retryable: false,
    };
  }

  if (pgCode === '23505') {
    return {
      code: 'conflict',
      message: 'Já existe um registro equivalente para esta operação.',
      retryable: false,
    };
  }

  if (pgCode === 'PGRST202' || pgCode === '42883' || pgCode === '42703' || pgCode === '42P01') {
    return {
      code: 'schema_outdated',
      message:
        'A estrutura do banco Supabase conectado ainda precisa receber as migrations mais recentes da BREVIO.',
      retryable: false,
    };
  }

  if (pgCode === 'PGRST116') {
    return {
      code: 'not_found',
      message: 'Registro não encontrado ou sem permissão de acesso.',
      retryable: false,
    };
  }

  if (rawMessage) {
    const mapped = KNOWN_AUTH_MESSAGES[rawMessage];
    if (mapped) {
      return { code: 'auth_error', message: mapped, retryable: false };
    }

    const lower = rawMessage.toLowerCase();
    if (lower.includes('expired') || lower.includes('invalid token') || lower.includes('otp_expired')) {
      return {
        code: 'auth_expired',
        message: 'O link ou a sessão expirou. Solicite um novo acesso.',
        retryable: false,
      };
    }
    if (lower.includes('rate limit') || lower.includes('too many requests') || lower.includes('only request this after')) {
      return {
        code: 'rate_limit',
        message: 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.',
        retryable: true,
      };
    }
    if (lower.includes('invalid format') || lower.includes('invalid email') || pgCode === 'email_address_invalid') {
      return {
        code: 'invalid_email',
        message: 'Informe um endereço de e-mail válido.',
        retryable: false,
      };
    }
    if (lower.includes('network') || lower.includes('fetch') || lower.includes('failed to fetch')) {
      return {
        code: 'network_error',
        message: 'Falha de conexão com o servidor. Verifique sua internet e tente novamente.',
        retryable: true,
      };
    }
    return { code: 'unknown_error', message: fallbackMessage, retryable: false };
  }

  return { code: 'unknown_error', message: fallbackMessage, retryable: false };
}
