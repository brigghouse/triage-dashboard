# 2. No UI component library

Status: accepted

## Context

The app has four screens: login, queue table, incident detail, create form,
plus an admin audit table. A UI kit (MUI, Chakra, Ant) would add tens of
kilobytes of JavaScript, its own theming system, and often runtime CSS-in-JS
that injects `<style>` tags, which conflicts with a CSP without
`style-src 'unsafe-inline'`.

## Decision

Use native HTML elements (`<table>`, `<select>`, `<label>`, `<dl>`) styled
with one plain CSS file and custom properties (`src/styles.css`). Light and
dark themes come from `prefers-color-scheme`.

## Consequences

- The production bundle is about 98 kB gzipped, held under a 110 kB budget by
  size-limit (`.size-limit.json`).
- The CSP can be `style-src 'self'` with no exceptions
  (`deploy/security-headers.conf`).
- Native controls bring keyboard support and accessible names for free; axe
  checks every page in both themes (`e2e/fixtures.ts`).
- More hand-written CSS, and no ready-made components such as date pickers or
  modals. None are needed yet.
