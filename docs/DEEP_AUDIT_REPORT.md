# Deep Full-Stack Forensic Audit Report (`keras-shop`)

**Branch Audited:** `fix/frontend-stability-audit`
**Audit Mode:** Read-Only Forensic Analysis (`frontend/`, `backend/`, `docker-compose.yml`, proxy routes, SQLAlchemy/Pydantic contracts, Pinia stores, composables, and UI flows)
**Date:** 2026-12-05

---

## 1. Executive Summary & Health Score

`keras-shop` has a visually cohesive Nuxt 4 RTL storefront and an ambitious FastAPI + SQLAlchemy 2 + PostgreSQL + Redis backend, **but the two layers are split across competing legacy/mock handlers and hardened v1 services, leaving severe security, financial integrity, inventory, and API-contract gaps.**

While earlier stability commits on `fix/frontend-stability-audit` repaired variant stock hydration and initial admin persistence edge cases, full-stack tracing shows that the **active storefront checkout, payment verification, coupon engine, admin authorization, and variant/taxonomy pipelines remain unsafe for production traffic** and lack core relational foundations required for **Multi-Color Variants**, **Inventory / Offline (POS) Sales**, and **Simple Accounting**.

| Subsystem | Score (/10) | Summary Assessment |
|---|---:|---|
| **Security & AuthZ** | **2.0** | Almost all `/api/*` admin write/PII endpoints lack `require_admin`; tracking exposes full customer addresses by phone number; `ops-guard` is client-only. |
| **Checkout, Payment & Promo Integrity** | **1.5** | `/api/orders/create` trusts client prices & discounts, skips stock checks/deduction, and omits `variant_id`; `/api/checkout/payment/verify` trusts client `action="success"`; coupons have a 10x Rial/Toman bug and hardcoded bypass codes. |
| **Catalog, Variants & Taxonomy Sync** | **3.5** | Split Product APIs (`/api/products` vs `/api/admin/products`), disconnected `categories` vs `taxonomy_categories` tables, missing PDP color selector, and ignored catalog filters/sorts. |
| **SSR, State & Error Handling** | **4.5** | Module-level `ref` caches on SSR public composables; frontend reads `err.data.statusMessage` while backend returns `{ error: { message } }` or `{ detail }`. |
| **Admin Operations & Analytics** | **4.0** | KPI dashboard sums filtered page-1 orders instead of `/api/admin/analytics/dashboard`; manual orders inject a fake coat item; simulated barcodes/carrier tracking & Base64 article covers. |
| **Overall Production Readiness Score** | **31 / 100** | **Not Ready for Production** or direct feature expansion until **P0** security/financial/data-integrity blockers and unified variant/order pipelines are resolved. |

### Issue Count Summary
- **P0 (Critical — Security, Financial Bypass, Data Loss, SSR Leaks):** **9** (`P0-01` .. `P0-09`)
- **P1 (Major — Broken Features, Non-Persisting Edits, Wrong Data, Dead Endpoints):** **15** (`P1-01` .. `P1-15`)
- **P2 (Minor — UX Friction, Leaks, Hardcoded Fallbacks, Config Drift):** **12** (`P2-01` .. `P2-12`)

---

## 2. Critical Bugs (`P0`)

### `P0-01`: Unauthenticated Admin Mutations & Full Customer PII Disclosure
- **Severity & Layer:** `P0 — Critical` | `Backend`
- **Locations:**
  - `backend/app/api/v1/endpoints/orders.py`: `L275-316` (`POST /api/orders/track`), `L319-328` (`GET /api/orders`), `L442-447` (`PATCH /api/orders/{order_number}/status`), `L503-508` (`PATCH /api/orders/{order_number}/tracking`), `L549-560` (`POST /api/orders/manual`), `L635-664` (`GET /api/orders/{order_identifier}`)
  - `backend/app/api/v1/endpoints/products.py`: `L462-475` (`POST /api/products`), `L589-599` (`PUT /api/products/{product_id}`), `L647-668` (`DELETE /api/products/{product_id}`)
  - `backend/app/api/v1/endpoints/categories.py`: `L68-77` (`POST /api/categories`)
  - `backend/app/api/v1/endpoints/coupons.py`: `L145-291` (`GET/POST/PATCH/DELETE /api/coupons`)
  - `backend/app/api/v1/endpoints/articles.py`: `L134-143`, `L221-232`, `L289-300` (`POST/PUT/DELETE /api/articles`)
  - `backend/app/api/v1/endpoints/reviews.py`: `L42-125` (`GET/PUT/PATCH/POST/DELETE /api/reviews`)
  - `backend/app/api/v1/endpoints/taxonomy.py`: `L104-215` (`POST/PUT/DELETE /api/taxonomy/{domain}`)
  - `backend/app/api/v1/endpoints/settings.py`: `L49-73` (`PUT /api/settings`)
- **Root Cause & Reproduction:**
  - While `backend/app/api/deps.py` (`L100-106`) defines `require_admin` and `/api/admin/products`, `/api/admin/orders`, `/api/admin/lookbooks`, and `/api/admin/analytics` use it, the direct `/api/*` endpoints actually called by the Nuxt admin panel and storefront omit `Depends(require_admin)` and `Depends(get_current_user)` completely.
  - Any anonymous internet user can: (1) dump the full order list (`GET /api/orders`), (2) look up any customer's name, phone, full postal address, postal code, and items via `POST /api/orders/track` (`orders.py:296-300`) by guessing a `09xxxxxxxxx` phone number or via `GET /api/orders/{order_identifier}`, and (3) create/edit/delete products, categories, coupons, reviews, articles, taxonomy items, and site settings without any credentials.
- **Recommended Fix Strategy:**
  - Require `Depends(require_admin)` on every catalog/content/settings/taxonomy/coupon/order-desk write and admin-list endpoint (`POST/PUT/PATCH/DELETE` on products, categories, coupons, articles, reviews, taxonomy, settings; `GET /api/orders`, `PATCH /status`, `PATCH /tracking`, `POST /manual`, `GET /api/reviews`).
  - Gate `GET /api/orders/{order_identifier}` with `get_current_user` ownership/admin verification and restrict `POST /api/orders/track` to require `orderNumber` + phone verification (or mask PII in public tracking responses).
  - Ensure all frontend admin composables send `Authorization` / cookie credentials uniformly (`authStore.getAuthHeaders()` or authenticated `$fetch` wrapper).

---

### `P0-02`: Checkout Trusts Client Prices/Discounts, Skips Inventory Deduction & Fails User Binding
- **Severity & Layer:** `P0 — Critical` | `Backend` + `API Contract`
- **Locations:**
  - `backend/app/api/v1/endpoints/orders.py`: `L180-273` (`create_order_frontend`), specifically `L207-267`
  - `backend/app/services/order.py`: `L81-175` (unused in `/create`)
  - `backend/app/api/deps.py`: `L74-97` (`get_optional_user`)
  - `frontend/app/composables/checkout/useCheckoutFunnel.ts`: `L112-132`
- **Root Cause & Reproduction:**
  1. `useCheckoutFunnel.ts:112` submits `{ items: cartStore.items, couponCode, couponDiscount, shippingMethod }` to `POST /api/orders/create`.
  2. `orders.py:222-225` calculates `subtotal_toman = sum(it.price * it.quantity for it in payload.items)` and `discount_toman = payload.couponDiscount or 0` directly from the untrusted client JSON. A caller can send `price: 1` or `couponDiscount: 999999999` to buy any catalog item for 0 Toman.
  3. Lines `252-267` create `OrderItem` without setting `variant_id` (`variant_id` stays `None`), never check `ProductVariant.stock >= quantity`, and never reserve or deduct stock. `services/order.py` (which validates variants, locks rows, reserves stock, and validates coupons via `coupon_service`) is never invoked by `/api/orders/create`.
  4. `orders.py:224` hardcodes `shipping_fee_toman = 0 if subtotal_toman >= 1500000 else 65000`, ignoring `express` shipping (120,000 Toman) and `SiteSetting` overrides. Also `orders.py:97` computes `paymentStatus="completed" if order.status == OrderStatus.PROCESSING else "pending"`, causing shipped/delivered orders to revert to `paymentStatus: "pending"` in receipts.
  5. `useCheckoutFunnel.ts:112` omits the `Authorization` header, and `get_optional_user` (`deps.py:74-86`) only inspects `HTTPBearer` credentials (ignoring cookies `auth_token` / `keras_auth_token`, unlike `get_current_user` at `L41`). Logged-in orders therefore fall back to matching/creating a user by `shippingAddress.phoneNumber` (`orders.py:209-219`), attaching orders to the wrong user account if a customer ships a gift to someone else's phone number.
- **Recommended Fix Strategy:**
  - Rewrite `POST /api/orders/create` to delegate core validation/creation to `order_service`: resolve `variant_id` (required), lock `ProductVariant` rows (`SELECT ... FOR UPDATE`), compute unit prices/bundle rules from DB, re-validate `couponCode` server-side inside the transaction and increment `times_used`, calculate shipping from `SiteSetting` + `shippingMethod`, and atomically increment `reserved` / decrement `stock`.
  - Make `get_optional_user` fall back to `request.cookies.get("auth_token")` / `"keras_auth_token"` and pass `authStore.getAuthHeaders()` from `useCheckoutFunnel.ts`.

---

### `P0-03`: Payment Initiation Trusts Client Amount & Verification Trusts Client `action="success"`
- **Severity & Layer:** `P0 — Critical` | `Backend` + `API Contract`
- **Locations:**
  - `backend/app/api/v1/endpoints/checkout_payment.py`: `L25-56` (`initiate_payment`), `L58-99` (`get_payment_session`), `L102-161` (`verify_payment`)
  - `backend/app/schemas/payment.py`: `L5-20`
  - `frontend/app/composables/checkout/useCheckoutFunnel.ts`: `L139-148`
- **Root Cause & Reproduction:**
  1. `initiate_payment` (`checkout_payment.py:45`) stores `amount_rial=payload.amount * _TOMAN` sent by the client instead of `order.total_amount_rial`.
  2. `verify_payment` (`checkout_payment.py:112-138`) checks `action = payload.action or "success"` sent in the JSON body by the unauthenticated browser (`callback.vue:59-66`). Any caller can invoke `POST /api/checkout/payment/verify` with `{"paymentToken": "...", "action": "success"}` immediately after initiating payment to mark `PaymentTransaction.status = PAID` and `Order.status = PROCESSING` without paying anything.
  3. If `paymentToken` does not exist in PostgreSQL (`tx is None`), `get_payment_session` (`L92-99`) and `verify_payment` (`L148-155`) return fabricated success payloads (`orderNumber="KERAS-208314"`, `amount=1450000`, `success=True`).
- **Recommended Fix Strategy:**
  - Derive payment transaction amounts strictly from `order.total_amount_rial` in `initiate_payment` and fail with `404` if the order does not exist or is not `PENDING`.
  - Remove mock `"KERAS-208314"` fallbacks from `/session` and `/verify` (return `404` for unknown tokens).
  - Route live gateway settlement through real server-to-server PSP verification (e.g., `services/payment.py` SEP `VerifyTransaction`), guarding any simulated gateway strictly behind `settings.USE_MOCK_PAYMENT and settings.ENVIRONMENT != "production"`.

---

### `P0-04`: Missing Storefront Color Selection & Cart Key Collision on Multi-Color / Quick-Add Flows
- **Severity & Layer:** `P0 — Critical` | `Frontend` + `API Contract`
- **Locations:**
  - `frontend/app/pages/products/[slug].vue`: `L93`, `L121-154`, `L220-245`
  - `frontend/app/stores/cart.ts`: `L186`, `L220`
  - `frontend/app/components/product/ProductCard.vue`: `L36`
  - `frontend/app/components/home/FlashDealsCarousel.vue`: `L83`
  - `frontend/app/pages/wishlist.vue`: `L25`
  - `frontend/app/composables/home/useShopTheLook.ts`: `L80-97`
- **Root Cause & Reproduction:**
  1. The PDP (`pages/products/[slug].vue`) only manages `selectedSize` (`L93`) and renders `<SizeSelector>` (`L220`) — there is no interactive color swatch selector. `handleAddToCart` executes `(product.value.variants ?? []).find((v) => v.size === selectedSize.value)` (`L129-131`), always picking the first variant matching `size`. If a product has two colors (`مشکی` size M `stock=0` and `کرم` size M `stock=5`), the shopper is locked out of buying `کرم` and shown an out-of-stock toast (`L138`).
  2. `cart.ts:186` builds `compositeId = `${newItem.productId}-${newItem.variantId ?? newItem.size}``. Quick-add actions (`ProductCard.vue:36`, `FlashDealsCarousel.vue:83`, `wishlist.vue:25`, `useShopTheLook.ts:84`) omit `variantId` (or use `size` only), causing distinct colors or Shop-The-Look UUID items coerced via `parseInt(String(item.id), 10) || 1` (`useShopTheLook.ts:82`) to collide on the same cart key and transmit `variantId: undefined` to `/api/orders/create`.
- **Recommended Fix Strategy:**
  - Add a first-class color selector state (`selectedColor`) to `pages/products/[slug].vue`, cross-filtering available sizes/stocks per `(color, size)` and resolving the exact `ProductVariant` (`variant.id`, `variant.sku`, `variant.color`, `variant.color_hex`).
  - Require `variantId` cleanly on `CartItem` (string UUID or canonical SKU ID rather than numeric coercion) and pass real `variantId` from quick-add cards and lookbook item selectors.

---

### `P0-05`: Split-Brain Product APIs Break Variant Sync, Drop New Edit Variants & Fake Stock Availability
- **Severity & Layer:** `P0 — Critical` | `Frontend` + `Backend` + `API Contract`
- **Locations:**
  - `backend/app/api/v1/endpoints/products.py`: `L106-107`, `L543-575`, `L589-644`
  - `backend/app/api/v1/endpoints/admin_products.py`: `L47-56`, `L181-194`, `L200-245`
  - `frontend/app/composables/ops/useAdminProducts.ts`: `L94-114`, `L360-469`
  - `frontend/app/pages/products/[slug].vue`: `L133-135`
  - `frontend/app/composables/home/useShopTheLook.ts`: `L92`
- **Root Cause & Reproduction:**
  1. Two incompatible product admin pipelines coexist: `POST /api/products` (`products.py:552-562`) populates `ProductVariant.color` / `color_hex` / `size` columns and leaves `attributes = None` and `numeric_id = None`, whereas `POST /api/admin/products` (`admin_products.py:183-194`) populates `ProductVariant.attributes` JSON and leaves `color` / `size` / `numeric_id` `None`. Consequently, `/api/admin/products` (`admin_products.py:51`) returns empty `attributes: {}` for products created via `POST /api/products`, breaking `variantIdsByColorSize` lookup (`useAdminProducts.ts:104`).
  2. When saving edits in `AdminProductStudioForm.vue`, `useAdminProducts.ts:399-468` calls `PUT /api/products/{id}` followed by `PATCH /api/admin/products/{adminId}`. `PUT /api/products/{id}` (`products.py:595-644`) completely ignores `variants`, and `PATCH /api/admin/products/{adminId}` (`admin_products.py:233-243`) only updates `stock` on already-existing `variant_id`s. Adding a new color or size in edit mode generates a row with no `adminVariantId`, which `useAdminProducts.ts:433-451` silently skips (or errors on if all rows are new).
  3. Stock safety fallbacks remain broken in 3 places: `products.py:107` returns `inStock = True` when `active_variants` is empty; `products.py:572` defaults empty variant creation to `stock=10`; `[slug].vue:135` (`: 10`) and `useShopTheLook.ts:92` (`maxStock: 10`) invent `10` units if variant lookup misses.
- **Recommended Fix Strategy:**
  - Unify product & variant CRUD under a single canonical admin API (`PUT/PATCH /api/admin/products/{id}`) supporting full metadata + declarative variant upsert/deactivation, atomic `numeric_id` assignment if still needed, and synchronized `color`/`size`/`attributes` storage.
  - Set `inStock = False` when `active_variants` is empty (`products.py:107`), default missing/uncreated variant stock strictly to `0` (`[slug].vue:135`, `products.py:572`), and read per-variant stock in `useShopTheLook.ts`.

---

### `P0-06`: Coupon 10x Currency Bug (`FIXED_TOMAN`), Hardcoded Bypass Codes & Ignored Expiry/Limits
- **Severity & Layer:** `P0 — Critical` | `Backend`
- **Locations:**
  - `backend/app/api/v1/endpoints/coupons.py`: `L36-38`, `L49-143`, `L145-208`, `L237-244`
  - `backend/app/services/coupon.py`: `L65`, `L82-84`, `L103-109`
  - `frontend/app/composables/ops/useAdminDiscounts.ts`: `L95-105`
- **Root Cause & Reproduction:**
  1. `endpoints/coupons.py:238` creates `FIXED_TOMAN` coupons as `discount_value = val * _TOMAN` (storing Rials), whereas `services/coupon.py:82-84` treats `FIXED_TOMAN.discount_value` as Tomans and multiplies by 10 again, yielding a **10x larger discount** if `coupon_service` is ever called.
  2. `POST /api/coupons/validate` (`endpoints/coupons.py:49-142`) bypasses `coupon_service`, ignores `usage_limit`, `valid_from`, and `valid_until`, never increments `times_used`, and falls back to hardcoded mock codes `KERAS10`, `WELCOME`, and `KERAS20` (`L99-136`) even after an admin deletes them or in production.
  3. `GET /api/coupons` (`L158-207`) auto-seeds 4 mock coupons with fake `times_used` (`42, 88, 15, 230`) whenever the table is empty, while `_map_coupon_to_dict` (`L36`) hardcodes `"expiresAt": "۱۴۰۵/۱۲/۲۹"` for every coupon.
- **Recommended Fix Strategy:**
  - Standardize `Coupon.discount_value` unit semantics for `FIXED_TOMAN` (either store Tomans strictly or rename enum `FIXED_RIAL` and store Rials across both `endpoints/coupons.py` and `services/coupon.py`), remove all hardcoded `KERAS10`/`WELCOME`/`KERAS20` fallbacks and auto-seeding mocks, parse/persist real `valid_until` timestamps instead of `"۱۴۰۵/۱۲/۲۹"`, and route validation/redemption exclusively through `coupon_service`.

---

### `P0-07`: Module-Level Mutable `ref` Singletons Leak State Across SSR Requests & User Sessions
- **Severity & Layer:** `P0 — Critical` | `Frontend`
- **Locations:**
  - `frontend/app/composables/journal/useJournalArticles.ts`: `L15` (`export const sharedJournalArticles = ref<JournalArticle[]>([])`), `L23`
  - `frontend/app/composables/home/useShopTheLook.ts`: `L7` (`export const sharedLookbooks = ref<StyleLookbook[]>([])`), `L26`
  - `frontend/app/composables/admin/useAdminOrders.ts`: `L17-57` (`ordersList`, `counts`, `isDetailDrawerOpen`, etc.)
  - `frontend/app/composables/ops/useAdminProducts.ts`: `L57-67` (`productsList`, `adminProductMetaBySlug`, `searchQuery`)
  - `frontend/app/composables/ops/useAdminDiscounts.ts`: `L17-21` (`discountsList`)
  - `frontend/app/composables/admin/useAdminLookbooks.ts`: `L5` (`export const sharedAdminLookbooks = ref<StyleLookbook[]>([])`)
- **Root Cause & Reproduction:**
  - In Nuxt SSR (`/` and `/journal/**` have SSR enabled), module-level `ref(...)` variables live for the lifetime of the Nitro Node.js server process and are shared across all incoming user requests. `if (sharedJournalArticles.value.length > 0 && !force) return` (`useJournalArticles.ts:23`) caches and serves responses (including `draft` articles if populated via admin edits) across concurrent requests.
  - Although `/internal-ops-nexus/**` sets `ssr: false` (`nuxt.config.ts:114`), module-level state in SPA admin composables persists across logouts/account switches until a full browser reload, exposing prior session data (`ordersList`, `productsList`, `discountsList`, `selectedOrderForDetail`).
- **Recommended Fix Strategy:**
  - Replace all module-level `ref` / `Map` caches in SSR-capable composables with `useState(...)` / `useAsyncData(...)` (or Pinia stores, which Nuxt isolates per request). Reset admin stores cleanly in `authStore.logout()`.

---

### `P0-08`: Disconnected `categories` and `taxonomy_categories` Tables Break Category Persistence
- **Severity & Layer:** `P0 — Critical` | `Backend` + `Frontend`
- **Locations:**
  - `backend/app/models/product.py`: `L20-29` (`Category`), `L38` (`Product.category_id -> categories.id`)
  - `backend/app/models/taxonomy.py`: `L26-34` (`TaxonomyCategory -> taxonomy_categories`)
  - `backend/app/api/v1/endpoints/products.py`: `L485-496`, `L621-633`
  - `frontend/app/components/ops/AdminProductStudioForm.vue`: `L289-306`
  - `frontend/app/stores/taxonomy.ts`: `L95`, `L229`
- **Root Cause & Reproduction:**
  1. `AdminProductStudioForm.vue:300` reads category options from `taxonomyStore.categories`, which calls `GET /api/taxonomy` (`taxonomy_categories` table). When an admin creates a new category in `/internal-ops-nexus/taxonomy` or via the Studio Quick Modal (`L283`), it is inserted into `taxonomy_categories`.
  2. When saving a product, `POST /api/products` (`products.py:486-496`) and `PUT /api/products/{id}` (`products.py:623-633`) search the separate `categories` table by slug/UUID, find `cat_obj = None`, and silently leave `Product.category_id` `None` or unchanged. Meanwhile storefront catalog filtering (`products.py:238-240`) joins `Product.category` (`categories`), so any product assigned a newly created taxonomy category fails to match `?category=...`.
- **Recommended Fix Strategy:**
  - Consolidate `Category` (`categories`) and `TaxonomyCategory` (`taxonomy_categories`) into one canonical table (via Alembic migration merging `division`, `icon_name`, `is_active`, `parent_id`), or keep both synced atomically within the category/taxonomy service layer, and return a clear `400` error when a submitted category slug/ID does not resolve.

---

### `P0-09`: Client-Only `ops-guard` Middleware Relies on Unverified `localStorage` State
- **Severity & Layer:** `P0 — Critical` | `Frontend` + `Security`
- **Locations:**
  - `frontend/app/middleware/ops-guard.ts`: `L1-13`
  - `frontend/app/pages/internal-ops-nexus/index.vue`: `L9-12`
  - `frontend/app/stores/auth.ts`: `L43`, `L191-215`
  - `frontend/nuxt.config.ts`: `L114`
- **Root Cause & Reproduction:**
  - `/internal-ops-nexus/**` has `ssr: false`. On navigation/reload, `ops-guard.ts` synchronously checks `authStore.isAuthenticated` and `authStore.user?.role !== 'super_admin'`.
  - If `authStore` has not completed token validation with `/api/user/profile` (or relies on client-modifiable `localStorage`), a stale or manually edited client state can enter the UI shell, whereas legitimate admins with cookie-backed sessions risk a premature 404 before hydration finishes. Combined with `P0-01`, the ops nexus has no real defense-in-depth.
- **Recommended Fix Strategy:**
  - Enforce `require_admin` on every backend endpoint (`P0-01`) as the security boundary; in `ops-guard.ts`, await `authStore.ensureInitialized()` (calling `/api/user/profile`) before evaluating `authStore.user?.role === 'super_admin'`.

---

## 3. Major Bugs & API Mismatches (`P1`)

### `P1-01`: Catalog Multi-Filters (`size`, `color`, `badge`, CSV `category`), Sorts (`bestseller`), & Category UUID Comparison Broken
- **Severity & Layer:** `P1 — Major` | `API Contract` + `Backend`
- **Locations:** `frontend/app/composables/catalog/useShopCatalog.ts` (`L76-97`, `L314-339`), `backend/app/api/v1/endpoints/products.py` (`L198-280`, specifically `L202-206`, `L234-240`, `L266-271`), `backend/app/models/product.py` (`L38`)
- **Root Cause & Reproduction:**
  - Frontend sends comma-separated `category` (`shirts-blouses,knitwear`), `size`, `color`, `badge=sale`, and `sort=bestseller`.
  - `products.py:list_products` has no `size`, `color`, or `badge` query parameters, checks exact equality `Category.slug == category` (breaking multi-category selection), and ignores `sort=bestseller` (falling through to `created_at.desc()`). Additionally `products.py:236` passes `uuid.UUID(str(category))` when comparing `Product.category_id` (`Mapped[Optional[str]]`).
- **Recommended Fix Strategy:** Split comma-separated `category` into `IN (...)`, add SQL filters for `badge`, variant `size` (`ProductVariant.size.in_(...)` with `stock > 0`), variant `color`, and implement `bestseller` ordering; ensure `category_id` comparison uses `str`.

---

### `P1-02`: Deactivating a Product Hides It From Admin Catalog & Causes 404 on Edit Page
- **Severity & Layer:** `P1 — Major` | `Backend` + `Frontend`
- **Locations:** `backend/app/api/v1/endpoints/products.py` (`L211`, `L220-222`, `L446`), `frontend/app/composables/ops/useAdminProducts.ts` (`L142`, `L171`, `L296`, `L473`)
- **Root Cause & Reproduction:**
  - `list_products` defaults `include_inactive=False` and `get_product_by_slug` (`L446`) hardcodes `Product.is_active == True`.
  - `useAdminProducts.ts` fetches `/api/products` without `include_inactive=true` and `/api/products/${slug}` on edit/save. Setting a product to inactive/draft makes it vanish from `/internal-ops-nexus/products` on reload and triggers a `404` on `/internal-ops-nexus/products/[id]/edit`.
- **Recommended Fix Strategy:** Switch admin catalog list and edit detail loading to authenticated `/api/admin/products` / `/api/admin/products/{slug}` endpoints that include inactive & draft products and return complete variant/metadata shapes.

---

### `P1-03`: `PUT /api/products/{id}` Overwrites `base_price_rial` with `salePrice` & Ignores Metadata Fields
- **Severity & Layer:** `P1 — Major` | `Backend` + `API Contract`
- **Locations:** `backend/app/api/v1/endpoints/products.py` (`L109-126`, `L610-641`), `frontend/app/components/ops/AdminProductStudioForm.vue` (`L350-373`), `frontend/app/composables/ops/useAdminProducts.ts` (`L399-420`)
- **Root Cause & Reproduction:**
  - `useAdminProducts.ts` sends `basePrice`, `salePrice`, `brand`, `division`, `season`, `sizes`, `colors`, `fabric`, `careInstructions`, `fitNote` to `PUT /api/products/{id}`.
  - `products.py:618-620` reads `payload.get("salePrice") or payload.get("price")` and writes it directly to `product.base_price_rial`, leaving `compare_at_price_rial` untouched and silently discarding edits to `brand`, `division`, `season`, `sizes`, `colors`, `fabric`, and `fit_note`. Note also the semantic confusion in `ProductListResponse` (`L119-126`), where both `price` and `base_price` map to `base_price_rial` while the original higher price maps to `compare_at_price`.
- **Recommended Fix Strategy:** Handle both `basePrice` -> `compare_at_price_rial` (when `basePrice > salePrice`) and `salePrice` -> `base_price_rial` (plus explicit `compare_at_price_rial = None` when no discount), and persist `brand`, `division`, `season`, `sizes`, `available_sizes`, `colors`, `fabric`, `fit_note` on update.

---

### `P1-04`: Order Status Transitions & Refunds Fail to Restore Variant Stock
- **Severity & Layer:** `P1 — Major` | `Backend`
- **Locations:** `backend/app/services/admin_order.py` (`L191-201`), `backend/app/api/v1/endpoints/orders.py` (`L252-267`, `L442-500`)
- **Root Cause & Reproduction:**
  - `admin_order.py:191-201` (`process_refund`) restores `ProductVariant.stock` only for `OrderItem` rows with non-null `variant_id`. Because `POST /api/orders/create` (`orders.py:252-267`) never populates `variant_id`, neither initial stock deduction nor refund restoration occurs. Moreover, `PATCH /api/orders/{order_number}/status` (`orders.py:442-500`, used by the admin UI) marks orders `cancelled`/`returned` without calling `admin_order_service` or adjusting inventory.
- **Recommended Fix Strategy:** Require `variant_id` resolution at order creation (`P0-02`), unify order-desk mutations on `admin_order_service`, and enforce transactional stock release/restoration when transitioning from `PENDING`/`PROCESSING`/`SHIPPED` to `CANCELLED`/`RETURNED` (guarded against double-restoration).

---

### `P1-05`: Manual Order Creation Injects Hardcoded Fake Cashmere Coat Line Item & Default Postal Code
- **Severity & Layer:** `P1 — Major` | `Frontend` + `Backend`
- **Locations:** `frontend/app/components/ops/orders/AdminManualOrderModal.vue` (`L37`), `frontend/app/composables/admin/useAdminOrders.ts` (`L502-540`), `backend/app/api/v1/endpoints/orders.py` (`L603-628`), `backend/app/schemas/order.py` (`L198`)
- **Root Cause & Reproduction:**
  - `AdminManualOrderModal.vue` collects recipient details and `totalAmount` without picking catalog products, causing `orders.py:603-612` (`POST /api/orders/manual`) to inject a hardcoded fake item `"پالتو کشمیر لیمیتد آتلیه"` (`slug="atelier-cashmere-coat"`, Unsplash image URL, `product_id=1`). `ManualOrderCreateRequest.postalCode` (`schemas/order.py:198`) also defaults to hardcoded `"1965943211"`.
- **Recommended Fix Strategy:** Add a real catalog product/variant selector inside `AdminManualOrderModal.vue`, require at least one valid `variant_id` + `quantity` on `POST /api/orders/manual` (deriving prices/stock updates from catalog or explicit override reason), and remove hardcoded fallback items and `"1965943211"`.

---

### `P1-06`: Fabricated Tracking Codes, Static Timelines, & Optimistic `shipped` Mutation Without Rollback
- **Severity & Layer:** `P1 — Major` | `Backend` + `Frontend`
- **Locations:** `backend/app/api/v1/endpoints/orders.py` (`L97`, `L104-137`, `L168`, `L247`), `frontend/app/composables/admin/useAdminOrders.ts` (`L345-430`), `frontend/app/components/ops/orders/AdminBarcodeModal.vue` (`L35-43`)
- **Root Cause & Reproduction:**
  1. `POST /api/orders/create` (`orders.py:247`) stores a random `TRK-...` string in `order.tracking_code` before shipment. `_build_tracking_response` (`L104-137, L168`) substitutes hardcoded `"982341908234123456789012"` when `tracking_code` is empty and fabricates static `۱۴۰۵/۰۷/۱۰` timeline events when `order.timeline` is empty. Also `_build_receipt_response` (`L97`) reports `paymentStatus="pending"` for `SHIPPED`/`DELIVERED` orders because it checks `order.status == OrderStatus.PROCESSING` literally.
  2. In admin (`useAdminOrders.ts:345-373`), `setTrackingCode` mutates `order.status = 'shipped'` and `order.trackingCode` *before* `PATCH /api/orders/{orderNumber}/tracking` resolves, with no rollback on API failure. `dispatchShippingAPI` (`L377`) generates random local digits instead of calling a backend carrier endpoint, and `inquireCarrierStatus` (`L393-430`) displays fabricated static Tehran post-office checkpoints (`چهارراه لشکر تهران`).
- **Recommended Fix Strategy:** Leave `tracking_code` `None` on new orders, return `""`/`[]` when no tracking code or timeline events exist, fix `paymentStatus` check on receipts to include `SHIPPED`/`DELIVERED`, await server confirmation in `setTrackingCode` before updating state, and replace simulated carrier inquiry/barcode generation with a clear carrier integration adapter (or explicit manual entry label when no carrier API key is configured).

---

### `P1-07`: Article Form Sends Base64 Data URLs (Triggering DB 500) & Overwrites Multi-Section Articles
- **Severity & Layer:** `P1 — Major` | `Frontend` + `Backend`
- **Locations:** `frontend/app/components/ops/articles/AdminArticleForm.vue` (`L114`, `L132`, `L152-153`), `frontend/app/composables/admin/useAdminArticles.ts` (`L160`), `backend/app/models/article.py` (`L18`, `L22`), `backend/app/api/v1/endpoints/articles.py` (`L183`, `L266`)
- **Root Cause & Reproduction:**
  - `AdminArticleForm.vue` uses `FileReader.readAsDataURL(file)` (`L114, L132`) without calling `/api/admin/products/upload`, sending multi-kilobyte `data:image/...` strings into `JournalArticle.cover_image` (`String(500)`), causing PostgreSQL `StringDataRightTruncationError` (500).
  - Additionally, `AdminArticleForm.vue:152` joins multi-section arrays (`sections.map(s => s.content).join('\n\n')`), and `articles.py:266` overwrites `article.sections` with a 1-element array on `PUT /api/articles/{id}`, destroying multi-section headings, pull quotes, and section images on edit.
- **Recommended Fix Strategy:** Upload cover/section images via `/api/admin/products/upload` (returning a short `/images/...` URL), expose structured section editing (or preserve sections payload), and sanitize/reject `data:image` in `articles.py`.

---

### `P1-08`: Public `GET /api/articles` Exposes `draft` Articles to Unauthenticated Users
- **Severity & Layer:** `P1 — Major` | `Backend`
- **Locations:** `backend/app/api/v1/endpoints/articles.py` (`L97-131`), `frontend/app/composables/journal/useJournalArticles.ts` (`L49`)
- **Root Cause & Reproduction:**
  - `GET /api/articles` returns all articles (including `draft` posts) whenever `status` query parameter is omitted. The storefront relies purely on client-side filtering (`article.status === 'published'`), leaving unpublished drafts publicly readable via API or SSR cache (`P0-07`).
- **Recommended Fix Strategy:** Filter `JournalArticle.status == "published"` by default on `GET /api/articles` and `GET /api/articles/{slug}`, requiring `require_admin` to view or filter `draft`/`all` articles.

---

### `P1-09`: Broken Taxonomy Update/Return Contracts & Discount Zero-Value `||` Coercion
- **Severity & Layer:** `P1 — Major` | `Backend` + `Frontend` + `API Contract`
- **Locations:** `backend/app/api/v1/endpoints/taxonomy.py` (`L109-181`), `frontend/app/composables/admin/useAdminTaxonomy.ts` (`L152`, `L240`), `frontend/app/stores/taxonomy.ts` (`L115`, `L144`), `frontend/app/composables/ops/useAdminDiscounts.ts` (`L99-103`), `frontend/app/components/ops/discounts/AdminDiscountCreateModal.vue` (`L133`)
- **Root Cause & Reproduction:**
  1. `POST /api/taxonomy/{domain}` (`taxonomy.py:134`) returns `{"entity": payload}` (missing DB-generated `id` and auto-generated `slug`), crashes with 500 `IntegrityError` on duplicate slugs, and `PUT /api/taxonomy/{domain}/{id}` (`L169-180`) only handles `name`, `hex`, `isFeatured`, `isCurrentDrop` — completely ignoring `isActive` (breaking category/season active toggles in `useAdminTaxonomy.ts:152,240`), `division`, `iconName`, `group`, and `order`.
  2. `createDiscount` (`useAdminDiscounts.ts:100-103`) uses `Number(data.minOrder) || 1000000`, `Number(data.maxDiscount) || 500000`, and `Number(data.limit) || 100`, silently overriding `0` values (no minimum purchase / unlimited usage) with defaults and omitting `expiresAt` entered in `AdminDiscountCreateModal.vue`.
- **Recommended Fix Strategy:** Validate slugs with `400/409` conflict errors and return serialized DB entities from `POST/PUT /api/taxonomy/{domain}`; map `isActive`, `division`, `iconName`, `group`, and `order` in `PUT`; replace `||` with `??` in `useAdminDiscounts.ts` and forward `valid_until`.

---

### `P1-10`: Error Response Format Mismatch Breaks Persian API Error Display Across Frontend
- **Severity & Layer:** `P1 — Major` | `Frontend` <-> `Backend` (`API Contract`)
- **Locations:** `backend/app/core/exceptions.py` (`L15-51`), `frontend/app/stores/auth.ts` (`L122-123`, `L148-149`), `frontend/app/composables/auth/useAuthFlow.ts` (`L88-89`, `L126-127`), `frontend/app/composables/tracking/useOrderTracking.ts` (`L54-56`), `frontend/app/composables/checkout/useCheckoutFunnel.ts` (`L168-170`), `frontend/app/components/cart/CartOrderSummary.vue` (`L43-45`)
- **Root Cause & Reproduction:**
  - `DomainException` and `validation_exception_handler` emit `{"success": False, "error": {"code", "message"}}`, whereas FastAPI `HTTPException` emits `{"detail": "..."}`. Nearly all storefront composables inspect only `err?.data?.statusMessage` / `err?.message`, discarding FastAPI's `error.message` and `detail` and displaying generic strings or raw Fetch error messages instead of server validation messages (e.g., invalid OTP, invalid coupon, min purchase not met, empty/not-found order).
- **Recommended Fix Strategy:** Create a shared `extractApiErrorMessage(err, fallback)` helper checking `err?.data?.error?.message || err?.data?.detail || err?.data?.statusMessage || err?.data?.message` across all frontend composables and stores.

---

### `P1-11`: Admin Overview Dashboard Computes Fake KPIs From Page-1 Orders & Never Fetches Low-Stock Data
- **Severity & Layer:** `P1 — Major` | `Frontend`
- **Locations:** `frontend/app/composables/ops/useAdminOverview.ts` (`L7-45`, `L83`), `frontend/app/pages/internal-ops-nexus/index.vue` (`L16-24`), `backend/app/api/v1/endpoints/admin_analytics.py` (`L14-48`)
- **Root Cause & Reproduction:**
  - `useAdminOverview.ts` reads `ordersList` from `useAdminOrders` (default `limit: 10`, mutable filters) and defines `todaySales` as `.filter(...).slice(0, 3)` (`L20-23` — top 3 orders in page 1 regardless of date!) and `monthSales` as the sum of page-1 orders (`L28-30`). It also computes `lowStockItems` from `productsList` (`useAdminProducts`) without ever calling `fetchProducts()`, leaving `lowStockItems = []` when navigating straight to `/internal-ops-nexus`. Meanwhile `GET /api/admin/analytics/dashboard` is completely unused.
- **Recommended Fix Strategy:** Wire `useAdminOverview.ts` directly to `GET /api/admin/analytics/dashboard` for accurate SQL-aggregated revenue, status counts, and low-stock variants.

---

### `P1-12`: Search & Lookbook ID Coercion Collisions (`numeric_id or 1`, `inStock=True`, `parseInt || 1`)
- **Severity & Layer:** `P1 — Major` | `Backend` + `Frontend` (`API Contract`)
- **Locations:** `backend/app/api/v1/endpoints/search.py` (`L87`, `L97`, `L105`), `backend/app/api/v1/endpoints/lookbooks.py` (`L144`), `frontend/app/composables/home/useShopTheLook.ts` (`L82`)
- **Root Cause & Reproduction:**
  - `search.py` returns `id=p.numeric_id or 1` (colliding distinct products onto ID `1`), hardcodes `inStock=True` without checking variant inventory (`L97`), and hardcodes `count=1` on category suggestions (`L105`).
  - `lookbooks.py:144` falls back to UUID string `product.id` if `numeric_id` is null, and `useShopTheLook.ts:82` converts non-numeric UUIDs with `parseInt(String(item.id), 10) || 1` into `productId: 1`.
- **Recommended Fix Strategy:** Ensure all products receive unique IDs (or align frontend `Product.id` / `CartItem.productId` to canonical string UUIDs), compute real `inStock` and category product counts in `search.py`, and remove `|| 1` coercions.

---

### `P1-13`: Simulated Public Forms (`contact`, `careers`, `newsletter`) & Unmounted / Orphaned Backend Routers
- **Severity & Layer:** `P1 — Major` | `Frontend` + `Backend`
- **Locations:** `backend/app/main.py` (`L130-138`), `frontend/app/pages/contact.vue` (`L109`), `frontend/app/composables/careers/useCareers.ts` (`L217`), `frontend/app/components/layout/AppFooter.vue` (`L16`, `L92`), `backend/app/api/v1/router.py`, `backend/app/api/v1/endpoints/admin_promotions.py`, `cart.py`, `payments.py`
- **Root Cause & Reproduction:**
  - `contact.vue:109`, `useCareers.ts:217`, and `AppFooter.vue:16` simulate submissions with `setTimeout` + fake success toasts without calling any API. Conversely, `backend/app/main.py:130` (`POST /api/contact`) attempts to call an undocumented local bot service on `http://127.0.0.1:8081/api/contact-webhook` which does not exist in `docker-compose.yml` or repo.
  - Meanwhile, `admin_promotions.py` (coupons + campaigns admin router) is completely unmounted from `router.py`, and server-side `cart.py` (Redis) + `payments.py` (SEP) are bypassed by client Pinia `localStorage` cart + `/checkout/payment/*`.
- **Recommended Fix Strategy:** Persist contact inquiries, newsletter signups, and job applications in PostgreSQL tables (or disable/label cleanly until implemented), remove the dead port `8081` proxy call, mount/consolidate `admin_promotions`, and align cart/payment around one canonical flow.

---

### `P1-14`: Shipping Fees & Free-Shipping Thresholds Diverge Across 4 Separate Implementations
- **Severity & Layer:** `P1 — Major` | `Backend` + `Frontend` (`API Contract`)
- **Locations:** `backend/app/core/config.py` (`L96`: `1_200_000`), `backend/app/services/order.py` (`L136-146`: uses `1_200_000`), `backend/app/api/v1/endpoints/shipping.py` (`L10-12`: `600_000` free / `50_000` pishtaz / `60_000` tipax), `backend/app/api/v1/endpoints/orders.py` (`L224`: `1_500_000` free / `65_000` flat), `frontend/app/stores/settings.ts` (`L26`: `1_500_000`), `frontend/app/stores/cart.ts` (`L150`: `120_000` express), `frontend/app/components/checkout/CheckoutPaymentStep.vue` (`L102`: `120000`)
- **Root Cause & Reproduction:**
  - Checkout UI charges `120,000` Toman for Tehran express shipping (`cart.ts:150`, `CheckoutPaymentStep.vue:102`) and dynamic `SiteSetting` values (`flatShippingFee`, `freeShippingThreshold`) for standard shipping, while `orders.py:224` ignores `SiteSetting` and `express` and hardcodes `65,000` / `1,500,000`, `config.py:96` sets `1,200,000`, and `/api/shipping/calculate` quotes `50,000` / `60,000` / `600,000`. Customers selecting express courier or admin-updated shipping fees are mischarged on their persisted `Order` record!
- **Recommended Fix Strategy:** Make PostgreSQL `SiteSetting.shipping` (with an explicit `expressShippingFee`) the single server-side source of truth read by `/api/shipping/calculate`, `order_service`, `/api/orders/create`, and storefront settings hydration.

---

### `P1-15`: Image Upload Storage Blindly Appends `.webp` Extension Without Transcoding & Lookbook Fallback Base64 Risk
- **Severity & Layer:** `P1 — Major` | `Backend` + `Frontend`
- **Locations:** `backend/app/services/storage.py` (`L27-32`), `frontend/app/components/ops/lookbooks/AdminLookbookForm.vue` (`L196`, `L231`), `backend/alembic/versions/710074a9108b_create_style_lookbooks_table.py` (`L32`)
- **Root Cause & Reproduction:**
  - `storage.py:32` renames every uploaded file to `{safe_stem}-{unique_suffix}.webp` without verifying image headers/content or converting PNG/JPEG bytes to WebP, producing mislabeled MIME/extension assets in `/images`. Meanwhile `AdminLookbookForm.vue:231` falls back to `FileReader.readAsDataURL` if `/api/admin/products/upload` errors, which exceeds `StyleLookbook.cover_image` (`String(500)`).
- **Recommended Fix Strategy:** Validate image MIME/magic bytes on upload and either preserve genuine extensions (`.jpg`/`.png`/`.webp`) or transcode safely via Pillow; fail upload cleanly on error in `AdminLookbookForm.vue` instead of falling back to `readAsDataURL`.

---

## 4. Minor Bugs, UX Friction & Code Anomalies (`P2`)

### `P2-01`: `OpsCommandPalette.vue` Registers `onUnmounted` Inside `onMounted` Callback
- **Severity & Layer:** `P2 — Minor` | `Frontend`
- **Locations:** `frontend/app/components/ops/common/OpsCommandPalette.vue` (`L43-53`)
- **Root Cause:** `onUnmounted(() => window.removeEventListener('keydown', onKeydown))` is nested inside `onMounted`, so Vue warns and fails to clean up the global `keydown` listener when navigating out of `/internal-ops-nexus`.
- **Fix Strategy:** Move `onUnmounted` to top-level `<script setup>`.

### `P2-02`: Duplicate Input IDs & Missing Request Cancellation in `SearchAutocomplete.vue`
- **Severity & Layer:** `P2 — Minor` | `Frontend`
- **Locations:** `frontend/app/components/search/SearchAutocomplete.vue` (`L220`, `L225`)
- **Root Cause:** Both desktop `AppHeader` and `MobileNav` mount `<SearchAutocomplete>` with hardcoded `id="keras-search-autocomplete-input"` (`label for=...`), creating duplicate DOM IDs; fast typing lacks `AbortController` / request sequence cancellation.
- **Fix Strategy:** Use Vue `useId()` per component instance and abort stale fetches when `query` updates.

### `P2-03`: Split Auth Token Persistence & Double Toast on OTP Verification
- **Severity & Layer:** `P2 — Minor` | `Frontend`
- **Locations:** `frontend/app/stores/auth.ts` (`L23-25`, `L43`, `L70`, `L145`), `frontend/app/composables/auth/useAuthFlow.ts` (`L104-106`)
- **Root Cause:** `auth.ts` synchronizes JWTs across `localStorage` (`keras_auth_token`) and two separate cookies (`auth_token` and `keras_auth_token`), and both `auth.ts` (`verifyOtp`) and `useAuthFlow.ts:106` emit success toasts for a single login.
- **Fix Strategy:** Consolidate onto a single cookie (`auth_token`, ideally `HttpOnly` from backend `/auth/otp/verify`) and emit the login success toast in one place.

### `P2-04`: `CartDrawer` Omits Coupon Discount Row & Cart Never Re-Validates Applied Coupons
- **Severity & Layer:** `P2 — Minor` | `Frontend`
- **Locations:** `frontend/app/components/cart/CartDrawer.vue` (`L142-146`), `frontend/app/stores/cart.ts` (`L119-121`, `L156`), `frontend/app/components/cart/CartOrderSummary.vue` (`L16-45`, `L146-150`)
- **Root Cause:** `CartDrawer.vue` shows only `discountTotal` while `finalTotal` deducts `couponDiscount`, making drawer math appear off by the coupon amount. Also removing items from cart so `subtotal` falls below a coupon's `minOrder` never clears or re-validates `appliedCoupon` client-side.
- **Fix Strategy:** Render the `couponDiscount` breakdown in `CartDrawer.vue` and re-validate or clear `appliedCoupon` whenever cart contents mutate.

### `P2-05`: Checkout Cart-Clear Ordering & Dev Gateway Simulator Exposed Regardless of Environment
- **Severity & Layer:** `P2 — Minor` | `Frontend`
- **Locations:** `frontend/app/composables/checkout/useCheckoutFunnel.ts` (`L161-166`), `frontend/app/pages/checkout/index.vue` (`L43-52`), `frontend/app/pages/checkout/gateway.vue` (`L67-71`), `frontend/app/components/gateway/GatewayDevToolbar.vue`, `frontend/app/composables/checkout/useShaparakGateway.ts` (`L77`, `L89-103`)
- **Root Cause:** `executeOrderCreation` clears the cart before `await router.push('/checkout/success')`, relying strictly on `isSubmittingOrder` to prevent the empty-cart watcher (`checkout/index.vue:46`) from bouncing to `/cart`; meanwhile `gateway.vue` renders `<GatewayDevToolbar>` (with instant test-card autofill, `'12345'` OTP, and simulated payment approval) unconditionally without gating on dev/mock runtime config.
- **Fix Strategy:** Navigate first (`await router.replace('/checkout/success')`) then clear the cart, and gate `<GatewayDevToolbar>` behind explicit `runtimeConfig.public` dev/mock flags.

### `P2-06`: `ProductGallery.vue` Spinner Can Get Stuck on Cached Images & Stale `activeIndex`
- **Severity & Layer:** `P2 — Minor` | `Frontend`
- **Locations:** `frontend/app/components/product/ProductGallery.vue` (`L14-19`, `L35-45`, `L110`)
- **Root Cause:** `isImageLoading` is set to `true` initially and on every `activeIndex` change; cached images (or switching back to a preloaded URL) can miss `@load` re-triggering, and changing `props.images` (e.g., future color switch) does not reset `activeIndex` back to `0`.
- **Fix Strategy:** Check `imgRef.complete` on mount/`activeIndex` change and watch `props.images` to clamp/reset `activeIndex`.

### `P2-07`: Hardcoded Dummy Fallbacks in Filters, Admin Orders Drawer, Packing Slip & Review Replies
- **Severity & Layer:** `P2 — Minor` | `Frontend` + `Backend`
- **Locations:** `frontend/app/components/catalog/filters/FilterPanel.vue` (`L23-28`: `apparelCount: 16`, `accessoriesCount: 8`, `categoryCounts`), `frontend/app/components/ops/orders/AdminOrderDetailDrawer.vue` (`L339`, `L374`, `L378`, `L408`: `'۱۹۶۵۹۴۳۲۱۱'` / `'1965943211'` / `'مشکی'`), `frontend/app/components/ops/orders/AdminPackingSlipModal.vue` (`L18`: `'1965943211'`), `backend/app/api/v1/endpoints/reviews.py` (`L104`: `"۱۴۰۵/۰۷/۱۵"`)
- **Root Cause:** Remaining dummy defaults mask missing field states with plausible-looking production values (wrong postal code on packing slips, wrong color on order item rows, frozen Persian date on all review replies).
- **Fix Strategy:** Use neutral empty indicators (`'—'` / real dynamic dates in `reviews.py`) and zero counts (`0` / `{}`) as component prop defaults.

### `P2-08`: Synchronous `defineModel` Mutation & Stale Static Data Duplicating Settings
- **Severity & Layer:** `P2 — Minor` | `Frontend`
- **Locations:** `frontend/app/components/ops/settings/AdminSettingsBrandingTab.vue` (`L15-32`), `frontend/app/data/pages/home.ts` (`L1-7`: `'۲۰۲۶'`), `frontend/app/data/site.ts`, `frontend/app/data/value-props.ts`
- **Root Cause:** `AdminSettingsBrandingTab.vue:15` mutates `homeHero.value = { ... }` synchronously in `<script setup>` when undefined; static data files (`site.ts`, `value-props.ts`, `home.ts`) duplicate and drift from DB `SiteSetting` values.
- **Fix Strategy:** Initialize optional nested `homeHero` cleanly in the settings page/store before rendering, and read hero/contact/shipping copy strictly from `useSettingsStore`.

### `P2-09`: Global Image Optimization Disabled & Account Order Status Badge Missing States
- **Severity & Layer:** `P2 — Minor` | `Frontend`
- **Locations:** `frontend/nuxt.config.ts` (`L82`: `provider: 'none'`), `frontend/app/components/account/AccountOrdersTab.vue` (`L33`)
- **Root Cause:** Nuxt Image uses `provider: 'none'`, shipping full-resolution images without responsive sizing or modern compression; `AccountOrdersTab.vue:33` styles only `'delivered'` vs everything else (`bg-rose/10 text-rose`), styling cancelled and shipped orders identically.
- **Fix Strategy:** Use `getOrderStatusBadge(order.status)` from `~/utils/orders` in `AccountOrdersTab.vue`, and configure IPX or responsive image sizes.

### `P2-10`: `OtpCode` UUID Column Type Mismatch & `"None"` String Category Serialization
- **Severity & Layer:** `P2 — Minor` | `Backend`
- **Locations:** `backend/app/models/otp.py` (`L12`: `UUID(as_uuid=True)`), `backend/app/api/v1/endpoints/admin_products.py` (`L72`: `category_id=str(p.category_id)`)
- **Root Cause:** `OtpCode.id` uses `UUID(as_uuid=True)` while all `Base` models use `UUID(as_uuid=False)` (`str`); `_serialize_product` coerces nullable `p.category_id` with `str(None)` -> `"None"` when a product has no category.
- **Fix Strategy:** Standardize `OtpCode` on `Base` (`UUID(as_uuid=False)`), and serialize `category_id=str(p.category_id) if p.category_id else ""` (making `AdminProductResponse.category_id` optional).

### `P2-11`: Infra Env Defaults & Healthcheck URL Inconsistencies
- **Severity & Layer:** `P2 — Minor` | `Infra`
- **Locations:** `.env.example` (`L6`: `ENVIRONMENT=production`, `L46`: `USE_MOCK_PAYMENT=true`), `docker-compose.yml` (`L78`: `USE_MOCK_PAYMENT:-false`, `L113`: `http://localhost:3000/`), `frontend/Dockerfile` (`L43`: `http://127.0.0.1:3000/`)
- **Root Cause:** `.env.example` pairs `ENVIRONMENT=production` with `USE_MOCK_PAYMENT=true` (contradictory defaults for operators copying `.env.example`), and healthchecks vary between `localhost` and `127.0.0.1`.
- **Fix Strategy:** Set `.env.example` `ENVIRONMENT=development` (or `USE_MOCK_PAYMENT=false` in prod templates) and standardize container healthchecks on `http://127.0.0.1:3000/`.

### `P2-12`: Unpaginated Catalog Filtering & Redundant Initial Fetch in Shop
- **Severity & Layer:** `P2 — Minor` | `Frontend`
- **Locations:** `frontend/app/composables/catalog/useShopCatalog.ts` (`L76-97`, `L155`)
- **Root Cause:** Shop catalog loads all active products without `limit`/`page` and paginates client-side, increasing payload size and TTFB as SKU count grows, while watchers/SSR initialization risk duplicate requests.
- **Fix Strategy:** Once `P1-01` adds full server filtering & sorting, switch `useShopCatalog.ts` to server pagination using `X-Total-Count` / `ProductPageResponse`.

---

## 5. Backend Readiness Gaps for Upcoming Roadmap

Evaluating the existing schema (`backend/app/models/product.py`, `models/order.py`, `models/taxonomy.py`, `alembic/versions/*`) against the three upcoming business capabilities:

### A. Multi-Color Variants
1. **No Per-Color Media Relationship:** `Product.images` (`product.py:39`) is a single flat `Text` JSON/CSV column. There is no `ProductImage` table or `color_slug` / `variant_id` foreign key linking gallery images to a selected color swatch.
2. **Unnormalized / Duplicated Color & Size Definitions:** Color options exist simultaneously in `Product.colors` (JSON `L68`), `ProductVariant.color` + `color_hex` (`L92-93`), and `ProductVariant.attributes` (`L97`) with no `color_id` FK to `taxonomy_colors` (`CustomColor`) and no composite unique constraint `UNIQUE(product_id, color, size)` on `product_variants`.
3. **Dual Write Path Conflict (`P0-05`):** Neither `POST/PUT /api/products` nor `PATCH /api/admin/products` handles full variant-matrix upserts + color-image associations atomically.

### B. Inventory Management & Offline / In-Store Sales (POS)
1. **No Immutable Stock Movement Ledger:** Only mutable `ProductVariant.stock` and `reserved` integers exist (`product.py:87-88`). There is no `inventory_movements` table recording `delta`, `reason` (`online_sale`, `pos_sale`, `restock`, `return`, `adjustment`, `damage`), `reference_order_id`, `actor_user_id`, or `created_at` — making stock audits and shrink tracking impossible.
2. **Online Checkout Never Touches Stock (`P0-02`):** `POST /api/orders/create` ignores `variant_id` and `ProductVariant.stock`, guaranteeing overselling and negative/stale inventory once POS and online channels sell concurrently.
3. **No Sales Channel / Walk-In POS Order Model:** `Order` (`order.py:9-55`) assumes e-commerce shipping (`province`, `city`, `postal_address`, `postal_code` are all `nullable=False`, and `POST /api/orders/manual` hardcodes postal shipping & `"کارت به کارت / فیش بانکی"`). Offline/in-store POS requires nullable shipping fields when `sales_channel = 'in_store_pos'`, instant `DELIVERED` / paid checkout, optional guest phone or walk-in customer, POS terminal/cash/card tender split, and real line-item barcode/SKU scanning (`ProductVariant.barcode` column does not exist yet).

### C. Simple Accounting & Financial Reconciliation
1. **No Cost of Goods Sold (COGS) / Purchase Cost:** Neither `ProductVariant` nor `OrderItem` has a `cost_price_rial` (خرید / بهای تمام‌شده) column (`product.py:76-101`, `order.py:57-74`), so profit & gross margin cannot be computed historically when supplier prices change.
2. **No Persistent `payment_status` Column on `Order`:** `Order` tracks `OrderStatus` only (`order.py:32`) and infers `paymentStatus` in `_build_receipt_response` (`orders.py:97`), failing as soon as status moves to `SHIPPED` or `DELIVERED`. Manual POS, cash, card-to-card, partial payment, and refund/credit-note accounting require an explicit `payment_status` + normalized `financial_transactions` / `ledger_entries` table (cash in/out, gateway payout, carrier shipping expense vs charged shipping, tax/VAT, supplier payables, operating expenses).
3. **Unit Drift Risk (`_TOMAN` vs `Rial`):** Existing bugs like `FIXED_TOMAN` Rial/Toman mismatch (`P0-06`) demonstrate the need for an explicit convention (store all monetary amounts strictly as `*_rial: BigInteger` in DB and centralize Toman conversion strictly at DTO boundaries).

---

## 6. Recommended Fix Sequence (Logical Batches)

Execute fixes in the following dependency-safe order before starting Multi-Color Variants, POS Inventory, or Accounting work:

### Batch 1 — Emergency Security & Auth Lockdown (Blocks Exploitation)
1. **Backend AuthZ Enforcement (`P0-01`):** Add `Depends(require_admin)` to all admin routes in `orders.py`, `products.py`, `categories.py`, `coupons.py`, `articles.py`, `reviews.py`, `taxonomy.py`, `settings.py`; lock down `GET /api/orders/{id}` and scrub PII from unauthenticated `POST /api/orders/track`.
2. **Auth Token & Error Unification (`P0-02`, `P0-09`, `P1-10`, `P2-03`):** Update `get_optional_user` (`deps.py`) to read auth cookies, ensure `ops-guard.ts` verifies session before route entry, and standardize `extractApiErrorMessage` across frontend composables.

### Batch 2 — Financial, Payment & Inventory Integrity (Stops Revenue Loss & Overselling)
3. **Hardened Server Checkout (`P0-02`, `P0-06`, `P1-14`):** Route `POST /api/orders/create` through `order_service` using DB variant prices (`FOR UPDATE` stock reservation/deduction), unified `SiteSetting` shipping rates, single Rial/Toman coupon math via `coupon_service`, and removal of mock coupons (`KERAS10`/`WELCOME`/`KERAS20`) and fake auto-seeds.
4. **Hardened Payment Verification (`P0-03`, `P2-05`):** Bind `PaymentTransaction.amount_rial` to `order.total_amount_rial`, remove unverified client `"action": "success"` approval and `"KERAS-208314"` fallbacks, verify payments against SEP or explicit dev mock gate, and fix `_build_receipt_response` (`orders.py:97`) + add explicit `Order.payment_status`.
5. **Order Status/Refund Stock Lifecycle (`P1-04`, `P1-06`):** Populate `OrderItem.variant_id`, route admin status/refund actions through `admin_order_service` for transactional stock restoration, stop generating pre-shipment `TRK-*` barcodes and fake timelines, and make `setTrackingCode` non-optimistic until API confirmation.

### Batch 3 — Catalog, Variants & Taxonomy Unification (Prepares Multi-Color Variants)
6. **Single Category & Product/Variant Pipeline (`P0-05`, `P0-08`, `P1-02`, `P1-03`):** Unify `categories` + `taxonomy_categories`, consolidate product CRUD under authenticated `/api/admin/products` supporting `include_inactive`, full metadata, compare-at pricing, and declarative variant matrix upsert/creation; enforce `inStock = False` when variants are empty and default missing stock to `0`.
7. **Storefront Color + Variant Cart Selection (`P0-04`, `P1-01`, `P1-12`):** Add interactive color swatch selection on `[slug].vue`, pass canonical `variantId` in all cart/wishlist/lookbook quick-adds, implement backend SQL filtering (`size`, `color`, `badge`, multi-`category`, `bestseller`) + server pagination (`P2-12`), and remove `id || 1` coercions in `search.py` & `useShopTheLook.ts`.

### Batch 4 — SSR Hygiene, CMS Media & Admin Ops Accuracy
8. **SSR State Isolation (`P0-07`, `P1-08`):** Convert module-level `ref` caches (`useJournalArticles`, `useShopTheLook`, admin composables) to `useState`/`useAsyncData` + logout reset; restrict public `/api/articles` to `published`.
9. **Taxonomy, Media, Manual Orders & Overview Fixes (`P1-05`, `P1-07`, `P1-09`, `P1-11`, `P1-13`, `P1-15`):** Fix `taxonomy.py` entity return/update fields + conflict handling, upload article & lookbook images cleanly (fixing `storage.py` `.webp` transcoding/extension), add real product selection to `AdminManualOrderModal.vue`, wire `useAdminOverview.ts` to `/api/admin/analytics/dashboard`, and wire/clean simulated forms (`contact`, `careers`, `newsletter`) and dead port `8081` calls.

### Batch 5 — P2 Polish & Roadmap Foundations
10. **P2 Cleanup (`P2-01` .. `P2-11`):** Fix `OpsCommandPalette` `onUnmounted`, `useId()` in `SearchAutocomplete`, `CartDrawer` coupon row & re-validation, `ProductGallery` cached load check, hardcoded postal/count fallbacks, and `.env.example` / healthcheck config alignment.
11. **Database Migrations for Roadmap (Section 5):** Add `product_images` (`color_slug`/`variant_id`), `UNIQUE(product_id, color, size)`, `ProductVariant.cost_price_rial` + `barcode`, `inventory_movements` ledger, `Order.sales_channel` + `Order.payment_status` (nullable shipping for POS), and `ledger_entries` / expenses tables.
