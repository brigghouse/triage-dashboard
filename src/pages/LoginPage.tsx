import { useMutation } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { Navigate, useLocation } from 'react-router';
import { isApiError } from '../api/errors';
import { useSession } from '../auth/session';
import { PageHeading } from '../components/PageHeading';

function loginErrorMessage(error: unknown): string {
  if (isApiError(error)) {
    if (error.kind === 'rate_limited')
      return 'Too many failed sign-in attempts. Sign-in is paused for this account; wait a few minutes and try again.';
    if (error.kind === 'unauthorized') return 'Username or password is incorrect.';
    if (error.kind === 'validation') return 'Enter both a username and a password.';
    if (error.kind === 'network') return 'Could not reach the API. Check that it is running.';
  }
  return 'Sign-in failed because of an unexpected error. Try again.';
}

export function LoginPage() {
  const { session, notice, api, signIn } = useSession();
  const location = useLocation();
  // Only follow same-app paths, never "//evil.example" or absolute URLs.
  const requested = (location.state as { from?: string } | null)?.from;
  const from = requested?.startsWith('/') && !requested.startsWith('//') ? requested : '/incidents';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const login = useMutation({
    mutationFn: () => api.login(username.trim(), password),
    onSuccess: (data) => {
      setPassword('');
      // On success the session is set and the <Navigate> below takes over.
      if (!signIn(data.access_token)) setError('The API returned a token this dashboard cannot read.');
    },
    onError: (err) => {
      setPassword('');
      setError(loginErrorMessage(err));
    },
  });

  if (session) return <Navigate to={from} replace />;

  function onSubmit(event: SubmitEvent) {
    event.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError('Enter both a username and a password.');
      return;
    }
    login.mutate();
  }

  return (
    <div className="login">
      <PageHeading>Sign in to Triage</PageHeading>
      <p className="muted">SOC incident queue for the secure-api-platform API.</p>
      {import.meta.env.VITE_DEMO_MODE === 'true' ? (
        <p className="alert alert-info">
          Demo mode: the API is mocked in your browser. Sign in as <span className="mono">alice</span> (admin)
          or <span className="mono">bob</span> (analyst) with password{' '}
          <span className="mono">demo-password-123</span>.
        </p>
      ) : null}
      {notice ? (
        <p className="alert alert-info" role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      ) : null}
      <form onSubmit={onSubmit} noValidate className="form">
        <div className="field">
          <label htmlFor="username">Username</label>
          <input
            id="username"
            name="username"
            autoComplete="username"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
            }}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
            }}
            required
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={login.isPending}>
          {login.isPending ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
