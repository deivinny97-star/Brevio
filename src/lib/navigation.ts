import { APP_ROUTES } from '@/src/types/routes';

const AUTH_LOOP_PATHS = new Set<string>([
  APP_ROUTES.login,
  APP_ROUTES.register,
  APP_ROUTES.forgotPassword,
  APP_ROUTES.resetPassword,
  APP_ROUTES.confirmation,
]);

const CONTROL_CHAR_REGEX = /[\u0000-\u001f\u007f]/;
const DUMMY_ORIGIN = 'https://brevio.invalid';

/**
 * Valida e normaliza caminhos internos para redirecionamento pós-login.
 * Bloqueia open redirects externos, URLs relativas a protocolo (//),
 * barras invertidas, caracteres de controle e loops para rotas de autenticação.
 */
export function sanitizeRedirectPath(
  value: unknown,
  fallback: string = APP_ROUTES.dashboard
): string {
  if (typeof value !== 'string') {
    return fallback;
  }

  const trimmed = value.trim();
  if (!trimmed || CONTROL_CHAR_REGEX.test(trimmed)) {
    return fallback;
  }

  // Deve começar com exatamente uma barra "/" e nunca conter barra invertida
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, DUMMY_ORIGIN);
  } catch {
    return fallback;
  }

  if (parsed.origin !== DUMMY_ORIGIN) {
    return fallback;
  }

  // Rejeita caminhos que normalizem para barras duplas ou contenham esquemas codificados
  const normalizedPath = parsed.pathname.replace(/\/+$/, '') || '/';
  if (normalizedPath.startsWith('//')) {
    return fallback;
  }

  if (AUTH_LOOP_PATHS.has(normalizedPath)) {
    return fallback;
  }

  return `${parsed.pathname}${parsed.search}`;
}
