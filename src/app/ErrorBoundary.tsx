import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { APP_ROUTES } from '@/src/types/routes';
import { captureAppError } from '@/src/services/monitoring/errorMonitor';

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Quando alterado (ex.: mudança de rota), limpa o estado de erro automaticamente. */
  resetKey?: string | number;
  scope?: 'global' | 'route';
}

interface ErrorBoundaryState {
  hasError: boolean;
}


/**
 * Captura erros de renderização e carregamento de módulos React.
 * Não substitui o tratamento de erros assíncronos em APIs e serviços (AuthProvider, Supabase, etc.).
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, _errorInfo: ErrorInfo) {
    captureAppError(error, {
      source: 'error_boundary',
      scope: this.props.scope ?? 'global',
    });
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false });
  };

  private handleGoHome = () => {
    this.setState({ hasError: false });
    window.location.assign(APP_ROUTES.home);
  };

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isRouteScope = this.props.scope === 'route';

    return (
      <div
        role="alert"
        className="flex min-h-screen flex-col items-center justify-center bg-[#101114] px-6 py-16 text-[#F4F4F5]"
      >
        <div className="w-full max-w-md rounded-lg border border-[#292E38] bg-[#191C22] p-8 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[#292E38] bg-[#101114]">
            <AlertTriangle className="h-5 w-5 text-[#B5BAC4]" aria-hidden="true" />
          </div>

          <h1 className="mt-5 font-display text-xl font-semibold tracking-[-0.02em] text-[#F4F4F5]">
            Não foi possível carregar esta tela
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#B5BAC4]">
            Ocorreu uma falha inesperada na interface. Nenhum dado foi perdido — tente novamente ou
            recarregue a página.
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-5 text-sm font-medium text-[#101114] transition-colors hover:bg-[#E4E4E7] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Tentar novamente</span>
            </button>

            {isRouteScope ? (
              <button
                type="button"
                onClick={this.handleGoHome}
                className="inline-flex h-11 items-center justify-center rounded-md border border-[#292E38] bg-[#101114] px-5 text-sm font-medium text-[#F4F4F5] transition-colors hover:bg-[#20242C] cursor-pointer"
              >
                Voltar ao início
              </button>
            ) : (
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex h-11 items-center justify-center rounded-md border border-[#292E38] bg-[#101114] px-5 text-sm font-medium text-[#F4F4F5] transition-colors hover:bg-[#20242C] cursor-pointer"
              >
                Recarregar página
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
