import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useSession } from '../auth/session';
import { PageHeading } from './PageHeading';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, endedBy } = useSession();
  const location = useLocation();
  if (!session) {
    const state = endedBy === 'user' ? null : { from: location.pathname + location.search };
    return <Navigate to="/login" replace state={state} />;
  }
  return children;
}

/** Hides admin pages from analysts. The API still enforces this with 403. */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { session } = useSession();
  if (session?.role !== 'admin') {
    return (
      <>
        <PageHeading>Admin only</PageHeading>
        <p>This page is only available to administrators.</p>
      </>
    );
  }
  return children;
}
