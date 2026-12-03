import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createApiClient, type ApiClient } from '../api/client';
import { decodeClaims, type Role } from './jwt';

export interface Session {
  token: string;
  username: string;
  role: Role;
  expiresAt: number;
  /** Token issue time (iat claim, else when this tab received it); sizes the expiry warning. */
  startedAt: number;
}

interface SessionContextValue {
  session: Session | null;
  /** Message to show on the login page, e.g. after an expired token. */
  notice: string | null;
  /**
   * Why the last session ended. After an explicit sign-out the login page does
   * not offer to "return to" the previous page, since the next person to sign
   * in may be someone else.
   */
  endedBy: 'user' | 'expiry' | null;
  api: ApiClient;
  signIn: (token: string) => boolean;
  signOut: (notice?: string, endedBy?: 'user' | 'expiry') => void;
}

/** Holds the current token for the API client without re-creating the client. */
class TokenHolder {
  private token: string | null;
  constructor(token: string | null) {
    this.token = token;
  }
  get(): string | null {
    return this.token;
  }
  set(token: string | null): void {
    this.token = token;
  }
}

const SessionContext = createContext<SessionContextValue | null>(null);

export const EXPIRED_NOTICE = 'Your session expired. Sign in again to continue.';

function toSession(token: string): Session | null {
  const claims = decodeClaims(token);
  if (!claims || claims.exp * 1000 <= Date.now()) return null;
  return {
    token,
    username: claims.sub,
    role: claims.role,
    expiresAt: claims.exp * 1000,
    startedAt: claims.iat ? claims.iat * 1000 : Date.now(),
  };
}

interface SessionProviderProps {
  children: ReactNode;
  apiBase?: string;
  /** Tests only: start signed in. */
  initialToken?: string;
}

/**
 * The access token lives in React state and a TokenHolder, i.e. in memory only. It is
 * never written to localStorage, sessionStorage or a cookie, so a reload or a
 * closed tab ends the session. See README "Security decisions".
 */
export function SessionProvider({ children, apiBase = '/api', initialToken }: SessionProviderProps) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(() =>
    initialToken ? toSession(initialToken) : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [endedBy, setEndedBy] = useState<'user' | 'expiry' | null>(null);
  const [tokens] = useState(() => new TokenHolder(session?.token ?? null));

  const signOut = useCallback(
    (message?: string, reason: 'user' | 'expiry' = 'expiry') => {
      tokens.set(null);
      setSession(null);
      setNotice(message ?? null);
      setEndedBy(reason);
      // Drop cached incidents so the next user on this browser never sees them.
      queryClient.clear();
    },
    [queryClient, tokens],
  );

  const signIn = useCallback(
    (token: string) => {
      const next = toSession(token);
      if (!next) return false;
      tokens.set(next.token);
      setSession(next);
      setNotice(null);
      return true;
    },
    [tokens],
  );

  const api = useMemo(
    () =>
      createApiClient({
        baseUrl: apiBase,
        getToken: () => tokens.get(),
        onUnauthorized: () => {
          signOut(EXPIRED_NOTICE);
        },
      }),
    [apiBase, signOut, tokens],
  );

  // Sign out at the moment the token expires instead of waiting for a 401.
  useEffect(() => {
    if (!session) return;
    const timer = window.setTimeout(
      () => {
        signOut(EXPIRED_NOTICE);
      },
      Math.max(0, session.expiresAt - Date.now()),
    );
    return () => {
      window.clearTimeout(timer);
    };
  }, [session, signOut]);

  const value = useMemo(
    () => ({ session, notice, endedBy, api, signIn, signOut }),
    [session, notice, endedBy, api, signIn, signOut],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
