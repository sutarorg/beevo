# BEEVO — API Contracts

All paths below are shown without a trailing slash; Next accepts the configured trailing-slash form. JSON mutations require a same-origin `Origin` header and use the Supabase SSR cookie session. The server derives the caller from `auth.getUser()`/`auth.uid()`; clients never send a user ID or role.

## Stable error envelope

```json
{ "error": { "code": "validation_error", "message": "...", "field": "email" } }
```

`field` is optional. Statuses: `400` validation, `401` unauthenticated, `403` CSRF/permission, `404` missing, `409` ownership/slug conflict, `503` missing backend configuration, `500` unexpected server error.

## Auth

### `POST /api/auth/signup`

Request:

```json
{ "fullName": "Asha Rao", "email": "asha@example.com", "whatsappNumber": "9876543210", "password": "...", "passwordConfirmation": "..." }
```

Server validates the fields, normalizes the Indian number to `+91…`, calls Supabase Auth `signUp`, and sends the verification redirect to `/auth/callback/?next=/onboarding/`. The database `auth.users` trigger creates/upserts the profile. It does not create a store before onboarding.

Success `201`:

```json
{ "ok": true, "verificationRequired": true, "redirect": "/verify-email/" }
```

If email confirmation is disabled in a test project, `verificationRequired` is false and the redirect is `/onboarding/`. Existing-email responses are `409 email_exists` when Supabase exposes the duplicate signal; reset/login remain the non-enumerating recovery paths.

### `POST /api/auth/login`

Request `{ "email": "…", "password": "…", "next": "/onboarding/" }`. The server calls `signInWithPassword`, writes SSR session cookies, rejects unverified email, and accepts only a safe internal `next` path. Success `{ "ok": true, "redirect": "/onboarding/" }`. The protected page/API then decides whether the account has a store.

### `POST /api/auth/logout`

No body. Calls `signOut()` on the cookie client and clears the local session. Success `{ "ok": true, "redirect": "/login/" }`.

### `POST /api/auth/resend-verification`

Request `{ "email": "…" }`. Calls Supabase `auth.resend({ type: "signup" })`. Success is intentionally generic to avoid email enumeration.

### `POST /api/auth/forgot-password`

Request `{ "email": "…" }`. Calls `resetPasswordForEmail` with `/auth/callback/?next=/reset-password/`. Success is the same generic shape whether or not the address exists.

### `POST /api/auth/reset-password`

Request `{ "password": "…", "passwordConfirmation": "…" }`. Requires a valid callback-created recovery session, calls `auth.updateUser`, signs out the recovery session, and returns `{ "ok": true, "redirect": "/login/?reset=success" }`. Missing/expired token is `401 invalid_reset_token`.

### `GET /auth/callback`

Exchanges the Supabase PKCE `code` for a cookie session. `next` is allow-listed to internal paths; external/open redirects are rejected. Errors return to `/verify-email/` with a generic state.

### `GET /api/me`

Requires the current Auth user. Returns a minimal current-user/profile shape:

```json
{
  "user": { "id": "…", "email": "…", "emailConfirmedAt": "…" },
  "profile": { "id": "…", "email": "…", "full_name": "…", "whatsapp_number": "…", "avatar_url": "https://signed.example/…" }
}
```

Raw Auth metadata, tokens and roles are not returned.

### `PATCH /api/profile`

Request may contain `{ "fullName": "…", "whatsappNumber": "…" }`. Updates only the row whose ID is the validated current user. No arbitrary profile ID is accepted.

### `POST/DELETE /api/profile/avatar`

Multipart `POST` accepts one byte-sniffed JPG, PNG or WebP up to 4 MB. The object is private in `profile-assets` or the logical private R2 bucket, and the response contains only a short-lived signed `avatarUrl`; raw storage paths never reach the browser. `DELETE` clears only the authenticated caller’s avatar metadata and performs best-effort object cleanup.

## Onboarding

### `GET /api/onboarding`

Requires Auth. Returns the current user email/verification state, the caller's private draft, and at most the caller's own store. It never accepts an owner ID.

### `POST /api/onboarding` — save a step

Request fields are the camel-case form fields: `businessName`, `businessCategory`, `contactPerson`, `storeName`, `slug`, `storeDescription`, `whatsappNumber`, `contactEmail`, `contactPhone`, `firstProduct`, `selectedPlanId`, `currentStep`. Use `action: "draft"` (default). The row is upserted under the server-derived `auth.uid()`.

`firstProduct` is either `null` or `{ "product_type": "physical"|"digital"|"hybrid", "name": "…", "description": "…", "price": "799" }`. Prices are converted to integer paise server-side.

Success: `{ "ok": true, "saved": true, "currentStep": 2 }`.

### `POST /api/onboarding` — complete

Send the same fields with `action: "complete"`. The route merges the saved draft and validates all required fields, then calls the atomic `create_store_for_current_user` RPC. The selected plan is validated against `subscription_plans` but does not activate payment/subscription.

Success `201`:

```json
{ "ok": true, "store": { "store_id": "…", "store_slug": "asha-rao", "lifecycle_status": "unpublished" }, "redirect": "/dashboard/" }
```

Repeated completion after a successful first request returns the existing caller-owned store rather than creating a second one. Slug/owner races return `409 store_conflict`.

### `GET /api/onboarding/slug?slug=asha-rao`

Requires Auth, validates format/reserved routes, checks the database for availability, and returns `{ "slug": "asha-rao", "available": true }`. The RPC/database unique index is authoritative for concurrent requests.

### `POST /api/onboarding/logo`

Requires verified Auth and a caller-owned store. Multipart field `file`, limited to byte-validated JPG/PNG/WebP and 2 MB. New deployments upload to private Cloudflare R2 when all `R2_*` variables are configured; otherwise they use the legacy private `store-assets/{store_id}/…` bucket. The owner-scoped database update records both `logo_path` and `logo_storage_bucket`, removes the previous object only after the new path is saved, and returns a request-correlated error if the update affects no row.

### `PATCH /api/store/lifecycle`

Request `{ "status": "paused" }` (or another allowed lifecycle state). The server resolves the caller's only store, requires a future active subscription for this seller workspace, and calls the owner-only `transition_store_lifecycle` RPC. It never accepts a store ID. Publishing is also rejected unless a verified active subscription exists; suspended stores require support review. Renewal and first-payment recovery use the subscription/onboarding routes instead.

## Protected page routes

- `/onboarding/` calls `getUser()` and redirects anonymous visitors to `/login/`.
- `/dashboard/` and all former nested seller paths resolve through the dynamic protected maintenance boundary. Non-subscription paths retain the active seller-workspace gate; `/dashboard/subscription/` requires verified Auth for renewal-return semantics. The boundary renders no seller data or dashboard forms.
- `/store/{slug}/` uses public RLS and returns only published stores. Unpublished/expired/suspended stores are not public.

## Phase 5 subscription contracts

- `POST /api/subscriptions/orders`: accepts only a fixed plan ID after seller authentication, reads the authoritative amount from `subscription_plans`, and creates a Razorpay order server-side.
- `POST /api/subscriptions/verify`: accepts the provider callback only after same-origin/authentication checks, verifies the signature and provider order/payment/amount/currency state, then settles through the service-role database boundary.
- `POST /api/webhooks/razorpay`: verifies the exact raw-body signature, deduplicates the provider event and applies the database subscription state machine.
- `POST /api/jobs`: requires the protected runner token and executes expiry, reconciliation, outbox, cleanup and aggregate jobs with persisted run state.
- `POST /api/store/[slug]/orders` (Phase 4): accepts guest cart references, necessary customer details and an idempotency key; validates the eligible catalogue and returns a token-protected confirmation path plus truthful encoded `wa.me` handoff. Customer presses Send; it is not a confirmation receipt.
- `GET /api/orders` and `GET/PATCH /api/orders/[id]` (Phase 4): tenant-scoped seller list/detail/search/filter and status/event-history operations. The server derives the store from the authenticated membership; no browser store ID is accepted.
- `POST /api/store/[slug]/analytics` and `GET /api/analytics` (Phase 4): allow-listed non-PII public funnel writes and aggregate seller reads.
- Razorpay subscription endpoints remain separate from seller-customer orders and are only for BEEVO plans.

## Phase 3 retained product-management contracts

The former seller product-management UI is retired, but these mutation/read routes remain server-side contracts for future consumers and public-storefront dependencies. All mutation routes require same-origin cookies, resolve the caller's store server-side and rely on RLS. Product/category IDs are path references, not ownership authority.

| Route | Contract |
|---|---|
| `GET/POST /api/products` | Seller graph list or atomic create. Create accepts `physical`, `digital`, or `hybrid`; store-scoped slug; description/category; integer paise price; optional compare-at/SKU; availability/inventory tracking; relational options and informational attributes; allowlisted `storefrontTemplate`, `ctaAction` and bounded `sizeChart`. New products are drafts. |
| `GET/PATCH/DELETE /api/products/:id` | Tenant-scoped graph read/update or soft archive. PATCH persists the same allowlisted storefront template/CTA and bounded size-chart fields. Delete never removes historical product rows. |
| `PATCH /api/products/:id/publication` | `draft`, `published`, or `archived`; publication is database-gated and public visibility additionally requires an eligible store and sellable variant. |
| `GET/POST/PATCH /api/categories` and `PATCH/DELETE /api/categories/:id` | Store-scoped category CRUD, slug conflict handling, publication/archive status and soft archive. `PATCH /api/categories/reorder` uses an atomic ordered ID list. |
| `GET/POST/PATCH /api/products/:id/media` | Multipart byte-sniffed private image/video upload/list/reorder, signed seller URLs, max 20 media items, image/video byte limits and ownership checks. `/media/:mediaId` supports primary selection, alt-text update and removal. The legacy `/images` contract remains for old image-only clients. |
| `GET/POST/DELETE /api/products/:id/digital-assets` | Private digital asset upload/list/removal, signed seller URLs, 50 MB byte/content limit; V1 fulfilment remains manual. |
| `/api/products/:id/options` and `/options/:optionId/values` | Seller-defined option/value CRUD/archive, case-insensitive duplicate rejection and Cartesian-product limit. |
| `/api/products/:id/variants*` | Valid combination generation, variant price/SKU/availability/image updates, atomic inventory adjustments and immutable history reads. |
| `/api/products/:id/attributes` and `/input-fields` | Informational attribute replacement and separate customer-input field management; neither changes variant combinations. |

Prices are bounded integer paise only. Browser-declared MIME types, filenames, user IDs, store IDs, roles, prices and stock are not authoritative.

## Phase 4 public storefront and checkout

All public storefront pages use one shared implementation with server-allowlisted Product Studio presentation classes; there are no theme IDs, seller-authored templates, marketplaces or arbitrary selectors.

| Route | Contract |
|---|---|
| `GET /api/store/:slug/availability` | Returns only a state label: `published`, `unpublished`, `paused`, `subscription_expired`, `suspended`, `setup_incomplete` or `not_found`. It returns no seller/profile/subscription detail; suspension has no reason. |
| `GET /store/:slug` | Reads only an eligible published store, its published categories and products with active/sellable variants. Private seller profiles, unpublished/archive rows, digital files, private media and subscription/payment fields are not returned. |
| `GET /store/:slug/products/:productSlug` | Reads one eligible published product, active public attributes, purchase options/values, customer-input fields and sellable variants. The page never receives private Storage paths or digital asset contents. Product Studio fields render only through the allowlisted template/CTA/size-chart contract. |
| `GET /api/storefront/images/:imageId` and `/api/storefront/media/:mediaId` | Server-only, eligibility-checked streaming routes for private public-product image/video objects. The metadata RPC exposes only safe media metadata; bucket/path values remain private and ineligible products fail closed. |
| `GET /store/:slug/collections/:categorySlug` | Filters the same public catalogue by one published, non-archived category. |
| `GET /store/:slug/cart` | Browser-local convenience state only. It stores catalogue IDs and display hints; it never reserves/decrements stock and does not establish an order. |
| `POST /api/store/:slug/orders` | JSON `{ items: [{ productId, variantId, optionValueIds, quantity, customInputs }], customer: { name, whatsappNumber, email?, notes?, deliveryAddress? }, idempotencyKey }`. The API/database boundary re-reads ownership, publication, options, input fields, prices, availability and stock. Physical/hybrid items require a complete address; digital-only items do not. Prices/totals sent by a browser are ignored. |
| `GET /store/:slug/order-confirmation/:reference?token=...` | Token-protected safe summary only. The token is returned once by order creation and is required in addition to the non-secret reference. It does not expose phone, email, notes, address or private assets. |

A successful order response is `{ ok, order: { reference, status: "NEW", subtotalPaise, totalPaise, fulfilmentType }, confirmationPath, whatsappUrl, whatsappMessage, customerMustPressSend: true }`. The persisted message uses item snapshots and the seller WhatsApp number. Opening `wa.me` is only a customer-controlled handoff: BEEVO does not claim that a message was sent, delivered, read or confirmed.

## Phase 4 retained seller order operations

The former seller order-management UI is retired; these server routes remain tenant-scoped contracts for a future consumer. `GET /api/orders?status=...&search=...&page=...` returns only the current member's store orders. Search is limited to the safe reference and seller-visible customer contact fields. `GET /api/orders/:id` returns seller-visible customer details, immutable item snapshots and append-only events. `PATCH /api/orders/:id` accepts only `NEW`, `CONFIRMED`, `PROCESSING`, `COMPLETED` or `CANCELLED` and calls `transition_order_status()`; invalid jumps and cross-tenant IDs fail. Confirmation locks tracked variants and writes inventory history. New carts, checkout starts and WhatsApp opens never decrement.

`POST /api/store/:slug/analytics` accepts only client events `store_view`, `product_view`, `add_to_cart`, `checkout_started` and `whatsapp_opened`, plus a generated opaque visitor key and an optional product slug. `order_created` is written only by the atomic order RPC. It rejects PII/arbitrary payloads and applies a database per-visitor/day cap. `GET /api/analytics` returns counts by event type for the seller; raw analytics payloads and customer/order PII are not returned.

## Phase 5 platform contracts

### `POST /api/subscriptions/orders`

Same-origin, verified authenticated seller. Request is `{ "planId": "monthly|quarterly|annual" }`; no amount, currency, store ID or user ID is accepted. The server reads the fixed plan row, creates a Razorpay INR order with `partial_payment: false`, persists a pending `subscription_payments` row and returns `orderId`, `paymentId`, `amountPaise`, `currency`, public `keyId` and plan display metadata. It never creates a Razorpay recurring subscription or mandate.

### `POST /api/subscriptions/verify`

Same-origin authenticated seller. Request is `{ "razorpayOrderId", "razorpayPaymentId", "razorpaySignature" }`. The server verifies the checkout HMAC with the server secret, confirms the order belongs to the caller's store, fetches both Razorpay entities, and checks exact payment/order IDs, fixed amount, `INR` and provider status. Only then can the service-role settlement function record captured state and activate/extend a period. A browser callback by itself cannot activate access.

### `GET /api/subscriptions`

Returns the caller's store subscription periods and sanitized payment history (amount/currency/status/provider IDs/timestamps), never signatures, card data or webhook bodies. Expiry and lifecycle status are server/database-derived.

### `POST /api/webhooks/razorpay`

Public provider endpoint. Reads the exact raw body, verifies `x-razorpay-signature`, derives a validated event ID (or exact-body digest for legacy fixtures), strips card/customer fields, and sends supported payment events to the idempotent SQL processor. Duplicate/old/unrelated/rejected valid deliveries receive a durable 2xx acknowledgement; invalid signatures receive 401.

### `POST|GET /api/jobs/?job=...`

Requires `Authorization: Bearer JOB_RUNNER_TOKEN` or `x-beevo-job-token`; missing configuration/token is rejected. Supported jobs are expiry, reconciliation, email retry, upload cleanup, analytics aggregation and `all`. Each run is written to `job_runs`; claims, provider reconciliation, outbox ack/failure and rollups are retry-safe.

### `POST /api/contact`

Same-origin public form. Accepts bounded name/email/optional subject/message plus a non-persisted honeypot. The route hashes the request address with a server secret, then calls the server-only contact RPC. The submission is stored before its Resend outbox message; hourly/IP+email abuse counters return 429 without exposing database details. Delivery is to `tejassutar.business@gmail.com`; Resend failure remains queued with exponential retry state.

### Admin

`/api/admin/bootstrap` requires a verified Auth account and `x-beevo-admin-bootstrap-token` matching the server's one-time `ADMIN_BOOTSTRAP_TOKEN`; it can only create the first enabled admin. `/api/admin/overview` and `/api/admin/actions` require the server-side `admin_users` registry. Actions are bounded lifecycle or fixed-term interventions with a reason and audit entry. There is no impersonation endpoint.

### Analytics

`GET /api/analytics?days=7|30|90` returns only aggregate counts for the caller's store. `store_view`, `product_view`, `add_to_cart`, `checkout_started` and `whatsapp_opened` originate from the allow-listed public RPC; `order_created` originates inside `create_guest_order`; `seller_confirmation` originates from a database status trigger. No synthetic metrics are inserted for display.
