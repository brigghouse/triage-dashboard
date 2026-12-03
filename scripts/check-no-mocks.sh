#!/usr/bin/env bash
# Fails if a production build (npm run build) contains demo or mock code.
set -euo pipefail
DIST="${1:-dist}"
if [[ -e "$DIST/mockServiceWorker.js" ]] || grep -rqE "demo-password|mockServiceWorker|mock-signature" "$DIST"; then
  echo "FAIL production build contains mock or demo code"
  exit 1
fi
echo "ok   no mock or demo code in $DIST"
