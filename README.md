# triage-dashboard

[![CI](https://github.com/brigghouse/triage-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/brigghouse/triage-dashboard/actions/workflows/ci.yml)

A web front end for [secure-api-platform](https://github.com/brigghouse/secure-api-platform),
my incident tracker API. SOC analysts use it to work an incident queue: filter
and page through incidents, open one, change its status or severity, and log
new ones. Admins also get the audit log.

I built it to show the browser half of the same security story as the API:
what a client should do with a bearer token, how to render data that any
analyst can write, and how to make the API's 401, 403, 422 and 429 responses
useful to the person in front of the screen.

| Queue, light                                                     | Queue, dark                                                    |
| ---------------------------------------------------------------- | -------------------------------------------------------------- |
| ![Incident queue in light mode](docs/screenshot-queue-light.png) | ![Incident queue in dark mode](docs/screenshot-queue-dark.png) |

![An analyst trying to close an incident owned by someone else gets a clear 403 message](docs/screenshot-detail-403.png)

Screenshots come from the demo build and are regenerated with
`scripts/screenshot.mjs`.

## Features

- Sign-in with the OAuth2 password flow. The token is kept in memory only.
- Incident queue: severity badges (text and shape, not colour alone), status
  filter and pagination, both kept in the URL.
- Incident detail: change status or severity with an optimistic update that
  rolls back if the API refuses. Non-owners get a plain explanation of the 403.
- Create form whose checks mirror the API's pydantic model (title 3 to 120
  characters, description 1 to 4000, MITRE ATT&CK ID like `T1059.001`). The
  API's own 422 field errors are shown next to the matching inputs.
- Admin-only audit log and delete; the links are hidden from analysts.
- 401 signs out and returns to the login page with a notice; 429 on login
  explains the lockout; a banner warns before the token expires.
- Loading, empty and error states on every data view.

## Run it

Needs Node.js 22.22 or later.

### Demo, no backend

```bash
npm ci
npm run dev:demo        # http://localhost:5173
```

The API is mocked in the browser by MSW. Sign in as `alice` (admin) or `bob`
(analyst) with password `demo-password-123`.

### Against the real API

Start secure-api-platform on port 8000 (see its README), create an admin and
an analyst, then:

```bash
npm ci
npm run dev             # http://localhost:5173
```

The API has no CORS middleware, on purpose, so the browser must see a single
origin. In development Vite forwards `/api/*` to `http://localhost:8000` and
strips the prefix (`server.proxy` in `vite.config.ts`; set `API_URL` to point
elsewhere).

### Production container

In production the same single-origin rule is met by nginx, which serves
`dist/` and proxies `/api/` to the API (`deploy/default.conf.template`).

```bash
docker build -t triage-dashboard .
docker run -p 8080:8080 -e API_UPSTREAM=<api-host>:8000 triage-dashboard
```

The image is multi-stage, based on `nginx-unprivileged` (runs as uid 101 on
port 8080) with both base images pinned by digest. TLS is expected to end in
front of it.

To check a running deployment against the real API end to end:

```bash
BASE_URL=http://localhost:8080 ANALYST=bob ANALYST_PASSWORD=... \
ADMIN=alice ADMIN_PASSWORD=... node scripts/smoke-real-api.mjs
```

It signs in through the proxy, triggers a real 403, checks that a reload ends
the session, creates an incident, reads the audit log as admin, and fails on
any browser console error (which is where a CSP violation would appear).

## Security decisions

| Decision                                                                                        | Reason                                                                                                                                       | Where                                                                                                              |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Token in memory, never in `localStorage`, `sessionStorage` or cookies                           | A script injected later (XSS, bad dependency) cannot read it back. The cost is signing in again after a reload.                              | `src/auth/session.tsx`, [ADR 0001](docs/adr/0001-access-token-in-memory.md)                                        |
| Bearer header, `credentials: 'omit'`                                                            | The browser never attaches the token by itself, so cross-site requests cannot use it (no CSRF).                                              | `src/api/client.ts`                                                                                                |
| JWT claims decoded but not trusted                                                              | `role` and `exp` only decide what the UI shows. The API checks every request and reads the role from its database.                           | `src/auth/jwt.ts`                                                                                                  |
| API strings rendered as text only                                                               | Any analyst can write titles and descriptions. ESLint fails on `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML` and `insertAdjacentHTML`. | `eslint.config.js`, XSS tests in `src/pages/*.test.tsx`                                                            |
| Strict CSP with no `unsafe-inline` or `unsafe-eval`                                             | Second layer against XSS. The Vite build has no inline script or style, so `'self'` is enough.                                               | `deploy/security-headers.conf`, `vite.config.ts` (meta tag in the build)                                           |
| HSTS, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `frame-ancestors 'none'` | Standard hardening; `frame-ancestors` blocks clickjacking and only works as a header.                                                        | `deploy/security-headers.conf`, asserted by `scripts/check-headers.sh` in CI                                       |
| Same origin through a reverse proxy instead of CORS                                             | Keeps the API's no-CORS stance; no preflight or origin allow-list to get wrong.                                                              | `vite.config.ts`, `deploy/default.conf.template`                                                                   |
| Only same-app paths followed after login                                                        | Stops `from` being used as an open redirect.                                                                                                 | `src/pages/LoginPage.tsx`                                                                                          |
| Sign-out clears the query cache and the return path                                             | The next person on a shared workstation starts clean.                                                                                        | `src/auth/session.tsx`, `src/components/Guards.tsx`                                                                |
| Retries only for idempotent GETs, and only on network or 5xx errors                             | A retried POST could create a duplicate; retrying 429 makes throttling worse.                                                                | `shouldRetryQuery` in `src/App.tsx`                                                                                |
| Requests cancelled when the filter or page changes                                              | An old, slow response cannot overwrite the newer one.                                                                                        | `src/pages/QueuePage.tsx`, test "aborts the in-flight request when the filter changes"                             |
| No mock code in production builds                                                               | The demo's MSW worker and fake users are compiled out of `npm run build`; CI greps the build to prove it.                                    | `src/main.tsx`, `vite.config.ts`, `scripts/check-no-mocks.sh`, [ADR 0003](docs/adr/0003-msw-for-tests-and-demo.md) |
| SHA-pinned Actions, committed lockfile, `npm audit`, Dependabot                                 | Supply-chain hygiene.                                                                                                                        | `.github/`                                                                                                         |

More detail: [threat model](docs/threat-model.md) (XSS, CSRF, clickjacking,
token leakage) and [SECURITY.md](SECURITY.md).

## Accessibility

- Every input has a `<label>`; errors are linked with `aria-describedby` and
  `aria-invalid`, and the first invalid field gets focus on submit.
- After each navigation focus moves to the page heading; there is a skip link.
- Severity uses text plus a distinct glyph, so colour is never the only signal.
- axe-core runs on every page in the Playwright suite, in light and dark mode,
  and fails on any serious or critical violation (`e2e/fixtures.ts`).

## Quality gates

All of these run in CI (`.github/workflows/ci.yml`), and each job writes a
result table to the GitHub job summary.

| Gate                         | Tool                                                                        | Result on my machine                                                                                        |
| ---------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Format, lint, types          | Prettier, ESLint with typescript-eslint `strictTypeChecked`, `tsc --noEmit` | clean                                                                                                       |
| Unit and component tests     | Vitest, React Testing Library, MSW                                          | 91 tests pass; coverage 94.9% statements, 89.4% branches, 96.6% functions, 97.6% lines (threshold 80% each) |
| End-to-end and accessibility | Playwright against the demo build, `@axe-core/playwright`                   | 9 scenarios x 2 colour schemes = 18 pass; 0 serious or critical axe violations                              |
| Lighthouse                   | `@lhci/cli`, `/login` on the demo build, median of 3 runs, desktop preset   | performance 100, accessibility 100, best practices 100 (budgets: >= 90, = 100, >= 95)                       |
| Bundle size                  | size-limit on the production build                                          | 97.9 kB JS and 2.2 kB CSS gzipped (budgets 110 kB and 4 kB)                                                 |
| Dependencies                 | `npm audit --audit-level=high`                                              | 0 vulnerabilities                                                                                           |
| Container                    | `docker build`, then `scripts/check-headers.sh` with curl                   | all header checks pass, runs as non-root (local build used a proxy CA layer; see note below)                |
| Production build contents    | `scripts/check-no-mocks.sh`                                                 | no MSW worker, demo password or fake token in `dist/`                                                       |
| Workflows                    | actionlint (checksum-verified download)                                     | clean                                                                                                       |

Note on the container row: my build machine needs a proxy certificate to reach npm,
so I built the image locally from a copy of the `Dockerfile` with one extra
layer adding that certificate. The committed `Dockerfile` is built unchanged
in CI.

## Project layout

```
src/api/          fetch client, error mapping, types mirroring the API models
src/auth/         in-memory session, JWT claim decoding
src/components/   layout, route guards, badges, expiry banner
src/pages/        login, queue, detail, create, audit (+ tests)
src/mocks/        MSW handlers and seed data for tests and the demo
e2e/              Playwright + axe
deploy/           nginx config and security headers
docs/adr/         architecture decision records
scripts/          header check, screenshots, real-API smoke test
```

## Limits

- Sessions last as long as the access token. There is no silent refresh, so a
  reload or expiry means signing in again.
- Memory storage stops a later script from stealing the token; it does not
  stop XSS from acting as the user while the page is open. That is what the
  CSP and the HTML-sink ban are for.
- The API returns no total count, so the queue shows Previous/Next rather than
  page numbers (it asks for one extra row to know whether a next page exists).
- Only status and severity can be edited in the UI, although the API also
  accepts a new description.
- Lighthouse audits only `/login`, because every other page needs a session
  and the token is never persisted. The desktop preset is used because this is
  a workstation tool; on the mobile preset my local runs scored 83 to 98 for
  performance, so that budget would be flaky.
- The e2e suite runs against MSW, not the real API. `scripts/smoke-real-api.mjs`
  covers the real API but is run by hand, not in CI.
- Behind nginx the API sees the proxy's address. For its per-IP login
  throttle to see real client addresses, run uvicorn with
  `FORWARDED_ALLOW_IPS` set to the proxy's address.
- HSTS only takes effect over HTTPS; this container serves plain HTTP and
  expects TLS to end at a load balancer in front of it.

## Licence

MIT, see [LICENSE](LICENSE).
