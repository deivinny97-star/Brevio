import { normalizePathname } from '@/src/types/routes';

export type ErrorSource =
  | 'error_boundary'
  | 'unhandled_rejection'
  | 'window_error'
  | 'analytics_script'
  | 'service';

export interface ErrorReport {
  source: ErrorSource;
  scope?: 'global' | 'route';
  errorName: string;
  message: string;
  routePath: string;
  timestamp: string;
}

export type ErrorMonitorTransport = (report: ErrorReport) => void;

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const UUID_PATTERN = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const BEARER_OR_JWT_PATTERN = /Bearer\s+[A-Za-z0-9\-._~+/]+=*|eyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]*/gi;
const URL_WITH_PARAMS_PATTERN = /(https?:\/\/[^\s?#]+)[?#][^\s]*/gi;

let externalTransport: ErrorMonitorTransport | null = null;
let globalHandlersInstalled = false;

/**
 * Remove e-mails, UUIDs, tokens JWT/Bearer e parâmetros de URL antes de registrar qualquer erro.
 */
export function sanitizeErrorMessage(raw: unknown): string {
  const text =
    raw instanceof Error
      ? raw.message
      : typeof raw === 'string'
        ? raw
        : 'Erro inesperado sem mensagem detalhada.';

  return text
    .replace(URL_WITH_PARAMS_PATTERN, '$1')
    .replace(BEARER_OR_JWT_PATTERN, '[REDACTED_TOKEN]')
    .replace(EMAIL_PATTERN, '[REDACTED_EMAIL]')
    .replace(UUID_PATTERN, '[REDACTED_ID]')
    .slice(0, 180);
}

/**
 * Permite conectar futuramente uma ferramenta externa (ex.: Sentry) sem reescrever a aplicação.
 * Nenhuma integração externa está ativa nesta etapa.
 */
export function registerErrorMonitorTransport(transport: ErrorMonitorTransport | null): void {
  externalTransport = transport;
}

export function captureAppError(
  error: unknown,
  context: { source: ErrorSource; scope?: 'global' | 'route' }
): ErrorReport {
  const errorName = error instanceof Error && error.name ? error.name : 'Error';
  const safeMessage = import.meta.env.DEV
    ? sanitizeErrorMessage(error)
    : 'Detalhes internos suprimidos em produção.';

  const routePath =
    typeof window !== 'undefined' ? normalizePathname(window.location.pathname) : '/';

  const report: ErrorReport = {
    source: context.source,
    scope: context.scope,
    errorName,
    message: safeMessage,
    routePath,
    timestamp: new Date().toISOString(),
  };

  console.error(
    `[BREVIO Monitor:${report.source}${report.scope ? `:${report.scope}` : ''}] ${report.errorName}: ${report.message}`
  );

  if (externalTransport) {
    try {
      externalTransport({
        ...report,
        message: sanitizeErrorMessage(error),
      });
    } catch {
      // Falhas no transporte externo nunca devem quebrar a interface do usuário
    }
  }

  return report;
}

/**
 * Registra listeners globais para falhas assíncronas não capturadas pelo ErrorBoundary.
 * Idempotente e seguro para ambientes sem window (SSR/testes).
 */
export function installGlobalErrorHandlers(): () => void {
  if (typeof window === 'undefined' || globalHandlersInstalled) {
    return () => {};
  }

  const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
    captureAppError(event.reason, { source: 'unhandled_rejection' });
  };

  const handleWindowError = (event: ErrorEvent) => {
    // Ignora ruído benigno de ResizeObserver comum em navegadores modernos
    if (typeof event.message === 'string' && event.message.includes('ResizeObserver loop')) {
      return;
    }
    captureAppError(event.error ?? event.message, { source: 'window_error' });
  };

  window.addEventListener('unhandledrejection', handleUnhandledRejection);
  window.addEventListener('error', handleWindowError);
  globalHandlersInstalled = true;

  return () => {
    window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    window.removeEventListener('error', handleWindowError);
    globalHandlersInstalled = false;
  };
}
