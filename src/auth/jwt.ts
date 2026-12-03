export type Role = 'admin' | 'analyst';

export interface Claims {
  sub: string;
  role: Role;
  /** Expiry in seconds since the epoch. */
  exp: number;
  /** Issued-at in seconds since the epoch, if present. */
  iat?: number;
}

function base64UrlDecode(segment: string): string {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Read the claims from a JWT so the UI knows who is signed in and when the
 * token expires. The signature is NOT checked here and does not need to be:
 * the API verifies every request and reads the role from its own database.
 * These claims only decide what the UI shows, never what the user may do.
 */
export function decodeClaims(token: string): Claims | null {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const raw: unknown = JSON.parse(base64UrlDecode(parts[1]));
    if (typeof raw !== 'object' || raw === null) return null;
    const { sub, role, exp, iat } = raw as Record<string, unknown>;
    if (typeof sub !== 'string' || typeof exp !== 'number') return null;
    if (role !== 'admin' && role !== 'analyst') return null;
    return typeof iat === 'number' ? { sub, role, exp, iat } : { sub, role, exp };
  } catch {
    return null;
  }
}
