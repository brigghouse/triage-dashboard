import { useEffect, useState } from 'react';
import { useSession } from '../auth/session';

/**
 * How long before expiry to warn: five minutes, or the last third of the
 * token's lifetime if it is short (a 5-minute token warns at 100 s left, not
 * from the moment of sign-in).
 */
export function warnBeforeMs(lifetimeMs: number): number {
  return Math.min(5 * 60_000, lifetimeMs / 3);
}

/**
 * Warns before the access token expires. The time comes from the token's exp
 * claim, decoded without verifying the signature: it only drives this banner.
 * The API decides whether a token is still valid.
 */
export function SessionExpiryBanner() {
  const { session } = useSession();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!session) return;
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 15_000);
    return () => {
      window.clearInterval(timer);
    };
  }, [session]);

  if (!session) return null;
  const remaining = session.expiresAt - now;
  if (remaining > warnBeforeMs(session.expiresAt - session.startedAt)) return null;
  const minutes = Math.max(1, Math.ceil(remaining / 60_000));
  return (
    <div className="expiry-banner" role="status">
      Your session expires in about {minutes} minute{minutes === 1 ? '' : 's'}. The token is kept in memory
      only, so you will need to sign in again; save any text you are writing.
    </div>
  );
}
