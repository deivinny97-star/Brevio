import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/src/hooks/useAuth';
import { sanitizeRedirectPath } from '@/src/lib/navigation';
import { Spinner } from '@/src/components/ui';
import { APP_ROUTES } from '@/src/types/routes';

interface ProtectedRouteProps {
  children: ReactNode;
}

/**
 * Camada de proteção de rotas privadas no frontend.
 * Sempre falha fechada (fail closed) enquanto a sessão não é confirmada pelo Supabase Auth.
 * Não substitui Row Level Security (RLS) no banco de dados.
 */
export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, session, loading, mfaRequired } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center bg-[#101114] px-6 text-[#F4F4F5]"
        aria-live="polite"
      >
        <Spinner label="Verificando sessão segura..." />
      </div>
    );
  }

  if (!user || !session || mfaRequired) {
    const requestedPath = sanitizeRedirectPath(
      `${location.pathname}${location.search}`,
      APP_ROUTES.dashboard
    );
    return <Navigate to={APP_ROUTES.login} state={{ from: requestedPath }} replace />;
  }

  return <>{children}</>;
}
