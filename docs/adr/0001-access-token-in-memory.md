# 1. Keep the access token in memory only

Status: accepted

## Context

The API issues a bearer JWT from `POST /auth/token`. A browser app has to keep
it somewhere between requests. The usual choices are `localStorage`,
`sessionStorage`, a cookie, or JavaScript memory.

- `localStorage` and `sessionStorage` can be read by any script that runs on
  the origin. One XSS bug, or one compromised dependency, can copy the token
  and use it from anywhere until it expires.
- A cookie would need the API to set it (it does not) and, because browsers
  attach cookies automatically, it would bring CSRF back into scope.
- Memory is lost on reload, but is not readable by a script that runs later,
  for example one injected after a reload.

## Decision

The token lives in React state and a small `TokenHolder` object inside
`SessionProvider` (`src/auth/session.tsx`). It is never written to web storage
or cookies. Requests use `credentials: 'omit'`. A reload or a closed tab ends
the session.

The token's claims (`sub`, `role`, `exp`, `iat`) are decoded without checking
the signature (`src/auth/jwt.ts`) and only drive the UI: the username shown,
whether admin links appear, and the expiry banner. The API checks the token
and reads the role from its own database on every request.

## Consequences

- Analysts sign in again after a reload. That is the main cost.
- An XSS bug can still act as the user while the page is open. Memory storage
  limits theft and reuse later; it does not make XSS harmless, so the CSP and
  the ban on HTML rendering are still needed (see `docs/threat-model.md`).
- Checked by `e2e/triage.spec.ts` ("the token is not written to web storage
  or cookies") and `src/pages/LoginPage.test.tsx`.
