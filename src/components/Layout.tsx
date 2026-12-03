import { NavLink, Outlet } from 'react-router';
import { useSession } from '../auth/session';
import { SessionExpiryBanner } from './SessionExpiryBanner';

export function Layout() {
  const { session, signOut } = useSession();
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <span className="brand">Triage</span>
        <nav aria-label="Main">
          <NavLink to="/incidents" end>
            Queue
          </NavLink>
          <NavLink to="/incidents/new">New incident</NavLink>
          {session?.role === 'admin' ? <NavLink to="/audit">Audit log</NavLink> : null}
        </nav>
        {session ? (
          <div className="whoami">
            <span>
              {session.username} <span className="role">{session.role}</span>
            </span>
            <button
              type="button"
              className="btn btn-quiet"
              onClick={() => {
                signOut('You have signed out.', 'user');
              }}
            >
              Sign out
            </button>
          </div>
        ) : null}
      </header>
      <SessionExpiryBanner />
      <main id="main" className="content">
        <Outlet />
      </main>
    </>
  );
}
