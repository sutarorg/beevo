# BEEVO — Security

## Release-candidate addendum — 2026-12-13

**Decision:** **RELEASE CANDIDATE — BLOCKED**. This document records source boundaries; live Supabase, Storage, provider and deployment verification is still pending.

### Public seller-image delivery

Product originals remain private: new uploads use R2 logical bucket `r2-media`, while existing objects can remain in the private `product-media` bucket. Migration `007_public_product_image_delivery.sql` grants anonymous/authenticated execution only for `get_public_product_images(uuid[])`, which returns image metadata for products that pass `is_public_product()` and deliberately omits `storage_path`, bucket name and seller filename. Public pages use `/api/storefront/images/{imageId}/` rather than a public Storage/R2 URL.

That server-only route uses `SUPABASE_SERVICE_ROLE_KEY` exclusively on the server, re-checks product eligibility, verifies the generated store/product path prefix, downloads from the private bucket and streams only the image. It returns generic 404/503 responses with a bounded correlation ID and redacted structured logging. No Storage policy was added for anonymous reads, and `digital-assets` remains private. Apply and test migration 007 before launch; source review is not a live RLS/Storage result.

### Recovery and diagnostics

`app/error.tsx` and `app/global-error.tsx` provide retry/home recovery without rendering stack traces or provider payloads. JSON API errors carry `request_id` and `x-request-id` with `cache-control: no-store`; the client-visible message is a safe contract. Operational logs use event/request IDs and avoid request bodies, cookies, tokens and payment payloads.

## Identity and sessions

- Supabase Auth is the identity provider. `@supabase/ssr` stores auth state in cookies shared by browser/server.
- Next 16 `proxy.ts` refreshes sessions with `auth.getClaims()` on navigation. Protected pages and API routes call `auth.getUser()` before authorizing or reading seller data. `getSession()` is never used as an authorization decision.
- `auth/callback` exchanges PKCE codes server-side. `next` redirect values are restricted to internal paths; no external/open redirects.
- Email verification is required in the normal flow. Password reset requires the callback-created recovery session and signs out after updating the password. Expired/invalid reset links return a generic error.
- Supabase session cookies are written through `setAll` in route handlers/proxy. Server Components catch the immutable-cookie case; they do not attempt to forge a session.

## Authorization and tenant isolation

- Browser requests never choose `user_id`, `owner_id`, store role or tenant scope. The server derives the current user; the database derives ownership from `auth.uid()` and `store_members`.
- One store per account is a database `UNIQUE(owner_id)` constraint. Slugs have a lower-case unique index, format check and server+SQL reserved-route validation.
- `create_store_for_current_user()` is `SECURITY DEFINER`, fixed `search_path`, callable only by `authenticated`, and accepts no owner ID. It atomically creates the store, owner membership, settings and optional first product.
- `is_store_member()`/`is_store_owner()` are fixed-search-path `SECURITY DEFINER` helpers. Every merchant policy is scoped through them or a parent row's store.
- RLS is enabled on profiles, stores, members, settings, drafts, catalogue, customer/order, subscription, analytics and storage objects. Seller A cannot select or mutate Seller B's rows through the anon/authenticated API.
- Anonymous reads are limited to explicitly published stores/settings/active catalogue rows. No anonymous policy exists for private customer, order, payment, webhook, outbox or audit data. A Phase 2 store is `unpublished` and cannot accept new orders.

## Inputs and browser boundaries

- Auth, profile and onboarding JSON is validated again on the server with bounded lengths, email/password rules, Indian E.164 normalization, slug allow-list/reserved routes, plan allow-list and exact rupee-to-paise conversion.
- Mutation endpoints require a same-origin `Origin` header as a CSRF boundary and use `SameSite` Supabase cookies. Production deployment should add edge rate limiting/WAF rules for signup, login, resend and reset endpoints.
- Client forms disable buttons during requests, but duplicate protection is also server/database-side: unique ownership/slug constraints and idempotent existing-store response.
- Duplicate signup and password recovery avoid leaking account existence where Supabase permits. Login gives a useful unverified-email message but does not expose profile data.
- API responses expose only minimal current-user/profile fields, never access/refresh tokens, raw Auth metadata, service credentials or arbitrary role claims.

## Secrets and service role

- `NEXT_PUBLIC_SUPABASE_URL` and publishable/anon key are browser-safe. `SUPABASE_SERVICE_ROLE_KEY`, Razorpay secrets and Resend keys are server-only and never prefixed `NEXT_PUBLIC_`.
- `createAdminClient()` fails in a browser and is not used for normal seller operations. The current webhook, settlement, admin and job routes use it only at explicit server-side boundaries after authentication, constant-time token/HMAC checks and input validation.
- `.env.example` contains names only. Rotate any secret that reaches a client bundle or repository.

## Storage

- Seller logos use private Cloudflare R2 (`r2-media`) when configured, with the private `store-assets` bucket as a legacy fallback. The upload endpoint byte-validates JPG/PNG/WebP, limits files to 2 MB, names objects under the caller's store ID, verifies the owner-scoped database update, and removes the old object only after the new path is saved.
- Legacy Supabase Storage object RLS checks the first path segment against a store the authenticated caller belongs to. R2 objects remain private; seller access uses short-lived signed URLs and storefront images use an eligibility-checked server route.

## Product rules

- Razorpay is implemented as an isolated BEEVO subscription boundary only; it is never used for seller-order payments. Amounts are server-read integer paise from `subscription_plans`.
- WhatsApp is a customer-controlled handoff: the customer presses send. BEEVO never claims opening WhatsApp means delivered/read.
- No free plan/trial, no fake stats/reviews, and no automatic publication without a verified active subscription.

## Operational verification still required

The code and migrations are present, but this sandbox has no Supabase project credentials and the Supabase connector is off. Before production, apply migrations 001–016 in an isolated non-production project, inspect policies and function grants with a service-role/admin review, execute cross-tenant/payment/webhook/outbox/job/image-delivery tests, configure Auth redirect URLs/email/provider resources, run the browser and responsive checks, and rotate test credentials.

## Phase 3 product, media and inventory boundaries

- Product routes resolve the authenticated caller with `auth.getUser()` and `store_members`; no request body can select a seller, user, role or tenant. Postgres product/category constraints and RLS remain authoritative even if a route is bypassed.
- Products accept only `physical`, `digital` or `hybrid`; URLs are lower-case store-scoped slugs; money and stock are bounded integers. Compare-at prices cannot be below current prices. Product options are relational and seller-defined; attributes and customer input fields are separate and never silently become variants.
- Product creation is the `create_product_graph()` transaction. Variant generation creates only bounded Cartesian combinations or a `default` optionless variant, archives stale combinations, and rejects duplicate/invalid mappings. Direct variant table writes are not granted to authenticated members; prices/availability/image references go through `set_product_variant()`.
- `adjust_variant_inventory()` locks the variant row and writes immutable `inventory_changes` with before/after values, delta, reason and actor. Confirmed orders are the only order-driven stock-decrement boundary; carts, page views and WhatsApp opens never decrement stock, and retries are idempotent.
- `product-media` and `digital-assets` are private Storage buckets. Upload routes use server-generated random paths, actual byte signatures, dimensions and size limits; browser MIME declarations and filenames are not trust boundaries. Seller responses use short-lived signed URLs. Digital assets have no public Storage or database policy and V1 fulfilment is manual through WhatsApp.
- Product images remain private Storage objects in V1. The public storefront can show eligible image bytes only through the server delivery route after `is_public_product()` passes; the metadata RPC and HTML do not expose unsigned object paths. Private digital files have no public delivery path.
- Publication/archive transitions use database RPCs. Public RLS excludes drafts, archived products, unavailable products, ineligible stores and products without a sellable active variant. Historical product/order meaning is protected by order-item snapshot columns for Phase 4.

## Phase 3 live verification still required

Migrations 001–016 have not been applied in this sandbox. After Supabase is enabled and a non-production project is configured, separately verify: migration success in filename order; owner/member/cross-tenant product/category/option/variant reads and writes; the Phase 6 cross-table integrity guards; the Phase 7 metadata-only image RPC and private server delivery route; slug conflicts; private Storage upload/replace/delete/reorder/primary paths; MIME/size rejection; signed-URL expiry; public unpublished/archive/unavailable filtering; option-combination rejection; default variants; concurrent inventory locks/history; fixed-plan protection; subscription settlement/expiry/reconciliation; and snapshot preservation fixtures; retained product-media API contracts, entitlement gates, manual-access source tracking and provider/seller ledger separation. Do not treat local typecheck/build/unit tests as live RLS, Storage, provider or cron acceptance.

## Phase 4 order, checkout and analytics boundaries

- Public storefront routes call `is_public_store()` even when a seller session is present, so member RLS cannot accidentally turn an unpublished catalogue into public output. Product/category queries additionally require publication, active/available state and a sellable variant. Private profiles, internal seller fields, customers, orders, payment/subscription rows, Storage paths and digital assets have no anonymous policy.
- The browser cart stores only convenience IDs, quantities, option IDs, custom-input values and display hints. The order API/database RPC ignores display prices/totals and derives the store from the slug plus public lifecycle eligibility. It validates same-store product/variant ownership, publication/archive/availability, exact option combinations, customer fields and physical/digital fulfilment requirements.
- `create_guest_order()` is atomic and idempotent on `(store_id, idempotency_key)` with a request fingerprint. It locks variants for a final authoritative read, creates immutable product/variant/option/input/price snapshots and a private customer/order record, then writes a `NEW` event. It never decrements stock. An opaque public reference is not sufficient to read an order; the separate random confirmation token is required and its hash is stored.
- `confirm_order()` and `transition_order_status()` are the only order status mutation boundaries. They derive the seller from `auth.uid()`/`store_members`, use row locks and deterministic item order, reject invalid transitions/insufficient stock, decrement tracked inventory only at `CONFIRMED`, append immutable inventory history and append an event for every status change. Retries of an already confirmed order do not decrement twice; cancellation restoration is transactional.
- Phase 4 replaces member CRUD policies on customer/order/item/event tables with member `SELECT` only. Browser clients cannot forge customer snapshots, order totals/statuses, order events or inventory history. Seller APIs use explicit column lists and never return the private confirmation token.
- WhatsApp is a customer-controlled URL handoff created from persisted order snapshots. The app does not send messages or claim sent/delivered/read/confirmed status. No payment is collected for seller-customer orders; Razorpay remains a separate BEEVO subscription boundary.
- Public analytics is a narrow security-definer function, not a table insert endpoint. It accepts five client funnel event names, an opaque non-PII hex visitor key and one validated product slug; the authoritative `order_created` event is written only inside the order RPC. It strips all other metadata and caps events per visitor/store/day. Seller analytics returns aggregate counts only. This is an abuse-control baseline; edge/WAF rate limiting is still required before launch.

## Phase 5 subscription and provider security

- Razorpay is an isolated BEEVO merchant-subscription provider. Phase 4 seller-customer orders have no payment columns and never call Razorpay.
- The plan table is constrained to exactly three positive INR terms. The browser sends only a plan ID; server/database reads the amount in paise. Razorpay orders are one-time manual-renewal orders with partial payment disabled; no automatic recurring mandate is created.
- The checkout callback is not trusted. The server checks the HMAC over `order_id|payment_id`, fetches the Razorpay order/payment with server credentials, checks exact provider IDs, amount, currency and provider status, then calls a service-role settlement RPC. A failed/tampered/mismatched callback cannot activate access.
- The webhook handler verifies the HMAC over the exact raw body, uses a unique provider event ID/body digest, sanitizes card/customer fields, and uses a database state machine. Captured/refunded/previously verified state cannot be overwritten by an older failure; duplicate and out-of-order deliveries are safe.
- Period arithmetic uses calendar months. The expiry job changes only access/lifecycle state and preserves account, catalogue, media, customers and orders. Public store reads and `create_guest_order()` independently require a future active subscription, so a missed scheduler does not reopen purchases.

## Phase 5 admin/email/job/analytics security

- `/admin` and `/api/admin/*` use `auth.getUser()` plus the server-only `admin_users` registry. The first admin requires a verified logged-in user and a deployment-provided one-time `ADMIN_BOOTSTRAP_TOKEN`; no password is hardcoded, and no impersonation route exists.
- Privileged lifecycle/subscription interventions require a bounded reason and are performed by security-definer service-role functions. `audit_logs` has a database append-only trigger. Audit payloads exclude secrets, API keys, webhook signatures, card numbers and full payment credentials.
- Contact requests are server-validated, rate-limited with an HMAC-derived request key, honeypot-filtered and persisted before Resend delivery. `RESEND_API_KEY`, sender configuration and contact recipient are server-only. The outbox claim/ack/retry state prevents a provider outage from losing a support message.
- Scheduled jobs accept only a constant-time checked `JOB_RUNNER_TOKEN`/`CRON_SECRET`, write `job_runs`, use row-lock claims and bounded retries, and do not expose a browser trigger. Vercel cron is configuration only; live scheduling is not verified in this sandbox.
- Analytics public writes are allow-listed, rate-limited and stripped to a product slug plus opaque visitor key. Authoritative order and seller-confirmation events are server/database-written. Seller reads use `is_store_member()` and aggregate counts; no cross-tenant raw event or customer data is returned.
