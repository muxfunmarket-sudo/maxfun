#!/usr/bin/env bash
set -euo pipefail
# Spawn a fresh local-only service. Never inherit real integration variables.
unset DATABASE_URL BOT_TOKEN STAFF_BOT_TOKEN TELEGRAM_WEBHOOK_SECRET TELEGRAM_REGISTER_WEBHOOK PUBLIC_BASE_URL CLICK_INSTRUCTIONS
export NODE_ENV=test OWNER_USERNAME=owner
export OWNER_PASSWORD="$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))")"
export MAXFUN_TEST_DB=".runtime/qa-cart-$(date +%s)-$$"
export PORT=0
mkdir -p .runtime
log="${MAXFUN_TEST_DB}.log"
node scripts/seed-qa.js
node server/index.js > "$log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; wait "$pid" || true' EXIT
for _ in {1..60}; do
  MAXFUN_AUDIT_TEST_PORT="$(sed -n 's/.*"event":"listening","port":\([0-9]*\).*/\1/p' "$log" | head -n1)"
  if [[ -n "$MAXFUN_AUDIT_TEST_PORT" ]]; then break; fi
  kill -0 "$pid"
  sleep .25
done
test -n "$MAXFUN_AUDIT_TEST_PORT"
export MAXFUN_AUDIT_TEST_PORT
python scripts/mobile-cart-audit.py
