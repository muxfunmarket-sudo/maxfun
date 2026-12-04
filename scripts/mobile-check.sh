#!/usr/bin/env bash
set -eu
unset DATABASE_URL TELEGRAM_WEBHOOK_SECRET STAFF_BOT_TOKEN PUBLIC_BASE_URL OWNER_TELEGRAM_ID
mkdir -p .runtime
export MAXFUN_TEST_DB=".runtime/qa-$(date +%s)-$$"
export OWNER_USERNAME=owner NODE_ENV=test RECEIPT_TEST_MEMORY=1 CLICK_INSTRUCTIONS='QA synthetic transfer destination'
export OWNER_PASSWORD="$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))")"
export STORE_PHONE='+998000000099'
export PORT=38127 BOT_TOKEN='qa-only-telegram-signed-fixture'
node scripts/seed-qa.js
node server/index.js > .runtime/mobile.log 2>&1 &
maxfun_server_pid=$!
trap 'kill "$maxfun_server_pid" 2>/dev/null || true' EXIT
for attempt in {1..30}; do
  if curl -fsS http://127.0.0.1:38127/ready >/dev/null 2>&1; then break; fi
  sleep 1
done
python scripts/mobile.py
