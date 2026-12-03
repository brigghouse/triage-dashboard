import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { API } from '../mocks/handlers';
import { server } from '../test/setup';
import { tokenFor } from '../test/render';
import { createApiClient } from './client';
import { ApiError, describeError, parseErrorBody } from './errors';

function client(token: string | null = tokenFor('bob'), onUnauthorized = vi.fn()) {
  return { api: createApiClient({ baseUrl: '/api', getToken: () => token, onUnauthorized }), onUnauthorized };
}

describe('api client', () => {
  it('sends the bearer token on authenticated requests', async () => {
    let seen: string | null = null;
    server.use(
      http.get(`${API}/incidents`, ({ request }) => {
        seen = request.headers.get('Authorization');
        return HttpResponse.json([]);
      }),
    );
    const token = tokenFor('bob');
    await client(token).api.listIncidents({ limit: 5, offset: 0 });
    expect(seen).toBe(`Bearer ${token}`);
  });

  it('does not send a token to the login endpoint and posts a form body', async () => {
    let auth: string | null = 'unset';
    let contentType: string | null = null;
    let body = '';
    server.use(
      http.post(`${API}/auth/token`, async ({ request }) => {
        auth = request.headers.get('Authorization');
        contentType = request.headers.get('Content-Type');
        body = await request.text();
        return HttpResponse.json({ access_token: 'x', token_type: 'bearer' });
      }),
    );
    await client().api.login('bob', 'p&ss=word');
    expect(auth).toBeNull();
    expect(contentType).toContain('application/x-www-form-urlencoded');
    expect(new URLSearchParams(body).get('password')).toBe('p&ss=word');
  });

  it('passes the status filter, limit and offset as query parameters', async () => {
    let url: URL | undefined;
    server.use(
      http.get(`${API}/incidents`, ({ request }) => {
        url = new URL(request.url);
        return HttpResponse.json([]);
      }),
    );
    await client().api.listIncidents({ status: 'triage', limit: 21, offset: 40 });
    expect(url?.pathname).toBe('/api/incidents');
    expect(url?.searchParams.get('status_filter')).toBe('triage');
    expect(url?.searchParams.get('limit')).toBe('21');
    expect(url?.searchParams.get('offset')).toBe('40');
  });

  it('omits the status filter when none is chosen', async () => {
    let url: URL | undefined;
    server.use(
      http.get(`${API}/incidents`, ({ request }) => {
        url = new URL(request.url);
        return HttpResponse.json([]);
      }),
    );
    await client().api.listIncidents({ limit: 10, offset: 0 });
    expect(url?.searchParams.has('status_filter')).toBe(false);
  });

  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [429, 'rate_limited'],
    [500, 'server'],
    [418, 'unknown'],
  ] as const)('maps HTTP %i to kind %s', async (status, kind) => {
    server.use(http.get(`${API}/incidents/1`, () => HttpResponse.json({ detail: 'nope' }, { status })));
    const error = await client()
      .api.getIncident(1)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).kind).toBe(kind);
    expect((error as ApiError).status).toBe(status);
  });

  it('maps a pydantic 422 body to field errors', async () => {
    server.use(
      http.post(`${API}/incidents`, () =>
        HttpResponse.json(
          {
            detail: [
              { loc: ['body', 'title'], msg: 'String should have at least 3 characters' },
              { loc: ['body', 'mitre_technique'], msg: 'must look like T1059 or T1059.001' },
            ],
          },
          { status: 422 },
        ),
      ),
    );
    const error = (await client()
      .api.createIncident({ title: 'x', description: 'd', severity: 'low', mitre_technique: 'bad' })
      .catch((e: unknown) => e)) as ApiError;
    expect(error.kind).toBe('validation');
    expect(error.fieldErrors).toEqual({
      title: 'String should have at least 3 characters',
      mitre_technique: 'must look like T1059 or T1059.001',
    });
  });

  it('calls onUnauthorized when an authenticated request gets 401', async () => {
    server.use(
      http.get(`${API}/audit`, () =>
        HttpResponse.json({ detail: 'invalid or expired token' }, { status: 401 }),
      ),
    );
    const { api, onUnauthorized } = client();
    await expect(api.listAudit()).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('does not call onUnauthorized for a failed login', async () => {
    const { api, onUnauthorized } = client(null);
    await expect(api.login('bob', 'wrong')).rejects.toMatchObject({ kind: 'unauthorized' });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('reports network failures as kind network', async () => {
    server.use(http.get(`${API}/incidents/1`, () => HttpResponse.error()));
    await expect(client().api.getIncident(1)).rejects.toMatchObject({ kind: 'network', status: 0 });
  });

  it('returns undefined for 204 responses', async () => {
    await expect(client(tokenFor('alice')).api.deleteIncident(1)).resolves.toBeUndefined();
  });

  it('copes with a non-JSON error body', async () => {
    server.use(
      http.get(`${API}/incidents/1`, () => new HttpResponse('<html>bad gateway</html>', { status: 502 })),
    );
    await expect(client().api.getIncident(1)).rejects.toMatchObject({ kind: 'server', message: '' });
  });
});

describe('error helpers', () => {
  it('parses string and unknown detail values', () => {
    expect(parseErrorBody({ detail: 'not your incident' })).toEqual({
      message: 'not your incident',
      fieldErrors: {},
    });
    expect(parseErrorBody(null)).toEqual({ message: '', fieldErrors: {} });
    expect(parseErrorBody({ detail: [{ loc: 'weird', msg: 3 }] }).fieldErrors).toEqual({});
  });

  it('never shows raw server or network detail to the user', () => {
    expect(describeError(new ApiError(500, 'Traceback ...'))).not.toContain('Traceback');
    expect(describeError(new ApiError(0, ''))).toMatch(/could not reach/i);
    expect(describeError(new Error('x'))).toMatch(/unexpected/i);
    expect(describeError(new ApiError(403, ''))).toMatch(/permission/i);
    expect(describeError(new ApiError(403, 'admin only'))).toBe('admin only');
  });
});
