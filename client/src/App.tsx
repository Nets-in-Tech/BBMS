import { useEffect, useMemo } from 'react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { RouterProvider, type RouterHistory } from '@tanstack/react-router';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { queryClient as defaultQueryClient } from './lib/queryClient';
import { createAppRouter } from './routes/router';

function AuthenticatedRouter({ history }: { history?: RouterHistory }) {
  const auth = useAuth();
  const router = useMemo(() => createAppRouter(history), [history]);

  useEffect(() => {
    if (!auth.isLoading) {
      void router.invalidate();
    }
  }, [auth.isLoading, auth.user, router]);

  if (auth.isLoading) {
    return (
      <div
        role="status"
        className="flex min-h-screen items-center justify-center bg-stone-50 text-sm font-medium text-slate-600 dark:bg-slate-950 dark:text-slate-300"
      >
        Verifying session...
      </div>
    );
  }

  return <RouterProvider router={router} context={{ auth }} />;
}

/**
 * Root Blood Bank Management System application shell.
 */
export function App({
  history,
  queryClient = defaultQueryClient,
}: {
  history?: RouterHistory;
  queryClient?: QueryClient;
}) {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <AuthenticatedRouter history={history} />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
