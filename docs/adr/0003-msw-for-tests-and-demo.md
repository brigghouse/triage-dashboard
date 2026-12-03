# 3. One MSW mock of the API for tests and the demo build

Status: accepted

## Context

Component tests, end-to-end tests and the public demo all need an API. Running
the real FastAPI service in each would need Python, a database and seeded
users everywhere, and would make the front-end checks slow and flaky.

## Decision

`src/mocks/handlers.ts` is a small in-memory imitation of secure-api-platform
written with Mock Service Worker. It follows the API's rules: 401 without a
valid token, 403 for non-owners and non-admins, pydantic-style 422 bodies and
429 after five failed logins.

- Vitest uses it through `msw/node` (`src/test/setup.ts`).
- `npm run build:demo` bundles it with `msw/browser`, and Playwright and
  Lighthouse run against that build.
- A normal `npm run build` contains no mock code: the import sits behind
  `import.meta.env.VITE_DEMO_MODE`, which Vite replaces at build time, and the
  service worker file is only copied in demo mode (`publicDir` in
  `vite.config.ts`).

## Consequences

- The mock can drift from the real API. To catch that,
  `scripts/smoke-real-api.mjs` drives the production container against the
  real API (run by hand; see README).
- Tests exercise the real `fetch` code path, headers and error parsing,
  because MSW intercepts at the network layer instead of stubbing the client.
