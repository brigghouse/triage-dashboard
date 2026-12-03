import { http, HttpResponse } from 'msw';
import { SEVERITIES, STATUSES, type Incident } from '../api/types';
import { createDb, DEMO_PASSWORD, fakeToken, USERS, type MockDb, type MockUser } from './data';

// A small in-memory imitation of secure-api-platform, used by the tests and
// by the demo build. It follows the same rules: 401 without a valid token,
// 403 for non-owners and non-admins, pydantic-style 422 bodies, 429 after
// repeated failed logins.

export const API = '*/api';
const MAX_FAILED_LOGINS = 5;
const MITRE = /^T\d{4}(\.\d{3})?$/;

let db: MockDb = createDb();

export function resetMockDb(): void {
  db = createDb();
}

function now(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');
}

function audit(actor: string, action: string, target: string) {
  const id = (db.audit[0]?.id ?? 0) + 1;
  db.audit.unshift({ id, at: now(), actor, action, target });
}

function error(status: number, detail: unknown) {
  return HttpResponse.json({ detail }, { status });
}

function currentUser(request: Request): { username: MockUser; role: string } | null {
  const header = request.headers.get('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as {
      sub?: string;
      exp?: number;
    };
    if (!claims.sub || !(claims.sub in USERS) || !claims.exp || claims.exp * 1000 < Date.now()) return null;
    const username = claims.sub as MockUser;
    return { username, role: USERS[username].role };
  } catch {
    return null;
  }
}

const unauthorized = () => error(401, 'invalid or expired token');

function issue(field: string, msg: string) {
  return { type: 'value_error', loc: ['body', field], msg, input: null };
}

function findIncident(id: string | readonly string[] | undefined): Incident | undefined {
  return db.incidents.find((i) => String(i.id) === id);
}

export const handlers = [
  http.post(`${API}/auth/token`, async ({ request }) => {
    const form = new URLSearchParams(await request.text());
    const username = form.get('username') ?? '';
    const password = form.get('password') ?? '';
    if ((db.failedLogins.get(username) ?? 0) >= MAX_FAILED_LOGINS) {
      return error(429, 'too many failed logins, try later');
    }
    if (!(username in USERS) || password !== DEMO_PASSWORD) {
      db.failedLogins.set(username, (db.failedLogins.get(username) ?? 0) + 1);
      audit(username, 'login.fail', '127.0.0.1');
      return error(401, 'invalid credentials');
    }
    db.failedLogins.delete(username);
    audit(username, 'login.ok', '127.0.0.1');
    const role = USERS[username as MockUser].role;
    return HttpResponse.json({ access_token: fakeToken(username, role), token_type: 'bearer' });
  }),

  http.get(`${API}/incidents`, ({ request }) => {
    if (!currentUser(request)) return unauthorized();
    const url = new URL(request.url);
    const status = url.searchParams.get('status_filter');
    const limit = Math.max(1, Math.min(Number(url.searchParams.get('limit') ?? 50), 100));
    const offset = Math.max(0, Number(url.searchParams.get('offset') ?? 0));
    const rows = db.incidents.filter((i) => !status || i.status === status);
    return HttpResponse.json(rows.slice(offset, offset + limit));
  }),

  http.get(`${API}/incidents/:id`, ({ request, params }) => {
    if (!currentUser(request)) return unauthorized();
    const incident = findIncident(params.id);
    return incident ? HttpResponse.json(incident) : error(404, 'incident not found');
  }),

  http.post(`${API}/incidents`, async ({ request }) => {
    const user = currentUser(request);
    if (!user) return unauthorized();
    const body = (await request.json()) as Record<string, unknown>;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const severity = body.severity;
    const mitre = body.mitre_technique ?? null;
    const issues = [];
    if (title.length < 3 || title.length > 120)
      issues.push(issue('title', 'String should have 3 to 120 characters'));
    if (description.length < 1 || description.length > 4000)
      issues.push(issue('description', 'String should have 1 to 4000 characters'));
    if (!(SEVERITIES as readonly unknown[]).includes(severity))
      issues.push(issue('severity', "Input should be 'low', 'medium', 'high' or 'critical'"));
    if (mitre !== null && (typeof mitre !== 'string' || !MITRE.test(mitre)))
      issues.push(issue('mitre_technique', 'Value error, must look like T1059 or T1059.001'));
    if (issues.length) return error(422, issues);
    const ts = now();
    const incident: Incident = {
      id: db.nextId++,
      title,
      description,
      severity: severity as Incident['severity'],
      status: 'open',
      mitre_technique: mitre as string | null,
      owner: user.username,
      created_at: ts,
      updated_at: ts,
    };
    db.incidents.unshift(incident);
    audit(user.username, 'incident.create', String(incident.id));
    return HttpResponse.json(incident, { status: 201 });
  }),

  http.patch(`${API}/incidents/:id`, async ({ request, params }) => {
    const user = currentUser(request);
    if (!user) return unauthorized();
    const incident = findIncident(params.id);
    if (!incident) return error(404, 'incident not found');
    const body = (await request.json()) as Partial<Incident>;
    if (Object.keys(body).length === 0) return error(422, 'nothing to update');
    if (body.status !== undefined && !(STATUSES as readonly unknown[]).includes(body.status))
      return error(422, [issue('status', "Input should be 'open', 'triage', 'contained' or 'closed'")]);
    if (user.role !== 'admin' && incident.owner !== user.username) return error(403, 'not your incident');
    Object.assign(incident, {
      ...(body.status ? { status: body.status } : {}),
      ...(body.severity ? { severity: body.severity } : {}),
      ...(body.description ? { description: body.description } : {}),
      updated_at: now(),
    });
    audit(user.username, 'incident.update', `${incident.id}:${Object.keys(body).join(',')}`);
    return HttpResponse.json(incident);
  }),

  http.delete(`${API}/incidents/:id`, ({ request, params }) => {
    const user = currentUser(request);
    if (!user) return unauthorized();
    if (user.role !== 'admin') return error(403, 'admin only');
    const incident = findIncident(params.id);
    if (!incident) return error(404, 'incident not found');
    db.incidents = db.incidents.filter((i) => i !== incident);
    audit(user.username, 'incident.delete', String(incident.id));
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(`${API}/audit`, ({ request }) => {
    const user = currentUser(request);
    if (!user) return unauthorized();
    if (user.role !== 'admin') return error(403, 'admin only');
    return HttpResponse.json(db.audit.slice(0, 100));
  }),
];
