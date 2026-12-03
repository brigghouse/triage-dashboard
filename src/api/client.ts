import { ApiError, parseErrorBody } from './errors';
import { apiReady } from './ready';
import type {
  AuditEntry,
  Incident,
  IncidentCreate,
  IncidentUpdate,
  ListIncidentsParams,
  TokenResponse,
} from './types';

export interface ApiClientOptions {
  /** Path prefix the reverse proxy maps to the API, e.g. "/api". */
  baseUrl: string;
  /** Read at request time so the client never holds a stale token. */
  getToken: () => string | null;
  /** Called when an authenticated request gets 401 (expired or revoked token). */
  onUnauthorized?: () => void;
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export function createApiClient({ baseUrl, getToken, onUnauthorized }: ApiClientOptions) {
  function url(path: string, query?: Record<string, string | number | undefined>): string {
    const u = new URL(`${baseUrl.replace(/\/$/, '')}${path}`, window.location.origin);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined && value !== '') u.searchParams.set(key, String(value));
    }
    return u.toString();
  }

  async function request<T>(
    method: Method,
    path: string,
    init: {
      body?: BodyInit;
      json?: unknown;
      query?: Record<string, string | number | undefined>;
      auth?: boolean;
      signal?: AbortSignal | undefined;
    } = {},
  ): Promise<T> {
    const auth = init.auth ?? true;
    const headers = new Headers({ Accept: 'application/json' });
    const token = auth ? getToken() : null;
    if (token) headers.set('Authorization', `Bearer ${token}`);
    let body = init.body;
    if (init.json !== undefined) {
      headers.set('Content-Type', 'application/json');
      body = JSON.stringify(init.json);
    }

    await apiReady();
    let response: Response;
    try {
      response = await fetch(url(path, init.query), {
        method,
        headers,
        body: body ?? null,
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        signal: init.signal ?? null,
      });
    } catch (error) {
      // A cancelled request (filter changed, page left) is not a network
      // failure. Re-throw it untouched so TanStack Query treats it as a cancel.
      if (init.signal?.aborted) throw error;
      throw new ApiError(0, 'network error');
    }

    if (response.status === 204) return undefined as T;
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const { message, fieldErrors } = parseErrorBody(payload);
      if (response.status === 401 && token) onUnauthorized?.();
      throw new ApiError(response.status, message, fieldErrors);
    }
    return payload as T;
  }

  return {
    login(username: string, password: string): Promise<TokenResponse> {
      // OAuth2 password flow: form-encoded, not JSON.
      const form = new URLSearchParams({ username, password });
      return request<TokenResponse>('POST', '/auth/token', { body: form, auth: false });
    },
    listIncidents({ status, limit, offset }: ListIncidentsParams, signal?: AbortSignal): Promise<Incident[]> {
      return request<Incident[]>('GET', '/incidents', {
        query: { status_filter: status, limit, offset },
        signal,
      });
    },
    getIncident(id: number, signal?: AbortSignal): Promise<Incident> {
      return request<Incident>('GET', `/incidents/${encodeURIComponent(id)}`, { signal });
    },
    createIncident(body: IncidentCreate): Promise<Incident> {
      return request<Incident>('POST', '/incidents', { json: body });
    },
    updateIncident(id: number, body: IncidentUpdate): Promise<Incident> {
      return request<Incident>('PATCH', `/incidents/${encodeURIComponent(id)}`, { json: body });
    },
    deleteIncident(id: number): Promise<void> {
      return request<undefined>('DELETE', `/incidents/${encodeURIComponent(id)}`);
    },
    listAudit(limit = 100, signal?: AbortSignal): Promise<AuditEntry[]> {
      return request<AuditEntry[]>('GET', '/audit', { query: { limit }, signal });
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
