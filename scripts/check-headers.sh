#!/usr/bin/env bash
# Asserts the security headers sent by the production container.
# Usage: scripts/check-headers.sh [base-url]   (default http://localhost:8080)
set -euo pipefail

BASE="${1:-http://localhost:8080}"
fail=0

check() { # path, header name, required substring
  local path="$1" name="$2" want="$3" value
  value="$(curl -fsS -D - -o /dev/null "$BASE$path" | tr -d '\r' | grep -i "^$name:" | head -n1 | cut -d' ' -f2- || true)"
  if [[ -z "$value" || "$value" != *"$want"* ]]; then
    echo "FAIL $path $name: expected to contain '$want', got '${value:-<missing>}'"
    fail=1
  else
    echo "ok   $path $name: $value"
  fi
}

for path in / /incidents/42 /assets/; do
  [[ "$path" == /assets/ ]] && path="/assets/$(curl -fsS "$BASE/" | grep -o 'assets/index-[^"]*\.js' | head -n1 | cut -d/ -f2)"
  check "$path" Content-Security-Policy "default-src 'self'"
  check "$path" Content-Security-Policy "frame-ancestors 'none'"
  check "$path" Strict-Transport-Security "max-age=63072000"
  check "$path" X-Content-Type-Options "nosniff"
  check "$path" X-Frame-Options "DENY"
  check "$path" Referrer-Policy "no-referrer"
  check "$path" Permissions-Policy "camera=()"
done

csp="$(curl -fsS -D - -o /dev/null "$BASE/" | tr -d '\r' | grep -i '^content-security-policy:')"
if grep -qE "unsafe-(inline|eval)" <<<"$csp"; then
  echo "FAIL CSP allows unsafe-inline or unsafe-eval"
  fail=1
else
  echo "ok   CSP has no unsafe-inline / unsafe-eval"
fi

if curl -fsS -D - -o /dev/null "$BASE/" | tr -d '\r' | grep -iqE '^server: nginx/[0-9]'; then
  echo "FAIL Server header leaks the nginx version"
  fail=1
else
  echo "ok   Server header does not leak a version"
fi

exit "$fail"
