# MAXFUN — FULL PRODUCTION DEVELOPMENT MASTER PROMPT

## 1. YOUR ROLE AND PRIMARY MISSION

Act as a senior full-stack software engineer, Android developer, UI/UX designer, database architect, DevOps engineer, QA engineer, security engineer and e-commerce product architect.

Build a complete, production-oriented grocery delivery ecosystem called MAXFUN.

Do not create only a visual prototype, landing page, mockup, or demonstration application.

Build the actual working source code, database migrations, backend APIs, customer application, Telegram bot, Telegram Mini App, administration dashboard, employee management system, taxi delivery system, payment verification system, deployment configuration and Android APK build workflow.

You are responsible for implementing, testing, documenting and integrating the entire project.

Do not silently omit requirements.

Do not replace functional features with placeholder buttons, fake APIs, hardcoded statistics or simulated successful payments.

If an external credential is unavailable, implement the integration properly, document the required environment variable, and clearly report that live verification is pending.

---

## 2. BUSINESS CONTEXT

Brand: MAXFUN

Business type: Existing physical grocery and daily essentials supermarket.

Location: Central area of Oltiariq district, Fergana region, Uzbekistan.

Working hours: 24 hours per day, 7 days per week, including holidays.

Product catalog: More than 3,000 different products.

Employees: Approximately 4–5 employees working different shifts.

The owner has no computer, laptop, local Android Studio or local development environment.

The owner only has an Android smartphone.

All development, repository management, deployment, APK generation, configuration and daily business administration must be possible using an Android smartphone.

Business constraints:

- The business does not currently own delivery vehicles.
- Deliveries will initially be performed by local taxi drivers.
- Many local customers are unfamiliar with online shopping.
- Some customers do not trust online payments.
- The delivery experience must be understandable for elderly and inexperienced users.
- Delivery fees must remain affordable.
- Initial infrastructure budget is extremely limited.
- Railway is the preferred hosting provider.
- GitHub Actions must generate the Android APK.
- The system must support future expansion without requiring a complete rewrite.

Primary business goals:

1. Increase grocery sales.
2. Increase average order value.
3. Build customer trust.
4. Reduce delivery costs.
5. Acquire repeat customers.
6. Automate order management.
7. Prevent payment and cash settlement fraud.
8. Make employee operations simple.
9. Establish a reliable local delivery service.

---

## 3. REQUIRED APPLICATION ECOSYSTEM

Create one integrated system containing:

### A. MAXFUN Android application

Customer-facing Android application.

### B. MAXFUN Telegram Bot

Customer ordering, support, notifications and simplified ordering.

### C. MAXFUN Telegram Mini App

Full grocery shopping experience inside Telegram.

### D. MAXFUN Business

Mobile-first administration and employee dashboard.

### E. MAXFUN Driver

Telegram-based taxi driver interface and delivery management.

### F. MAXFUN Web Store

Browser-accessible customer shopping interface.

All applications must use the same backend, database, products, prices, promotions, customer accounts and order management system.

A product price changed by an administrator must be reflected across every customer channel.

Do not create independent databases for each application.

---

## 4. TECHNOLOGY STACK

Use a maintainable, low-cost architecture.

Backend:

- Node.js 22 LTS or a currently supported compatible LTS version.
- Express.js.
- PostgreSQL.
- SQL migrations.
- Zod or equivalent schema validation.
- Telegraf for Telegram Bot API integration.
- Structured application logging.

Frontend:

- TypeScript.
- React with Vite.
- Lightweight component architecture.
- CSS design tokens.
- Responsive mobile-first layouts.
- React Router.
- TanStack Query or equivalent server-state management.
- Lightweight local cart state.
- Internationalization with Uzbek and Russian translation files.

Android:

- Capacitor.
- Native Android project.
- Android system WebView.
- Native status bar integration.
- Native keyboard integration.
- Native haptic feedback.
- Camera and photo picker integration.
- Geolocation.
- Secure authentication storage.
- Android back navigation.
- APK generation through GitHub Actions.

Hosting:

- Railway backend service.
- Railway PostgreSQL or compatible external PostgreSQL.
- Serve production frontend assets through the backend where practical.
- Telegram webhook mode in production.
- HTTPS.

Image storage:

- Cloudinary or an S3-compatible storage provider.
- Optimized image delivery.
- Private storage for payment receipts.
- Never depend on ephemeral Railway filesystem storage for permanent uploads.

Avoid:

- Unnecessary microservices.
- Kubernetes.
- Paid infrastructure requirements for the initial version.
- Excessively large JavaScript dependencies.
- Redis as a mandatory dependency for the initial release.
- Complicated local development requirements for the owner.

Use a modular monolith.

---

## 5. REPOSITORY STRUCTURE

Create a clean repository similar to:

```text
maxfun/
├── apps/
│   ├── storefront/
│   ├── admin/
│   └── android/
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── middleware/
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── products/
│   │   │   ├── categories/
│   │   │   ├── customers/
│   │   │   ├── orders/
│   │   │   ├── payments/
│   │   │   ├── delivery/
│   │   │   ├── drivers/
│   │   │   ├── employees/
│   │   │   ├── inventory/
│   │   │   ├── promotions/
│   │   │   ├── analytics/
│   │   │   ├── notifications/
│   │   │   └── settings/
│   │   ├── bot/
│   │   ├── database/
│   │   ├── services/
│   │   └── index.ts
│   └── tests/
├── packages/
│   ├── shared/
│   ├── ui/
│   └── translations/
├── database/
│   ├── migrations/
│   └── seeds/
├── scripts/
├── docs/
├── .github/
│   └── workflows/
│       ├── ci.yml
│       ├── android-build.yml
│       └── release.yml
├── .env.example
├── railway.json
├── Dockerfile
├── package.json
├── package-lock.json
├── README.md
├── AGENTS.md
├── IMPLEMENTATION_STATUS.md
└── CHANGELOG.md
```

Adapt this structure only when necessary.

Use npm workspaces or an equivalent simple monorepo approach.

Keep the project manageable through GitHub mobile browser.

Commit dependency lockfiles.

Never commit secrets, customer data, signing keys or production credentials.

---

## 6. BRAND IDENTITY

Brand display name: MAXFUN.

Logo style: Minimalistic, friendly, modern and memorable.

Create an original SVG logo.

Logo concept:

- Lowercase maxfun wordmark.
- Bold rounded typography.
- "max" in dark charcoal.
- "fun" in orange.
- Simple shopping basket or shopping cart symbol.
- Optional small MARKET · 24/7 subtitle.

Do not copy an existing company's logo.

Create:

- Main SVG logo.
- Monochrome logo.
- Dark-background logo.
- Android adaptive icon.
- Android launcher icons.
- Favicon.
- Telegram bot avatar asset.
- Splash screen.
- Social media promotional template.

Uzbek slogan:

"Har kuni. Har soatda. Uyingizgacha."

Russian slogan:

"Каждый день. В любое время. До вашей двери."

---

## 7. DESIGN SYSTEM — FRIENDLY ORANGE

The design must feel warm, trustworthy, modern, premium and approachable.

Avoid generic template appearance.

### Light theme colors

```css
--primary: #FF6B00;
--primary-hover: #E85D00;
--primary-pressed: #CC5200;
--primary-soft: #FFF0E0;
--secondary: #FFCC80;
--background: #FFF8F1;
--surface: #FFFFFF;
--surface-secondary: #FFF4E8;
--text-primary: #28221E;
--text-secondary: #756A62;
--text-muted: #82766D;
--border: #EEE4DA;
--success: #16A34A;
--success-soft: #DCFCE7;
--warning: #B45309;
--error: #DC2626;
--info: #2563EB;
```

### Dark theme colors

```css
--primary: #FF8126;
--background: #141210;
--surface: #201C19;
--surface-secondary: #2B2520;
--text-primary: #FFF8F1;
--text-secondary: #BDB1A6;
--border: #3B322B;
--success: #4ADE80;
--error: #F87171;
```

Use accessible foreground colors on orange backgrounds. Do not assume white text on bright orange always meets contrast requirements.

Use system theme detection with a manual light/dark/system setting.

### Typography

Use Manrope or Inter with appropriate Cyrillic and Latin support.

Self-host optimized fonts when licensing permits.

Typography scale:

- Display: 32px, weight 800.
- Page title: 26px, weight 750.
- Section title: 20px, weight 700.
- Product title: 14px, weight 600.
- Product price: 18px, weight 800.
- Body: 15–16px.
- Secondary text: 13–14px.
- Small metadata: minimum 12px.

### Spacing

Use a consistent spacing system:

4, 8, 12, 16, 20, 24, 32 and 40px.

### Corners

- Small controls: 10px.
- Input fields: 14px.
- Product cards: 18px.
- Promotional banners: 22px.
- Bottom sheets: 28px.
- Floating navigation: 28px.
- Pill controls: fully rounded.

### Buttons

Primary button height: 52–56px.

Minimum interactive touch area: 48×48px.

Use clearly readable labels.

Do not rely only on icons for important customer actions.

Use Lucide icons or a consistent equivalent icon system.

Do not use random emojis as the main application icon system.

### Shadows

Use subtle warm shadows.

Avoid excessive gradients, glass effects, visual noise or strong black shadows.

---

## 8. ANIMATION AND INTERACTION REQUIREMENTS

The application must feel smooth and responsive on budget Android phones.

Implement:

- Button press scaling around 0.97.
- Press feedback duration around 100–150ms.
- Page transitions around 180–250ms.
- Bottom sheet opening around 250–320ms.
- Animated quantity selectors.
- Smooth cart counter updates.
- Product-to-cart animation where performance allows.
- Animated success checkmark.
- Skeleton loading.
- Lightweight shimmer.
- Smooth category selection.
- Animated progress bar for delivery promotions.
- Expandable order details.
- Smooth accordion sections.
- Native haptic feedback on supported devices.
- Pull-to-refresh where appropriate.
- Smooth keyboard opening and closing.
- Correct keyboard avoidance.
- Native Android back button handling.
- Safe-area and system navigation insets.

Use transform and opacity animations where possible.

Avoid layout thrashing.

Do not animate thousands of product cards simultaneously.

Respect prefers-reduced-motion.

Do not delay essential shopping actions for decorative animations.

Provide static fallbacks for low-performance devices.

---

## 9. INTERNATIONALIZATION

Support two complete languages:

- Uzbek Latin: uz
- Russian: ru

Default language: Uzbek.

Provide a language selector on onboarding and settings.

Persist the selected language.

Translate:

- All navigation labels.
- Buttons.
- Validation messages.
- Checkout.
- Product categories.
- Order statuses.
- Payment instructions.
- Telegram bot messages.
- Admin dashboard.
- Driver interface.
- Notifications.
- Error messages.
- Empty states.

Do not hardcode user-facing text throughout components.

Use centralized translation files.

Products and categories must support Uzbek and Russian names and descriptions.

Allow fallback to Uzbek if a Russian product translation is unavailable.

Currency: UZS.

Display example:

125 000 so‘m

Russian:

125 000 сум

Timezone: Asia/Tashkent.

Store timestamps consistently in UTC and display them in the business timezone.

---

## 10. CUSTOMER AUTHENTICATION

Support:

### Telegram Mini App

Authenticate through Telegram initData.

Validate initData cryptographically on the backend.

Check authentication freshness.

Never trust initDataUnsafe as authentication.

### Android and web

Allow customers to browse without registration.

Allow phone-based registration at checkout.

Implement a secure verification mechanism.

Prefer Telegram-assisted phone verification when available to avoid mandatory SMS costs.

Do not pretend that an unverified phone number is verified.

Provide an optional SMS provider adapter for future use.

### Customer profile

Store:

- Name.
- Phone number.
- Verified phone status.
- Telegram ID where linked.
- Language.
- Saved addresses.
- Notification preferences.
- Order history.
- Favorite products.
- Loyalty balance.

Allow secure account linking across Telegram and Android.

Never merge accounts based solely on an unverified phone number.

---

## 11. CUSTOMER ONBOARDING

Create a short, skippable onboarding experience.

Screen 1:

"MAXFUN — 24 soat xizmatda"

Explain that customers can order groceries anytime.

Screen 2:

"Uyingizgacha yetkazamiz"

Explain local delivery.

Screen 3:

"Oson va ishonchli to‘lov"

Explain cash and CLICK payment.

Screen 4:

Language selection.

Allow customers to skip onboarding and browse immediately.

Do not force registration before viewing products.

---

## 12. CUSTOMER HOME SCREEN

Build the home screen in this exact general order:

1. Status bar and safe area.
2. MAXFUN logo.
3. 24/7 open indicator.
4. Delivery address selector.
5. Search bar.
6. Promotional banner carousel.
7. Quick categories.
8. Today's discounts.
9. Popular products.
10. Recommended products.
11. Shopping bundles.
12. New products.
13. Recently viewed products.
14. Customer support entry.
15. Floating cart summary when the cart contains products.
16. Bottom navigation.

Example Uzbek text:

"Bugun nima xarid qilamiz?"

"Mahsulot qidirish..."

"Bugungi aksiyalar"

"Eng ko‘p sotiladiganlar"

"Siz uchun tavsiyalar"

"24/7 xizmatdamiz"

The home screen must not download the entire catalog.

Use paginated and independently loaded product sections.

Allow administrators to configure the visibility and order of promotional sections.

---

## 13. BOTTOM NAVIGATION

Create a premium rounded bottom navigation bar.

Five tabs:

1. Bosh sahifa / Главная
2. Katalog / Каталог
3. Aksiyalar / Акции
4. Savat / Корзина
5. Profil / Профиль

Requirements:

- Active icon with orange accent.
- Subtle active background.
- Animated selection.
- Cart quantity counter.
- Correct safe-area spacing.
- No content hidden behind navigation.
- Preserve scroll position where appropriate.
- Hide or reposition navigation appropriately when the keyboard opens.
- Prevent duplicate navigation stacks.

---

## 14. PRODUCT CATALOG — 3,000+ PRODUCTS

The catalog must be designed for thousands of products from day one.

Support categories and subcategories.

Initial categories:

- Non va un mahsulotlari.
- Sut mahsulotlari.
- Tuxum.
- Go‘sht va kolbasa.
- Meva va sabzavotlar.
- Ichimliklar.
- Choy va qahva.
- Shirinliklar.
- Makaron va yormalar.
- Yog‘ va souslar.
- Konservalar.
- Muzlatilgan mahsulotlar.
- Bolalar mahsulotlari.
- Shaxsiy gigiyena.
- Uy-ro‘zg‘or buyumlari.
- Tozalash vositalari.
- Boshqa kundalik mahsulotlar.

Categories must be editable from the admin panel.

Each product supports:

- Unique ID.
- SKU.
- Barcode.
- Uzbek name.
- Russian name.
- Uzbek description.
- Russian description.
- Category.
- Subcategory.
- Brand.
- Product images.
- Purchase cost.
- Retail price.
- Promotional price.
- Unit type.
- Package size.
- Stock quantity.
- Availability.
- Minimum order quantity.
- Quantity increment.
- Featured status.
- Related products.
- Created and updated timestamps.

Support units:

- Piece.
- Kilogram.
- Gram.
- Liter.
- Milliliter.
- Package.
- Box.

Support fractional quantities for weighed products.

Use integer minor-unit money representation and appropriate decimal quantity representation.

For variable-weight products, show estimated prices and require confirmation of the final measured quantity before payment.

Do not use floating-point arithmetic for financial calculations.

---

## 15. PRODUCT CARD DESIGN

Use a two-column product grid on typical Android phones.

Each card contains:

- Optimized product image.
- Discount badge when applicable.
- Favorite icon.
- Product name.
- Package size.
- Current price.
- Previous price when a real discount exists.
- Availability indicator.
- Add-to-cart button.

After adding:

Replace the button with an animated minus, quantity and plus control.

Do not allow quantities above available stock.

Use consistent image aspect ratios.

Use image placeholders when a real image is missing.

Do not generate fake product photographs for actual inventory.

---

## 16. SEARCH AND FILTERING

Implement server-side search optimized for 3,000+ products.

Search by:

- Product name.
- Russian name.
- Uzbek name.
- Brand.
- Barcode.
- SKU.
- Category.
- Common alternative spellings.

Normalize Uzbek apostrophes and common spelling variants.

Support Cyrillic and Latin search aliases.

Use PostgreSQL indexes and pg_trgm where available.

Provide a fallback indexed search strategy.

Features:

- Search suggestions.
- Recent searches.
- Popular searches.
- Debounced input around 250ms.
- Category filters.
- Price range.
- Discount filter.
- In-stock filter.
- Sort by popularity.
- Sort by price.
- Sort by newest.

Use pagination or cursor-based loading.

Default product page size: approximately 24.

Avoid loading 3,000 products into browser memory.

---

## 17. PRODUCT DETAILS

Product details screen:

- Large image gallery.
- Product name.
- Brand.
- Size or weight.
- Price.
- Discount.
- Availability.
- Quantity selector.
- Product description.
- Related products.
- Frequently purchased together.
- Add-to-cart button fixed near the bottom.

Allow image zoom.

Show ingredient, allergen or expiration information only when accurate data is available.

Do not invent product specifications.

---

## 18. CART SYSTEM

Implement a persistent shopping cart.

Cart must support:

- Add product.
- Remove product.
- Change quantity.
- Clear cart with confirmation.
- Restore cart after application restart.
- Synchronize authenticated customer carts.
- Validate prices and stock before checkout.
- Display price changes.
- Display unavailable products.
- Apply promotion codes.
- Calculate delivery fees.
- Calculate discounts.
- Show final total.

The server is authoritative for all prices and totals.

Cart screen order:

1. Cart items.
2. Related product suggestions.
3. Promotion code.
4. Free-delivery progress if eligible.
5. Product subtotal.
6. Discount.
7. Delivery fee.
8. Final total.
9. Checkout button.

Never add suggested products automatically.

Never hide mandatory charges.

---

## 19. CHECKOUT FLOW

Make checkout understandable for first-time online shoppers.

Step 1: Customer information.

- Name.
- Phone number.

Step 2: Delivery address.

- GPS location.
- Map link or map selection.
- Mahalla.
- Street.
- House number.
- Landmark.
- Additional delivery instructions.

GPS must be optional.

Allow manual address entry.

Step 3: Delivery type.

- Express delivery.
- Scheduled economical delivery.
- Store pickup.

Step 4: Payment method.

- Cash on delivery.
- CLICK manual payment.
- Future official online payment integration.

Step 5: Product replacement preference.

- Call me before replacing.
- Do not replace.
- Allow an equivalent replacement only after explicit price and product approval.

Step 6: Review order.

Show all products, quantities, prices, delivery fee and final total.

Step 7: Submit order.

Use idempotency keys to prevent duplicate orders caused by repeated taps or network retries.

Do not claim successful submission until the server confirms it.

---

## 20. DELIVERY PRICING

The owner must configure delivery zones and prices from the admin panel.

Provide example configuration only:

- Zone A: 0–2 km, 5,000 UZS.
- Zone B: 2–4 km, 8,000 UZS.
- Zone C: 4–6 km, 12,000 UZS.
- Beyond configured area: manual operator quotation.

These are sample values, not verified local taxi prices.

Do not hardcode them into business logic.

Support:

- Minimum order amount.
- Distance-based zones.
- Mahalla-based zones.
- Night delivery surcharge.
- Free delivery thresholds.
- Scheduled delivery discount.
- Express delivery.
- Manual delivery quotation.
- Store pickup.
- Maximum delivery radius.
- Temporary delivery unavailability.

Straight-line GPS distance is only an estimate.

Do not misrepresent straight-line distance as actual road distance.

Allow operators to correct delivery pricing before final customer confirmation.

Any increase after checkout requires customer approval.

---

## 21. TAXI DELIVERY MANAGEMENT

Create a driver registration and approval system.

Driver fields:

- Name.
- Phone.
- Telegram ID.
- Vehicle information.
- Active status.
- Availability.
- Maximum allowed cash exposure.
- Current assigned deliveries.
- Outstanding cash balance.

Drivers must be approved by the owner.

Delivery workflow:

1. Employee prepares order.
2. Employee requests taxi.
3. Available drivers receive a limited delivery offer.
4. Driver accepts.
5. Backend atomically assigns delivery.
6. Assigned driver receives customer details.
7. Driver confirms pickup.
8. Driver marks order as on the way.
9. Driver delivers order.
10. Customer provides delivery confirmation code where applicable.
11. Driver records cash collected.
12. Employee verifies settlement.
13. Delivery is closed.

Do not expose customer names, phone numbers or exact addresses to unassigned drivers.

Driver message includes:

- Order number.
- Customer name.
- Customer phone.
- GPS location.
- Landmark.
- Amount to collect.
- Driver fee.
- Amount to return to store.
- Navigation button.
- Call customer button.
- Pickup confirmation button.
- Delivered button.
- Report problem button.

Prevent two drivers from accepting the same delivery.

Support delivery reassignment.

Support failed delivery and customer unavailable workflows.

Record all status changes.

---

## 22. DELIVERY BATCHING

Reduce delivery costs by combining compatible orders.

Provide an operator interface showing:

- Orders by delivery zone.
- Ready orders.
- Scheduled delivery windows.
- Nearby destinations.
- Estimated driver fees.
- Batch assignment.

Allow an operator to assign multiple compatible orders to one driver.

Do not automatically promise delivery times without sufficient data.

Do not combine orders when doing so would compromise food safety, product quality or agreed delivery windows.

Keep each customer's payment and order accounting separate.

---

## 23. CASH ON DELIVERY AND DRIVER SETTLEMENT

Implement a proper cash settlement ledger.

Example:

Product subtotal: 120,000 UZS.

Customer delivery fee: 8,000 UZS.

Customer total: 128,000 UZS.

Driver compensation: 8,000 UZS.

Amount owed to MAXFUN: 120,000 UZS.

Support situations where:

- Driver compensation differs from the customer delivery fee.
- Store subsidizes delivery.
- Customer has prepaid.
- Driver receives compensation from the store.
- Driver returns only part of the cash.
- Driver has multiple orders.
- Order is returned.
- Cash collection fails.

Use separate financial records for:

- Customer payment.
- Driver compensation.
- Driver cash collection.
- Driver settlement.
- Store subsidy.
- Refund.
- Outstanding balance.

Do not treat a delivered order as financially settled automatically.

Only authorized employees can confirm money received from a driver.

Use immutable financial ledger entries and reversal entries instead of silently editing financial history.

Show daily and historical driver balances.

Allow configurable cash exposure limits.

---

## 24. CLICK MANUAL PAYMENT

Implement a complete manual payment verification flow.

Do not claim official CLICK integration unless it is actually configured and tested.

Workflow:

1. Customer creates order and selects CLICK.
2. Employee confirms stock and final price.
3. Customer receives approved payment instructions.
4. Customer transfers the required amount.
5. Customer uploads payment receipt.
6. Receipt is attached to the correct order.
7. Employee receives a notification.
8. Employee checks the actual incoming transaction.
9. Employee approves or rejects payment.
10. Customer receives confirmation.
11. Order can proceed to delivery.

Receipt upload:

- Camera.
- Gallery.
- JPEG.
- PNG.
- WebP.
- PDF if safely supported.
- Configurable upload size limit.
- Upload progress.
- Retry on failure.
- Receipt preview.
- Replacement after rejection.

Payment states:

- Unpaid.
- Awaiting payment.
- Receipt uploaded.
- Under review.
- Verified.
- Rejected.
- Refunded.
- Partially refunded.

Require an employee to verify actual received funds.

A screenshot alone must never automatically approve a payment.

Prevent duplicate receipt and transaction reference reuse where detectable.

Store receipt files privately.

Send only authorized employees receipt access or a protected link.

Never publish receipt URLs publicly.

Payment instructions must be configurable by the owner.

Use legally appropriate business payment arrangements and document required local compliance.

---

## 25. FUTURE OFFICIAL CLICK INTEGRATION

Create a payment provider interface.

Implement a manual payment provider initially.

Prepare a separate official CLICK provider module.

The official integration must remain disabled until:

- Merchant account is approved.
- Real credentials are provided.
- Official current API documentation is reviewed.
- Callback signature validation is implemented.
- Payment amount and order matching are tested.
- Idempotency is tested.
- Refund and reconciliation behavior is verified.

Never invent API credentials, merchant IDs or callback signatures.

---

## 26. ORDER MANAGEMENT

Use separate order, payment, fulfillment and settlement states.

Order states include:

- New.
- Awaiting confirmation.
- Awaiting customer approval.
- Confirmed.
- Preparing.
- Ready.
- Driver assigned.
- Picked up.
- On the way.
- Delivered.
- Cancelled.
- Failed delivery.
- Returned.

Enforce allowed state transitions on the server.

Maintain an order event timeline.

Each order must have:

- Human-readable order number.
- Internal unique ID.
- Customer information.
- Address snapshot.
- Product snapshots.
- Price snapshots.
- Discounts.
- Delivery fee.
- Payment method.
- Payment state.
- Assigned employee.
- Assigned driver.
- Source channel.
- Notes.
- Timestamps.
- Status history.

Historical orders must not change when product prices or names are updated.

Support customer cancellation according to configurable business rules.

Support partial fulfillment, approved substitutions and refunds.

---

## 27. CUSTOMER ORDER TRACKING

Create an order tracking screen.

Display a timeline:

1. Buyurtma qabul qilindi.
2. Buyurtma tasdiqlandi.
3. Mahsulotlar tayyorlanmoqda.
4. Taxi tayinlandi.
5. Buyurtma yo‘lda.
6. Yetkazib berildi.

Show payment status separately.

Show customer support button.

Show driver contact only when assigned and permitted.

Do not display fake live GPS tracking.

If real driver tracking is not implemented, display accurate status updates instead.

Allow customers to reorder previous orders.

Revalidate current prices and availability when reordering.

---

## 28. TELEGRAM CUSTOMER BOT

Use Telegraf.

Commands:

- /start
- /shop
- /orders
- /offers
- /help
- /language

Main keyboard:

- Onlayn do‘kon.
- Bugungi aksiyalar.
- Buyurtmalarim.
- Oddiy buyurtma.
- Dastavka narxlari.
- Bonuslarim.
- Operator bilan aloqa.
- Tilni o‘zgartirish.

The online store button opens the Telegram Mini App.

Support simple ordering for customers who cannot use the Mini App.

Simple order workflow:

- Customer sends a text shopping list.
- Customer can send a voice message.
- Employee receives the request.
- Employee creates a draft order.
- Customer reviews and confirms the final products and price.
- Normal checkout and payment flow continues.

Do not require paid AI transcription.

Voice messages can be forwarded securely to an authorized operator.

Bot notifications:

- Order received.
- Order confirmed.
- Payment requested.
- Receipt received.
- Payment verified.
- Payment rejected.
- Order preparing.
- Driver assigned.
- Order on the way.
- Order delivered.
- Order cancelled.

Respect customer marketing notification preferences.

Transactional notifications must remain separate from advertising.

---

## 29. TELEGRAM MINI APP

Implement the full storefront inside Telegram.

Requirements:

- Telegram WebApp SDK integration.
- Secure initData authentication.
- Telegram theme awareness.
- Safe-area support.
- BackButton integration.
- MainButton integration when useful.
- HapticFeedback integration.
- Telegram viewport handling.
- Correct keyboard behavior.
- Contact request where supported.
- Location access where supported.
- Browser fallbacks.

Use the same frontend components as the Android and web storefront.

Do not maintain three independent copies of the entire frontend.

Test behavior both inside and outside Telegram.

---

## 30. ADMIN PANEL — MAXFUN BUSINESS

Build a mobile-first administration dashboard.

The owner must be able to operate everything from an Android phone.

Navigation:

- Dashboard.
- Orders.
- Products.
- Categories.
- Inventory.
- Promotions.
- Customers.
- Drivers.
- Employees.
- Payments.
- Finance.
- Notifications.
- Settings.

On phones, use a compact bottom navigation for primary actions and a drawer for secondary sections.

On larger screens, support a sidebar.

### Dashboard

Show real database-derived statistics:

- Today's revenue.
- Today's orders.
- Active orders.
- Pending payments.
- Average order value.
- Gross profit.
- Delivery expenses.
- Discounts.
- Refunds.
- Driver outstanding balances.
- Low-stock products.
- Sales by channel.
- Sales by category.
- Hourly order volume.
- Daily, weekly and monthly charts.

Never display fake financial data in production.

If purchase costs are missing, label profit metrics as incomplete.

Do not label gross profit as net profit.

---

## 31. EMPLOYEE ORDER DASHBOARD

Create a fast operational interface.

New orders must appear without requiring a full page reload.

Use efficient polling or Server-Sent Events with reconnect behavior.

New order cards show:

- Order number.
- Customer.
- Time.
- Item count.
- Total.
- Payment status.
- Delivery type.
- Assigned employee.
- Priority or overdue status.

Actions:

- Accept order.
- Contact customer.
- Edit draft.
- Confirm stock.
- Request customer approval.
- Verify payment.
- Start preparing.
- Mark ready.
- Assign taxi.
- Cancel with reason.

When one employee accepts an order, prevent conflicting assignment.

Use database transactions and atomic updates.

Allow authorized shift handover.

Maintain employee activity logs.

Send new order notifications to approved employee Telegram accounts or a restricted staff group.

Do not rely only on browser sound notifications.

---

## 32. EMPLOYEE ROLES AND PERMISSIONS

Implement role-based access control.

Roles:

### Owner

Full access.

### Administrator

Products, categories, inventory, promotions and authorized operational functions.

### Operator

Orders, customer communication and permitted payment verification.

### Picker

Product preparation and stock confirmation.

### Driver

Only assigned delivery information and permitted driver actions.

Support granular permissions.

Examples:

- product.create
- product.update
- product.delete
- order.accept
- order.cancel
- payment.verify
- driver.assign
- settlement.confirm
- finance.view
- employee.manage
- settings.manage

Enforce permissions on the backend.

Do not rely on hiding frontend buttons.

Provide secure employee invitations.

Allow immediate account revocation.

Maintain audit history.

Never create a shared administrator password for all employees.

---

## 33. PRODUCT MANAGEMENT

Design the product editor for phone use.

Support:

- Camera capture.
- Gallery upload.
- Image crop.
- Image compression.
- Product names in two languages.
- Barcode scanning.
- Category selection.
- Purchase cost.
- Retail price.
- Promotional price.
- Stock quantity.
- Unit selection.
- Availability toggle.
- Save as draft.
- Duplicate existing product.
- Quick price editing.
- Bulk availability editing.
- Bulk category editing.
- Bulk price updates.

Provide confirmation before destructive actions.

Use soft deletion where historical records depend on products.

Support barcode scanning through Android camera or browser capabilities.

Provide manual barcode entry as fallback.

---

## 34. BULK PRODUCT IMPORT

This is mandatory because the store has more than 3,000 products.

Implement:

- CSV import.
- XLSX import.
- Downloadable product template.
- File preview.
- Column mapping.
- Row validation.
- Duplicate SKU detection.
- Duplicate barcode detection.
- Create-only mode.
- Update-existing mode.
- Upsert mode.
- Import progress.
- Error report.
- Import history.

Example columns:

```text
sku
barcode
name_uz
name_ru
category
subcategory
brand
cost_price
retail_price
sale_price
stock_quantity
unit
package_size
image_url
is_active
```

Process imports in safe batches.

Do not block the server for a large import.

Allow interrupted import recovery where practical.

Validate uploaded files.

Reject dangerous formulas or unsafe content.

Protect CSV exports against spreadsheet formula injection.

Allow exporting the complete catalog.

Support bulk product image linking by SKU or barcode.

Do not require manually adding 3,000 products one by one.

---

## 35. INVENTORY MANAGEMENT

Support two inventory modes:

### Simple availability mode

Employees manually mark products as available or unavailable.

Useful before the physical store's stock system is integrated.

### Tracked inventory mode

Maintain actual stock quantities and stock movements.

Support:

- Stock intake.
- Stock correction.
- Online order reservation.
- Reservation release.
- Order fulfillment.
- Damaged product write-off.
- Returns.
- Manual offline store sales adjustment.
- Low-stock threshold.

Use transactional stock reservations to prevent overselling.

Do not assume online stock is perfectly accurate when offline cashier sales are not synchronized.

Require employee stock confirmation when needed.

Support future POS integration without requiring it for initial launch.

---

## 36. PROMOTIONS AND SALES ENGINE

Implement configurable marketing tools.

Promotion types:

- Percentage discount.
- Fixed amount discount.
- Product discount.
- Category discount.
- Buy X get Y.
- Bundle price.
- Free delivery.
- First order discount.
- Promo code.
- Minimum cart discount.
- Scheduled promotion.
- Night promotion.

Each promotion includes:

- Name in both languages.
- Description.
- Start date.
- End date.
- Eligible products.
- Eligible categories.
- Minimum order amount.
- Maximum discount.
- Usage limit.
- Per-customer limit.
- Delivery zone restrictions.
- Active status.
- Priority.
- Stacking rules.

All promotion calculations must run on the server.

Prevent conflicting or excessive discounts.

Do not show expired promotions.

Do not display fake previous prices.

---

## 37. AVERAGE ORDER VALUE OPTIMIZATION

Implement ethical sales recommendations.

Examples:

Customer adds tea:

Recommend sugar, cookies or sweets.

Customer adds sausage:

Recommend bread, cheese or sauce.

Customer adds pasta:

Recommend oil or tomato sauce.

Create administrator-managed product relationships.

Support:

- Frequently purchased together.
- Related products.
- Popular products.
- Recently viewed.
- Repeat purchases.
- Cart recommendations.
- Bundle recommendations.
- Free delivery progress.

Example:

"Yana 25 000 so‘mlik mahsulot xarid qilsangiz, dastavka bepul!"

Show this only when the customer is actually eligible.

Do not silently add items.

Do not create fake scarcity or fake countdowns.

Do not recommend unavailable products.

Initially use rule-based recommendations rather than expensive AI services.

---

## 38. SHOPPING BUNDLES

Allow administrators to create bundles.

Examples:

- Nonushta to‘plami.
- Osh uchun to‘plam.
- Oilaviy xarid.
- Mehmon kutish.
- Choy uchun to‘plam.
- Uy tozalash to‘plami.

Bundle fields:

- Name.
- Image.
- Description.
- Included products.
- Required quantities.
- Original combined price.
- Bundle price.
- Availability.
- Promotion schedule.

Calculate bundle availability from component stock.

Allow customers to review bundle contents before purchase.

---

## 39. LOYALTY AND REFERRALS

Implement a configurable loyalty module.

Features:

- Points earned from completed eligible orders.
- Points redemption.
- Referral codes.
- First-order reward.
- Customer levels.
- Reward history.
- Expiration rules.

Use an auditable loyalty ledger.

Do not award points for cancelled or refunded orders.

Prevent self-referral and repeated reward abuse.

Allow the owner to disable loyalty entirely.

Keep loyalty disabled until the owner configures financially sustainable rules.

---

## 40. CUSTOMER TRUST FEATURES

Display:

- Real physical store name.
- Store location.
- Store phone number.
- 24/7 operating hours.
- Actual product photos.
- Clear delivery fees.
- Clear payment instructions.
- Order history.
- Support contact.
- Return and cancellation policies.
- Privacy policy.
- Terms of service.

Provide a simple "How to order" guide in Uzbek and Russian.

Allow customers to contact an operator without completing registration.

Support store pickup.

Create a printable QR code linking to the Telegram bot or web store.

Do not publish unconfirmed store addresses or phone numbers.

Make these configurable by the owner.

---

## 41. FINANCE AND REPORTING

Implement financial reporting based on actual records.

Track:

- Product sales.
- Product cost snapshots.
- Gross profit.
- Discounts.
- Delivery revenue.
- Driver compensation.
- Delivery subsidies.
- Packaging expenses.
- Payment fees.
- Refunds.
- Additional expenses.
- Outstanding driver balances.

Calculate:

Gross profit = product revenue minus product cost.

Delivery contribution = delivery revenue minus delivery compensation.

Operating contribution = gross profit plus delivery contribution minus recorded operating expenses.

Clearly distinguish incomplete cost data.

Do not claim exact net profit when taxes or other expenses are missing.

Reports:

- Daily.
- Weekly.
- Monthly.
- Custom date range.
- Product profitability.
- Category profitability.
- Employee activity.
- Driver settlement.
- Payment reconciliation.

Support CSV and XLSX exports.

---

## 42. DATABASE REQUIREMENTS

Create normalized PostgreSQL migrations.

Required tables or equivalent normalized structures:

- users
- customer_profiles
- customer_addresses
- auth_sessions
- verification_tokens
- employees
- roles
- permissions
- role_permissions
- employee_roles
- drivers
- driver_availability
- categories
- products
- product_images
- product_translations
- product_search_aliases
- product_relationships
- inventory
- stock_movements
- stock_reservations
- carts
- cart_items
- orders
- order_items
- order_events
- order_change_requests
- payments
- payment_receipts
- payment_events
- refunds
- delivery_zones
- deliveries
- delivery_batches
- delivery_batch_items
- driver_ledger
- driver_settlements
- promotions
- promotion_rules
- promotion_usages
- promo_codes
- bundles
- bundle_items
- favorites
- loyalty_accounts
- loyalty_transactions
- referrals
- notifications
- notification_preferences
- notification_outbox
- banners
- expenses
- import_jobs
- import_errors
- audit_logs
- settings
- idempotency_keys

Use:

- Primary keys.
- Foreign keys.
- Unique constraints.
- Check constraints.
- Appropriate indexes.
- Transactional updates.
- Consistent timestamps.
- Explicit money and quantity types.

Add indexes for product search, categories, order states, order dates, driver assignments and payment review.

Prevent negative inventory and invalid financial amounts.

Use migrations rather than destructive schema recreation.

---

## 43. API DESIGN

Use versioned REST APIs.

Example routes:

```text
/api/v1/auth/telegram
/api/v1/auth/session
/api/v1/auth/logout
/api/v1/products
/api/v1/products/:id
/api/v1/categories
/api/v1/search
/api/v1/promotions
/api/v1/banners
/api/v1/cart
/api/v1/cart/items
/api/v1/checkout/quote
/api/v1/orders
/api/v1/orders/:id
/api/v1/orders/:id/cancel
/api/v1/orders/:id/approve-changes
/api/v1/orders/:id/receipt
/api/v1/customer/profile
/api/v1/customer/addresses
/api/v1/customer/favorites
/api/v1/admin/dashboard
/api/v1/admin/products
/api/v1/admin/products/import
/api/v1/admin/products/export
/api/v1/admin/orders
/api/v1/admin/orders/:id/accept
/api/v1/admin/orders/:id/status
/api/v1/admin/payments
/api/v1/admin/payments/:id/verify
/api/v1/admin/payments/:id/reject
/api/v1/admin/drivers
/api/v1/admin/deliveries
/api/v1/admin/settlements
/api/v1/admin/promotions
/api/v1/admin/employees
/api/v1/admin/finance
/api/v1/admin/settings
/api/v1/driver/deliveries
/api/v1/driver/deliveries/:id/accept
/api/v1/driver/deliveries/:id/status
/api/v1/driver/balance
/api/v1/telegram/webhook
/health
/ready
```

Document actual routes with OpenAPI.

Use consistent success and error response structures.

Validate all request parameters.

Implement pagination limits.

Do not expose internal errors or stack traces to customers.

---

## 44. SECURITY REQUIREMENTS

Implement:

- HTTPS.
- Secure password hashing.
- Secure session management.
- Telegram authentication validation.
- Rate limiting.
- Request validation.
- Parameterized SQL queries.
- XSS protection.
- CSRF protection where cookie authentication requires it.
- Strict CORS configuration.
- Content Security Policy compatible with Telegram embedding.
- Secure upload validation.
- Private receipt access.
- Role-based authorization.
- Object-level authorization.
- Login abuse protection.
- Idempotency.
- Audit logs.
- Secret management.
- Session revocation.
- Secure Android token storage.

Never store passwords in plaintext.

Never trust prices from clients.

Never trust user-provided roles.

Never allow customers to access other customers' orders.

Never allow drivers to access unassigned deliveries.

Never log authentication tokens, private receipts or unnecessary personal information.

Protect customer location and phone data.

Implement data retention and deletion policies.

Require owner confirmation for sensitive financial and employee management actions.

---

## 45. PERFORMANCE REQUIREMENTS

Optimize for budget Android devices and slow mobile internet.

Catalog size: at least 3,000 products.

Use:

- Server-side pagination.
- Database indexes.
- Responsive image sizes.
- WebP or AVIF where supported.
- Lazy image loading.
- Route-level code splitting.
- Cache headers.
- ETags where useful.
- Compressed HTTP responses.
- Efficient SQL queries.
- Debounced search.
- Bounded API payloads.
- Lightweight frontend components.
- Limited animation complexity.

Target:

- Responsive shopping interactions.
- Fast initial content display.
- No unnecessary full-page reloads.
- No excessive background polling.
- No downloading the entire catalog.

Test with at least 3,000 synthetic products in a non-production database.

Test under simulated slow network conditions.

Measure performance rather than inventing benchmark results.

---

## 46. OFFLINE AND NETWORK FAILURE

Support:

- Cached previously viewed product information where appropriate.
- Persistent local cart.
- Offline indicator.
- Retry buttons.
- Network recovery.
- Upload retry.
- Safe request retries.

Do not accept an order offline as if it has reached the server.

Do not display cached stock or prices as guaranteed current information.

Require server confirmation before order placement and payment verification.

---

## 47. NOTIFICATION SYSTEM

Implement a durable notification outbox.

Support:

- Telegram customer notifications.
- Telegram employee notifications.
- Telegram driver notifications.
- In-app notification center.
- Optional Android push notification adapter.

Handle retries and failures.

Prevent duplicate notifications.

Respect marketing opt-outs.

Do not require Firebase or paid push services for the first functional release.

If Android push notifications are not configured, clearly document that background notifications require additional setup.

---

## 48. RAILWAY DEPLOYMENT

Create a complete Railway deployment configuration.

Requirements:

- Production Dockerfile or supported build configuration.
- Single application service where practical.
- PostgreSQL connection.
- Production build scripts.
- Health check endpoint.
- Readiness endpoint.
- Graceful shutdown.
- Database migration command.
- Correct PORT handling.
- HTTPS public URL.
- Telegram webhook registration.
- Persistent external image storage.
- Environment variable validation.
- Structured logs.

Required environment variables may include:

```text
NODE_ENV
PORT
DATABASE_URL
PUBLIC_BASE_URL
SESSION_SECRET
BOT_TOKEN
TELEGRAM_WEBHOOK_SECRET
OWNER_TELEGRAM_ID
STAFF_CHAT_ID
CLOUDINARY_CLOUD_NAME
CLOUDINARY_API_KEY
CLOUDINARY_API_SECRET
STORE_TIMEZONE
```

Add further variables only when required.

Provide `.env.example` with safe placeholders.

Do not commit real secrets.

Do not assume Railway provides permanent free hosting.

Document:

- Current plan verification.
- Trial or credit limitations.
- Database resource usage.
- Possible hosting charges.
- Spending controls where available.
- Backup and migration options.
- What happens if the service stops.

Keep infrastructure resource consumption low.

Do not automatically create paid resources without owner approval.

---

## 49. ANDROID APPLICATION

Application name: MAXFUN.

Suggested application ID:

`uz.maxfun.market`

Allow the owner to confirm the final package identifier before public release.

Implement:

- Native splash screen.
- Adaptive launcher icon.
- Android status bar styling.
- Navigation bar styling.
- Edge-to-edge support.
- Native keyboard handling.
- Back button handling.
- Camera.
- Photo picker.
- Geolocation.
- Haptics.
- Secure token storage.
- External map links.
- Phone dialer links.
- Telegram deep links.
- Network error screen.

Package the compiled frontend assets inside the APK.

Connect to the Railway backend through a configurable HTTPS API base URL.

Do not require a new APK for product or price updates.

Do not use an unrestricted remote WebView with unnecessary JavaScript bridges.

Request permissions only when needed.

Do not request contacts, SMS access or background location without a justified implemented feature.

Support Android 8 or newer where compatible with selected dependencies.

Use current supported target SDK requirements and document actual versions.

---

## 50. GITHUB ACTIONS APK BUILD

Create a workflow named:

"Build MAXFUN Android APK"

Workflow triggers:

- Manual workflow_dispatch.
- Push to relevant branches or release tags as appropriate.

Build steps:

1. Checkout repository.
2. Configure supported Node.js.
3. Install dependencies with npm ci.
4. Run linting.
5. Run type checks.
6. Run tests.
7. Build storefront.
8. Configure API base URL.
9. Sync Capacitor Android project.
10. Configure compatible Java JDK.
11. Configure Android SDK.
12. Run Gradle Wrapper.
13. Generate APK.
14. Upload APK artifact.
15. Publish signed release when signing credentials are configured.

Use compatible versions of Capacitor, Gradle, Android Gradle Plugin and JDK.

Do not guess incompatible version combinations.

Include Gradle Wrapper files.

Use executable permissions correctly.

Provide a debug APK for initial installation testing.

For production:

- Support a persistent release signing keystore.
- Store signing credentials in GitHub Secrets.
- Never commit the keystore.
- Preserve the same signing key for future updates.
- Document secure keystore backup.

APK output naming:

`MAXFUN-v1.0.0.apk`

Use versionName and versionCode correctly.

Do not claim a successful build unless GitHub Actions or an actual build verifies it.

---

## 51. PHONE-ONLY OWNER DOCUMENTATION

Create detailed Uzbek documentation.

Files:

```text
docs/START_UZ.md
docs/RAILWAY_UZ.md
docs/TELEGRAM_BOT_UZ.md
docs/APK_BUILD_UZ.md
docs/ADMIN_UZ.md
docs/PRODUCT_IMPORT_UZ.md
docs/DRIVER_UZ.md
docs/PAYMENTS_UZ.md
docs/BACKUP_UZ.md
docs/TROUBLESHOOTING_UZ.md
```

Explain every owner action step by step.

Include:

- How to create Telegram bot using BotFather.
- How to obtain bot token.
- How to find Telegram user ID safely.
- How to configure Railway.
- How to connect GitHub repository.
- How to add environment variables.
- How to create PostgreSQL.
- How to configure public URL.
- How to configure Telegram Mini App.
- How to run GitHub Actions.
- How to download APK artifact.
- How to install APK on Android.
- How to create employee accounts.
- How to approve drivers.
- How to import products.
- How to upload product images.
- How to change prices.
- How to verify payments.
- How to reconcile driver cash.
- How to restore backups.
- How to troubleshoot common failures.

Do not require terminal commands from the owner.

If terminal commands are necessary, automate them through scripts or GitHub Actions.

---

## 52. BACKUP AND RECOVERY

Implement a backup strategy.

Support:

- PostgreSQL backups.
- Secure backup storage.
- Product catalog export.
- Financial report export.
- Restore documentation.
- Migration rollback planning.

Never store production customer data in a public GitHub repository.

Do not claim backups are operational until the required storage and schedule are configured.

Test restoration in a separate environment.

---

## 53. TESTING REQUIREMENTS

Implement automated tests.

Unit tests:

- Money calculations.
- Promotion calculations.
- Delivery fees.
- Order transitions.
- Driver settlement.
- Permission checks.
- Stock reservations.
- Quantity validation.

Integration tests:

- Customer authentication.
- Telegram authentication validation.
- Product CRUD.
- Product import.
- Cart checkout.
- Order creation.
- Payment receipt upload.
- Payment verification.
- Driver assignment.
- Cash settlement.
- Inventory reservation.
- Refunds.
- Admin permissions.

End-to-end tests:

- Customer browses products.
- Customer searches catalog.
- Customer adds items.
- Customer places cash order.
- Employee accepts order.
- Driver accepts delivery.
- Driver delivers order.
- Employee confirms settlement.
- Customer places CLICK order.
- Customer uploads receipt.
- Employee verifies actual payment manually.
- Customer receives order status.

Concurrency tests:

- Two employees accept one order.
- Two drivers accept one delivery.
- Multiple customers purchase the last available product.
- Repeated checkout requests.
- Duplicate payment verification.
- Duplicate settlement confirmation.

Security tests:

- Unauthorized admin access.
- Access to another customer's order.
- Driver accessing unassigned delivery.
- Invalid Telegram authentication.
- Manipulated product prices.
- Malicious upload.
- Invalid state transitions.

Run CI on every relevant code change.

---

## 54. REQUIRED ACCEPTANCE CRITERIA

The project is not considered complete until:

- Backend starts successfully.
- Database migrations run successfully.
- Product catalog supports 3,000+ products.
- Product import works.
- Search works.
- Customer cart works.
- Checkout works.
- Orders persist in PostgreSQL.
- Employee dashboard receives orders.
- Employee roles are enforced.
- Driver assignment works.
- Driver settlement calculations work.
- Manual CLICK receipt upload works.
- Payment approval requires authorized verification.
- Telegram bot is implemented.
- Telegram Mini App authentication is implemented.
- Uzbek and Russian translations are complete.
- Admin panel works on mobile.
- Android build workflow exists and is tested where possible.
- No essential buttons are nonfunctional.
- No fake production statistics exist.
- Security tests pass.
- Deployment instructions are complete.

External live integrations must be explicitly marked as pending when credentials or account access are unavailable.

---

## 55. DEVELOPMENT PHASES

Implement in the following order.

### Phase 1 — Foundation

- Repository structure.
- Architecture.
- Database.
- Authentication.
- Design tokens.
- Shared components.
- CI.

### Phase 2 — Catalog

- Categories.
- Product management.
- Images.
- Inventory.
- Bulk import.
- Search.

### Phase 3 — Customer storefront

- Home.
- Catalog.
- Product details.
- Favorites.
- Cart.
- Profile.
- Localization.

### Phase 4 — Orders and payments

- Checkout.
- Delivery quotations.
- Order lifecycle.
- Cash payments.
- Manual CLICK.
- Receipt verification.

### Phase 5 — Business dashboard

- Employee management.
- Order operations.
- Payment review.
- Financial reporting.
- Audit logs.

### Phase 6 — Taxi system

- Driver registration.
- Driver assignment.
- Delivery tracking.
- Batching.
- Cash settlement.

### Phase 7 — Telegram

- Customer bot.
- Employee notifications.
- Driver interface.
- Mini App authentication.
- Simple ordering.

### Phase 8 — Growth features

- Promotions.
- Bundles.
- Recommendations.
- Loyalty.
- Referrals.

### Phase 9 — Deployment and Android

- Railway configuration.
- Database migration.
- Capacitor.
- GitHub Actions.
- APK build.
- Owner documentation.

### Phase 10 — Quality assurance

- Full tests.
- Security review.
- Performance review.
- Mobile UI review.
- Bug fixes.
- Release checklist.

Prioritize a usable first release over delaying launch for advanced optional features.

---

## 56. CODEX EXECUTION RULES

Before implementation:

1. Inspect the existing repository.
2. Read all existing relevant files.
3. Identify reusable code.
4. Identify incompatible or incomplete code.
5. Create a detailed implementation plan.
6. Create AGENTS.md.
7. Create IMPLEMENTATION_STATUS.md.
8. Begin actual implementation.

Do not stop after writing a plan.

Do not merely provide code snippets in chat when repository editing is available.

Modify actual repository files.

Work in coherent phases.

After every phase:

- Run available tests.
- Run linting.
- Run type checks.
- Fix detected errors.
- Update implementation status.
- Create a meaningful commit when permitted.
- Record remaining work.
- Record known blockers.

If the environment limits execution time, complete a coherent phase and leave clear continuation instructions.

Do not claim to continue working after the session ends.

Never delete unrelated existing files without justification.

Do not force-push or overwrite the main branch without permission.

Use a feature branch and pull request when appropriate.

Make reasonable low-risk technical decisions independently.

Ask the owner only for genuinely necessary business decisions, credentials, legal details or paid resource approval.

Do not ask for information that can be represented by configurable settings.

---

## 57. IMPLEMENTATION STATUS TRACKING

Maintain IMPLEMENTATION_STATUS.md.

For every module record:

- Not started.
- In progress.
- Implemented.
- Tested.
- Blocked.
- Live verification pending.

Include:

- Completed files.
- Database migrations.
- Tests executed.
- Test results.
- Known bugs.
- Missing credentials.
- Remaining requirements.
- Deployment status.
- APK build status.
- Next exact task.

Never mark a module complete solely because its UI exists.

---

## 58. FINAL DELIVERY REQUIREMENTS

At the end, provide:

1. Complete source code.
2. Working database migrations.
3. Backend API documentation.
4. Customer web application.
5. Telegram Mini App.
6. Telegram bot.
7. MAXFUN Business admin panel.
8. Driver delivery system.
9. Payment verification system.
10. Product import system.
11. Railway deployment configuration.
12. GitHub Actions APK build workflow.
13. Android APK artifact when successfully built.
14. Uzbek setup documentation.
15. Test reports.
16. Security review.
17. Known limitations.
18. Production launch checklist.

Clearly distinguish:

- What is implemented.
- What is tested.
- What is deployed.
- What requires owner credentials.
- What requires manual approval.
- What remains incomplete.

The final result must be suitable for a real grocery business after required configuration, testing and operational approval.

---

## START NOW

Inspect the repository and begin Phase 1.

Create the actual project files.

Do not respond with only an architectural explanation.

The business owner uses an Android smartphone and expects a working MAXFUN grocery delivery ecosystem, not a tutorial requiring a computer.

Follow the Friendly Orange design system throughout the project.

Prioritize reliability, simplicity, security, affordable delivery and customer trust.

Build MAXFUN as a real business product.
