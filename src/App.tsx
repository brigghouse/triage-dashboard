import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { isApiError } from './api/errors';
import { SessionProvider } from './auth/session';
import { RequireAdmin, RequireAuth } from './components/Guards';
import { Layout } from './components/Layout';
import { PageHeading } from './components/PageHeading';
import { AuditPage } from './pages/AuditPage';
import { IncidentDetailPage } from './pages/IncidentDetailPage';
import { LoginPage } from './pages/LoginPage';
import { NewIncidentPage } from './pages/NewIncidentPage';
import { QueuePage } from './pages/QueuePage';

/**
 * Queries are all GETs, which are idempotent, so they may be retried, but only
 * for failures a retry can fix (network, 5xx). A 4xx will not change on retry,
 * and retrying 429 would make throttling worse. Mutations (POST/PATCH/DELETE)
 * are never retried automatically.
 */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;
  if (!isApiError(error)) return false;
  return error.kind === 'network' || error.kind === 'server';
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        refetchOnWindowFocus: false,
        retry: shouldRetryQuery,
      },
      mutations: { retry: false },
    },
  });
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/incidents"
          element={
            <RequireAuth>
              <QueuePage />
            </RequireAuth>
          }
        />
        <Route
          path="/incidents/new"
          element={
            <RequireAuth>
              <NewIncidentPage />
            </RequireAuth>
          }
        />
        <Route
          path="/incidents/:id"
          element={
            <RequireAuth>
              <IncidentDetailPage />
            </RequireAuth>
          }
        />
        <Route
          path="/audit"
          element={
            <RequireAuth>
              <RequireAdmin>
                <AuditPage />
              </RequireAdmin>
            </RequireAuth>
          }
        />
        <Route path="/" element={<Navigate to="/incidents" replace />} />
        <Route path="*" element={<PageHeading>Page not found</PageHeading>} />
      </Route>
    </Routes>
  );
}

export function Providers({ children, initialToken }: { children: ReactNode; initialToken?: string }) {
  const [queryClient] = useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider apiBase={import.meta.env.VITE_API_BASE ?? '/api'} initialToken={initialToken}>
        {children}
      </SessionProvider>
    </QueryClientProvider>
  );
}

export function App() {
  return (
    <Providers>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </Providers>
  );
}
