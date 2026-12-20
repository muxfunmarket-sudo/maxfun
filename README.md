# MAXFUN
A local development checkpoint for the Oltiariq market. See [implementation status](IMPLEMENTATION_STATUS.md) before using this project. Uzbek owner instructions start in [START_UZ](docs/START_UZ.md).

## Development
Use Node 24. Run `npm ci`, `npm run build`, then `npm start`. Open `http://localhost:3000/` for customers and `/business` for the operator. Set OWNER_USERNAME and a unique OWNER_PASSWORD (12–160 characters) for the initial owner account. Remove both after bootstrap. The owner can create or revoke individual staff from Business. Initial inventory is empty. Use the Business CSV importer for synthetic testing.

SQL migrations in database/migrations are applied under a transaction lock on startup. DATABASE_URL enables the node-postgres adapter. Local development without it persists PostgreSQL data through PGlite in .runtime. Production requires DATABASE_URL. Set PUBLIC_BASE_URL to the exact HTTPS origin, PORT to the listener port, and NODE_ENV=production. Secure session cookies require HTTPS in production. Telegram additionally uses BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET. Webhook registration is a separate external action.

## Verification
`npm test` runs isolated database and unit checks. Build first and run `bash scripts/mobile-check.sh` with Python Playwright, Chromium and curl available. MAXFUN_CHROMIUM can identify a local Chromium executable. QA data stays under .runtime. Production deployment and APK signing are pending.

## Routes
The customer browser and Android share /api/v1. GET /products accepts q and offset and returns at most 24 rows. POST /session starts a guest session. POST /auth/telegram accepts initData. POST /checkout/quote accepts items containing id and quantity. POST /orders accepts a UUID key, name, phone, items and reviewed total. GET /orders returns the signed-in session or Telegram customer's history. Staff login, order lists, transitions and CSV preview/commit use /staff/login, /staff/orders, /staff/orders/:id/status and /staff/catalog/import. Staff endpoint payloads are implemented in server/index.js and server/catalog.js. /health checks the process and /ready queries the database.

## Manual CLICK
Configure CLICK_INSTRUCTIONS, RECEIPT_REGION and RECEIPT_BUCKET to enable the option. RECEIPT_ENDPOINT selects an S3-compatible endpoint. Use HTTPS and the AWS SDK credential chain for the store's own private bucket. Block public access, restrict the service identity to PutObject/GetObject under receipts/, set encryption and a reviewed retention policy, and verify that anonymous downloads are denied before enabling live payments. Raw private object keys are never published. Uploads are decoded and re-encoded as JPEG before storage. An interrupted transaction after object storage accepts a write may leave an unreferenced private object; reconcile object inventory against private_receipts before cleanup. Live bucket permissions have not been tested.

Guides: [employees](docs/ADMIN_UZ.md) and [manual payments](docs/PAYMENTS_UZ.md). The PR debug build uses a reserved .invalid HTTPS origin and requires no business credentials.
