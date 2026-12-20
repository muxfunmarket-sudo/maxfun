# MAXFUN development status

Current pilot checks and operating limits are in the [Oken Market guide](docs/OKEN_MARKET_REBUILD_UZ.md). See the [phone launch checklist](docs/LAUNCH_CHECK_UZ.md) before enabling live traffic. The table below records the initial December 3 baseline. Later sections describe additional work toward the [full specification](docs/MASTER-SPEC.md).

| Area | Verified and available | Still required |
|---|---|---|
| Storefront | Mobile-first Uzbek/Russian shopping controls, product categories, paginated search, one card per product family, size/price-specific variants, persistent cart, accurate server quote and order history. Cash pickup and checkout across web, Mini App and Android use the same backend. | Full translation coverage, dark mode, detailed product pages and advanced recommendations. |
| Catalog | Existing catalog intentionally archived once without removing historical order references. Staff add real products individually, choose category, camera/gallery image, optional barcode/QR and shared or distinct variant photos. Duplicate names/codes are blocked. CSV import and phone edits remain. Quantity counts are not required for this store. | XLSX import, variable-weight workflows, POS synchronization and an inventory ledger. |
| Database and checkout | PostgreSQL migrations preserve old orders. Indexed order history, staff work queue and event lookups. 100-item quote uses one catalog lookup; standard cash pickup order creation uses six SQL statements. Tests cover archived items, immutable order snapshots, guarded role transitions, repeated requests and bounded CLICK amounts. | Production backups and restore drill; store acceptance QA with real catalog. |
| Business panel | Passwordless Telegram access for individually appointed employees; owner-only appointment/revocation; employee sees/works orders and adds products. Search, phone-sized controls, role boundaries and exclusive claims. | Shift handover, finance exports and advanced reports. |
| Telegram | Existing live webhook, bot shopping/cart/checkout, Mini App authentication, private staff and driver access. New orders are placed on a durable staff alert queue, with retry and recipient deduplication for confirmed sends. | Live staff group and real-device confirmation; durable customer lifecycle notifications. |
| Payments | Cash and private manual CLICK receipt verification. Tests cover synthetic receipts, rejection, replacement, amount matching and authorization. No screenshot is accepted as proof of payment without staff review. | Owner-provided payment terms/private storage, actual transfer trial and any official CLICK API/refund workflow. |
| Taxi | Configurable store location/fee, manual or GPS delivery address, approved drivers, exclusive assignment, opaque QR, and opt-in Telegram live positioning scope. | Owner-supplied settings and real driver trial. Settlement ledger, batching, reassignment, delivery PIN and cash exposure policies remain. |
| Android | Separate customer and Business APK lanes via GitHub Actions; package/version and certificate validation; app bundles frontend and uses HTTPS PostgreSQL backend. Business APK goes only to active staff through their private bot chat. | Stable signing key and real Android device tests before broad release. |
| Growth | Not implemented as a general engine. | Approved promotions, bundles, loyalty, referrals and opt-in marketing. |

Automated QA uses synthetic data and does not create live customer orders, transfer funds, or contact drivers. See [MAXFUN Business](docs/MAXFUN_BUSINESS_UZ.md), [archive notes](docs/CATALOG_ARCHIVE_UZ.md), [delivery](docs/TELEGRAM_DELIVERY_UZ.md), and [APK updates](docs/APK_UPDATE_UZ.md).

## Customer navigation, promotions and taxi payment separation
- Four fixed customer tabs, three interface languages, and system/light/dark preference. Native sign-in retains the trusted Telegram display name and offers optional permissions after login. Customer and Business launcher identities are distinct.
- Owner-created, date-bounded SKU discounts are applied by server catalog and order calculations. Curated collections expose real active products with individual prices. Telegram promotion broadcasts use owner preview/confirmation and explicit recipient consent.
- New taxi checkouts record zero store delivery fee and tell the customer to pay the driver separately. Historic charges are unchanged. Goods paid through manual CLICK may be dispatched only after independent receipt/payment verification. This does not add customer credit or private accounts receivable.
- See [customer and owner guide](docs/MAXFUN_NEXT_UZ.md) for current scope and launch gates.

## Existing product variants (PR #6)
- Authorized product-creation staff can append one option to a saved product family by name or existing code. The variant inherits the category and optionally the shared photo, with independent price, barcode and photo.
- No migration or rewrite of existing products or order items. Duplicate normalized sizes and active barcodes are refused, including concurrent repeated submissions. Maximum eight current options per family.
- Separate photo and scanner controls are available in Uzbek, Russian and English. The mobile check uses isolated synthetic sessions and a file fixture for the camera input, not Android camera hardware. No production or live bot changes.

- A single product can become the first option under its existing card ID. The employee labels the old size and adds a new one. Its original SKU, photo, barcode, base and sale prices, and old order snapshots are preserved. A failed or concurrent conversion does not leave a partial group. No migration is required.

## Staff shift handoff (PR #6)
- Current claimant or owner can explicitly assign an open order to another active Telegram-linked employee from Business. The order remains in the incoming worker's existing Business and staff-bot queues; no extra bot message is sent.
- The server serializes handoff with other order changes, checks the current assignment revision, records an append-only handoff, and retains the prior order, pending substitute, payment, and delivery states. Contact access follows the new claimant; existing owner access and independent CLICK permission are unchanged.
- Additive migration 042 creates only the handoff log and its index. Synthetic repeated application preserved commerce rows. The mobile browser QA uses two synthetic staff identities; live Telegram delivery was not tested.

## CLICK consent boundary during code recovery (PR #6)
- Additive migration 043 blocks the payment-to-receipt transition while a replacement is still pending, even when running the pre-pilot confirm-stock write sequence. Its transaction cannot leave payment instructions, order acceptance or an event half-written.
- An existing receipt in review and ordinary orders are unaffected. Old app error copy and notification workers are not backported; a compatible forward recovery build is needed to resume the pending-order workflow. No live rollback, data restore or deployment was performed.
