# MAXFUN
A local development checkpoint for the Oltiariq market. See [implementation status](IMPLEMENTATION_STATUS.md) before using this project. Uzbek owner instructions start in [START_UZ](docs/START_UZ.md).

## Development
Use Node 24. Run `npm ci`, `npm run build`, then `npm start`. Open `http://localhost:3000/` for customers and `/business` for the operator. Set a randomly generated OPERATOR_KEY in the process environment to enable operator login. Initial inventory is empty. Use the Business CSV importer for synthetic testing.

SQL migrations in database/migrations are applied under a transaction lock on startup. DATABASE_URL enables the node-postgres adapter. Local development without it persists PostgreSQL data through PGlite in .runtime. Production requires DATABASE_URL. Set PUBLIC_BASE_URL to the exact HTTPS origin, PORT to the listener port, and NODE_ENV=production. Secure session cookies require HTTPS in production. Telegram additionally uses BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET. Webhook registration is a separate external action.

## Verification
`npm test` runs isolated database and unit checks. Build first and run `bash scripts/mobile-check.sh` with Python Playwright, Chromium and curl available. MAXFUN_CHROMIUM can identify a local Chromium executable. QA data stays under .runtime. Production deployment and APK signing are pending.

## Routes
The customer browser and Android share /api/v1. GET /products accepts q and offset and returns at most 24 rows. POST /session starts a guest session. POST /auth/telegram accepts initData. POST /checkout/quote accepts items containing id and quantity. POST /orders accepts a UUID key, name, phone, items and reviewed total. GET /orders returns the signed-in session or Telegram customer's history. Staff login, order lists, transitions and CSV preview/commit use /staff/login, /staff/orders, /staff/orders/:id/status and /staff/catalog/import. Staff endpoint payloads are implemented in server/index.js and server/catalog.js. /health checks the process and /ready queries the database.
