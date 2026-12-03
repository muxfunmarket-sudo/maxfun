# MAXFUN implementation status
Development checkpoint, 3 December 2026. Full intended scope is in docs/MASTER-SPEC.md. The app accepts cash pickup orders in an isolated test environment. The manual CLICK flow is tested with synthetic receipts. Live processing and delivery remain incomplete.

| Module | Status | Evidence and remaining work |
|---|---|---|
| Foundation and database | Tested | Express, pg and persistent development PGlite. SQL migrations 001 and 002 cover catalog, sessions, orders, line items, events and Telegram identities. Migration and concurrent order path also exercised on a local standalone PostgreSQL instance before Telegram migration 002. |
| Storefront | Tested in part | React/TypeScript. Uzbek/Russian shopping controls, server search, 24-item pagination, persistent cart, server quote, cash pickup, history. Product details, configurable home sections, full localization, individualized profiles, and dark mode remain. |
| Catalog and inventory | Tested in part | 3,001 synthetic products in API integration suite. Mobile CSV file selection, preview, insert and storefront search verified. Import validates integer price and stock, bilingual names and unique SKU, rolls back on conflicts. XLSX, updates, weighed items, categories, aliases, inventory ledger and images remain. |
| Checkout | Tested in part | Server computes integer totals and reserves inventory under row locks. Cancellation restores stock. Integration scenario covers contention, idempotent replay, status guards, customer isolation and restart. Delivery addresses, zones, scheduled orders, changes and verified phone accounts remain. |
| Business | Tested in part | Mobile staff login, order list and transitions, and catalog import. Named owner/operator/cashier/catalog roles, scrypt password storage, per-request role checks, owner-confirmed account creation and revocation are implemented. Shifts and financial reporting remain. |
| Telegram | Live verification pending | Telegraf /start opens the shop and /orders reads linked history; backend validates initData and freshness. Signed synthetic fixtures pass. No webhook registered. Phone ownership, employee and driver bot workflows, durable notifications and real-client auth remain. |
| Manual CLICK | Tested locally | Migration 003, private bounded image uploads, immutable confirmed amount, cashier review, rejection/retry, reference and receipt reuse protection, idempotent financial events and fulfillment gate. Live storage, actual transfers, notifications, partial payments and refunds remain unverified or incomplete. |
| Taxi dispatch | Not started | Configurable delivery quote and approval, driver registration/offers, assignment, confirmation code, cash exposure, ledger, settlement and batching remain. |
| Growth and reporting | Not started | Promotions, bundles, recommendations, favorites, loyalty, referrals, financial exports and analytics remain. |
| Android | Implemented in part; build blocked | Capacitor 8 native project, Gradle wrapper, packaged frontend, HTTPS API configuration, haptics, back and status bar code, and debug APK workflow. Sync passed. Local Gradle distribution download returned network unreachable. Android SDK unavailable. No APK or device test; secure native session persistence, camera, geolocation and release signing remain. |
| Infrastructure | Live verification pending | Dockerfile and Railway health configuration provided. No deployment, service, storage, or backup configured or exercised. |
| Quality and documentation | Tested in part | TypeScript and Vite build passed on Node 24.22.3. Four Node tests passed. Chromium at 360×800 completed customer search, cart, quote, submission, staff acceptance, status after reload, CSV upload and search of imported product. Lint tooling, slow-network performance, full accessibility and security reviews remain. Uzbek instructions cover the current storefront, catalog import and future debug APK workflow. |

## Release gates
Required owner configuration includes store contact and policies, delivery rules, individual staff roles, actual inventory, secure production credentials, and verified payment and driver procedures. No private business or customer data is included. Outstanding acceptance criteria in the master specification remain open.

## Next increment
Implement customer-approved delivery quotations and an owner-approved driver roster. Follow with atomic offer acceptance, assigned-driver-only access, pickup and delivery confirmation, and an idempotent cash ledger and settlement review. Cover simultaneous driver acceptance and duplicate settlement.

Increment 2 verification: six Node tests passed against a fresh standalone PostgreSQL instance, including signed private storage requests to a loopback S3 test endpoint. The 360×800 browser exercised cash and CLICK orders, rejection, replacement, verification and status refresh. PR debug builds now use https://maxfun-ci.invalid for build-only verification.
