import { useEffect } from 'react';
import { ErrorBoundary } from '@/src/app/ErrorBoundary';
import { ConsentProvider } from '@/src/app/providers/ConsentProvider';
import { AuthProvider } from '@/src/app/providers/AuthProvider';
import { ActiveBusinessProvider } from '@/src/app/providers/ActiveBusinessProvider';
import { AppRouter } from '@/src/app/routes/AppRouter';
import { installGlobalErrorHandlers } from '@/src/services/monitoring/errorMonitor';

export default function App() {
  useEffect(() => {
    return installGlobalErrorHandlers();
  }, []);

  return (
    <ErrorBoundary scope="global">
      <ConsentProvider>
        <AuthProvider>
          <ActiveBusinessProvider>
            <AppRouter />
          </ActiveBusinessProvider>
        </AuthProvider>
      </ConsentProvider>
    </ErrorBoundary>
  );
}
