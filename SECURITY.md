# Security policy

## Reporting a vulnerability

Please do not open a public issue. Use GitHub's private vulnerability
reporting on this repository (Security tab, "Report a vulnerability"). I aim
to reply within 7 days.

## Supported versions

Only the `main` branch is maintained.

## What is in place

- Threat model: [docs/threat-model.md](docs/threat-model.md)
- Token handling decision: [docs/adr/0001-access-token-in-memory.md](docs/adr/0001-access-token-in-memory.md)
- Production headers: [deploy/security-headers.conf](deploy/security-headers.conf), checked in CI by
  [scripts/check-headers.sh](scripts/check-headers.sh)
- CI: lint (including a ban on HTML injection sinks), type check, tests with
  coverage, `npm audit`, SHA-pinned Actions, actionlint.

This dashboard is a client. Authorisation is enforced by the API; anything
the UI hides is a convenience, not a control.
