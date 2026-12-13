# BEEVO — Memory

## Current phase and branch

**Phase 6 — final hardening and release audit** is implemented in this working tree on active branch `arena/805e7dc0-beevo`, based on main merge commit `002ad7593f8bfca9d38ef538f573d6e76db18e3f`. Phases 1–5 source work is retained; live database/provider/deployment/browser acceptance remains pending.

Supabase and Vercel are off for this conversation. No migration has been applied, no live RLS/Storage/Auth/concurrency result is claimed, and no production resource may be used. Turn on/configure Supabase before live verification.

## Preserved Phase 1/2 rules

- Plus Jakarta Sans, forest/lime palette, rounded cards/buttons, inline SVG icons, responsive/accessibility conventions and one default storefront theme remain the design baseline.
- Auth uses Supabase SSR cookies; protected server pages/API routes call `auth.getUser()`. The browser never supplies an authoritative user ID, owner ID, store ID, role, price, plan amount or subscription state.
- V1 is one store per account, with `store_members` as the tenant relation and RLS as the enforcement boundary. New stores are unpublished until verified subscription lifecycle rules allow publication.
- BEEVO plans are fixed at ₹299 / ₹799 / ₹2,499 in integer paise, with no free trial. Razorpay is only for BEEVO subscriptions, never seller-customer orders.
- WhatsApp is a customer-controlled handoff. Opening WhatsApp is not an order confirmation, delivery or read receipt.

## Phase 3 implementation

### Database

- Migration: `supabase/migrations/003_phase3_product_management.sql`, after 001 and 002.
- Products support constrained `physical`, `digital`, `hybrid` types, store-scoped slugs, descriptions/categories, `draft`/`published`/`archived` status, bounded integer-paise base/compare-at prices, SKU, inventory tracking, availability and timestamps.
- Categories support store-scoped slugs, publication status, order and soft archive/restore. Product/category slug conflicts are database unique conflicts.
- Relational seller-defined options/values allow zero, one or many options. `generate_product_variants()` creates valid bounded Cartesian combinations and a `default` optionless variant; stale combinations are made inactive rather than deleted. Duplicate/invalid combinations are rejected.
- `product_variants` supports per-variant SKU, integer price/compare-at, stock, availability, active/default state and product image reference. Direct authenticated member variant writes are not granted; `set_product_variant()` is the update boundary.
- Informational `product_attributes` and customer `product_input_fields` are separate from purchase options.
- `inventory_changes` records immutable delta/before/after/reason/actor history. `adjust_variant_inventory()` locks the variant row and rejects negative stock. No cart/page-view/WhatsApp decrement exists.
- `order_items` has product/variant/option snapshot columns, populated by the Phase 4 guest-order RPC for every new order.
- RPCs include atomic product creation, variant generation/update, publication/archive, category publication/reorder, attribute replacement, image primary/reorder and inventory adjustment. Security-definer functions fix `search_path`, derive `auth.uid()` and validate store membership.

### Server APIs and validation

- `lib/products.ts`, `lib/product-validation.ts`, `lib/media.ts`, `lib/digital-media.ts`, `lib/server/store.ts`, and `lib/server/products.ts` contain shared limits/types, byte sniffing, safe filenames, membership resolution and tenant-scoped product graph reads.
- `/api/products`, `/api/products/[id]`, publication, categories, options/values, variants/generation/update, inventory, attributes, input fields, images and digital-assets are authenticated same-origin APIs. They resolve the caller's store server-side and use RLS.
- Product creation calls `create_product_graph()` transactionally. Prices use bounded integer paise; compare-at cannot be lower. Option count/Cartesian limits are capped at 256 variants.
- Product images use private `product-media`, byte-signature JPG/PNG/WebP detection, dimensions, actual-size limit 6 MB, random server paths, replacement/remove/reorder/primary flows and one-hour seller signed URLs.
- Digital assets use private `digital-assets`, byte/content sniffing, actual-size limit 50 MB, random paths, seller signed URLs and remove flow. V1 fulfilment stays manual through WhatsApp; digital assets are never public.

### Frontend

- `/dashboard/products/` is persisted product management with search/status filters and archive-safe publication actions.
- `/dashboard/products/new/` creates a real Supabase product draft with inventory tracking enabled by default. `/dashboard/products/[id]/` edits core details/category/pricing, private images/assets, options, variants/inventory, attributes and input fields.
- `/dashboard/categories/` manages persisted categories, status, soft archive/restore and atomic reorder.
- `/store/[slug]/` reads persisted eligible products/variants through public RLS and excludes unpublished/archived/unavailable/non-sellable products. It renders a truthful WhatsApp enquiry CTA and no automatic digital fulfilment promise.

### Phase 4 implementation

- Migration: `supabase/migrations/004_phase4_orders_checkout.sql`, after 001–003. It adds safe order references, idempotency and confirmation tokens, customer/order snapshots, uppercase seller lifecycle statuses, immutable item/event/inventory history, public analytics rate limits and server RPCs.
- `create_guest_order()` is the anonymous/authenticated server boundary. It resolves the store by slug, requires `is_public_store()`, validates current product/variant/options/input fields, re-reads integer-paise price/availability/stock under deterministic variant locks, requires a physical address for physical/hybrid items, and inserts customer/order/items/event snapshots atomically. It never decrements stock.
- Guest checkout uses `/store/{slug}/cart/` and `/store/{slug}/checkout/`, with local browser state treated as display-only. The API is `/api/store/{slug}/orders/`; `idempotency_key` plus a request fingerprint makes retries safe. A token-protected `/store/{slug}/order-confirmation/{reference}/` exposes only the safe order summary.
- WhatsApp handoff is generated from persisted item snapshots and the seller number as an encoded `wa.me` URL. It is explicitly a customer-controlled request; opening WhatsApp is never status confirmation, sent, delivered or read.
- `confirm_order()` is the only order confirmation path. It locks tracked variants, checks quantities, decrements inventory and writes immutable `inventory_changes` with `order_id`; `transition_order_status()` records every allowed seller transition and restores tracked stock for a later cancellation. Cart, page-view, analytics and WhatsApp paths never decrement.
- `/dashboard/orders/`, `/api/orders` and `/api/orders/{id}` provide tenant-scoped seller list/detail/search/filter/status/event-history operations. `/api/store/{slug}/availability` returns only a lifecycle state label with no suspension reason. `/api/store/{slug}/analytics` accepts only allow-listed non-PII client funnel events with opaque visitor keys and a database daily cap; the authoritative `order_created` event is written inside the order RPC; `/api/analytics` returns aggregate counts only.

## Documentation added/updated

- `docs/beevo/ARCHITECTURE.md` and `docs/beevo/ARCHITECTURE_PHASE3.md`
- `docs/beevo/DATABASE_SCHEMA.md` and `docs/beevo/DATABASE_SCHEMA_PHASE3.md`
- `docs/beevo/API_CONTRACTS.md` and `docs/beevo/API_CONTRACTS_PHASE4.md`
- `docs/beevo/SECURITY.md`, `docs/beevo/DESIGN_SPEC.md`, `docs/beevo/QA_MATRIX.md`, `supabase/migrations/004_phase4_orders_checkout.sql`

## Tests and honest verification state

- Unit coverage: product limits/options/prices/stock, image signatures/dimensions, digital byte sniffing and Phase 4 checkout/WhatsApp validation in `tests/unit/`.
- Live-integration scaffolds: `tests/integration/phase3-product-management.test.ts` and the Phase 4 order/RLS fixture; they are skipped without isolated non-production Supabase fixtures.
- Browser scaffolds: `tests/e2e/product-management.spec.ts` and the Phase 4 storefront/order route spec; they are skipped without isolated Auth/Supabase variables.
- Latest local checks pass: `npm run typecheck`, `npm test` (30 passed / 10 skipped across 7 passing / 4 skipped files), `npm run build`, all six migration parses with `pglast`, and `git diff --check`. Build emitted the complete App Router route list. `npm run test:e2e` remains blocked because the sandbox has no Playwright Chromium executable; the final run reported 52 browser-launch failures and 18 skipped tests, so no browser result is claimed.
- Responsive/browser checks, screenshot capture and deployed-preview smoke remain pending. No local HTTP smoke result is promoted to live acceptance.
- `npm run lint` now uses ESLint flat config and exits 0 with 0 errors and 69 warnings; the warning baseline is documented in `docs/beevo/LINT_BASELINE.md`. Warnings remain scoped, not claimed as resolved.
- No Supabase migration, RLS, Storage, Auth email, signed URL or live concurrency result may be called passed until Supabase is enabled and a non-production project is configured.

## Exact Phase 4 order-system requirements — do not reorder

1. Public catalogue/order reads only eligible published stores and excludes unpublished, archived, unavailable and non-sellable products/variants.
2. Validate product IDs, variant IDs, seller-defined option selections and customer input fields server-side against one store.
3. Re-read authoritative current integer-paise prices, availability and inventory in Postgres immediately before order creation; never trust browser totals.
4. Create orders/order items transactionally and snapshot product name/slug/type, variant SKU, selected option values, quantity and authoritative unit price in `order_items`.
5. Define confirmed-order stock decrement with row locks, quantity validation, immutable inventory history and idempotency before enabling orders. Never decrement for carts, page views or WhatsApp opens.
6. Generate a truthful prefilled WhatsApp handoff from persisted order snapshots; the customer must press Send; never claim delivered/read status.
7. Authorize seller order reads/updates by `store_members`/RLS, never browser store/owner IDs. Preserve snapshots after catalogue edits and the exposed soft-archive paths; hard product deletion is not exposed.
8. Keep seller-customer order flows separate from Razorpay BEEVO subscription payments. Razorpay remains only for ₹299/₹799/₹2,499 BEEVO plans.
9. Test current-price re-read, invalid combinations, archive/unavailable rejection, snapshots, concurrent confirmed-order stock, idempotent retries, cross-tenant access, truthful WhatsApp text and no-decrement cart/page/WhatsApp paths before public enablement.

## Phase 5 implementation retained in the current branch

### Completed in code

- Added `supabase/migrations/005_phase5_platform_business_systems.sql` after migrations 001–004. It fixes exactly the three paid BEEVO terms, adds verified Razorpay order/payment/webhook state, calendar-month subscription extension/expiry, expiry restoration state, super-admin registry/bootstrap/intervention RPCs, append-only audit protection, contact/rate-limit/outbox/retry tables, real analytics daily aggregation, storage cleanup and protected job queues.
- Added server-only Razorpay boundaries in `lib/server/razorpay.ts` and routes for manual order creation, server/provider checkout verification, raw-body webhook verification and sanitized idempotent settlement. Razorpay is not referenced by seller-customer order routes.
- Added server-only Resend outbox delivery in `lib/server/email.ts`, persisted contact handling in `app/api/contact/route.ts` and functional `components/ContactForm.tsx`. Contact recipient is fixed to `tejassutar.business@gmail.com`; no provider call is made on the browser.
- Added protected `/admin` page/API/bootstrap/actions with database-backed super-admin authorization, bounded audited lifecycle/subscription interventions and merchant/store/content/payment/support/system views. No impersonation or hardcoded credential exists.
- Added authenticated token-protected scheduled jobs at `/api/jobs/` for expiry, reconciliation, email retry, upload cleanup and analytics aggregation, with `job_runs` logging and retry-safe SQL claims. Added `vercel.json` cron configuration without claiming a deployed cron.
- Added functional subscription selection/checkout/status/history/renewal UI, seller analytics UI, contact UI and admin UI while preserving Plus Jakarta Sans, forest/lime tokens, rounded cards, inline SVG icons and responsive breakpoints.
- Added Phase 5 provider/unit boundary tests and updated architecture, schema, API, security, QA and research docs.

### Verification state

- `npm run typecheck`: passing.
- `npm test`: passing after Phase 5 test additions; live integration fixtures remain skipped.
- `npm run build`: passing and includes Phase 5 routes.
- No Supabase, Vercel, Razorpay or Resend connected-app/live operation was performed. Supabase and Vercel are off for this conversation. Do not claim migration/RLS/provider/cron/deployment verification until the user turns on the relevant app and provides isolated non-production configuration.
- Playwright Chromium remains unavailable; no browser result is claimed. ESLint now runs through the flat-config command and reports 0 errors plus the documented warning baseline.

### Phase 5 invariants to preserve

- Razorpay is only BEEVO merchant subscriptions. The browser supplies a plan ID and checkout callback identifiers, never authoritative amount, period, payment state or activation. All server/provider checks must remain in place.
- Webhooks verify the exact raw request body, deduplicate event IDs, sanitize payloads, tolerate duplicate/out-of-order delivery and never allow an old failure to overwrite verified success.
- Subscription expiry preserves account, products, orders and store data; public purchase eligibility independently checks a future active subscription; renewal may restore a state the expiry job made private.
- Admin authorization is server-side through verified Auth plus `admin_users`; first bootstrap requires a deployment token and never a hardcoded password; privileged writes remain audited and append-only.
- Contact submissions persist before Resend delivery, rate limiting/honeypot validation remains server-side, and outbox failures retry with bounded backoff.
- Analytics must remain tenant-isolated and truthful: public funnel events are persisted allow-listed events, order creation and seller confirmation are server/database events, and UI counts are aggregates rather than synthetic claims.

### Final repository-only validation pass

- Fixed the Resend retry helper/SQL backoff cap consistently, tightened 64-character HMAC hex validation, separated the webhook-only secret check, corrected the reconciliation SDK call shape, hardened duplicate subscription payment matching to the caller's store/plan/amount/currency, and added current-payment refund revocation without revoking a later renewal.
- Added skipped integration fixtures in `tests/integration/phase5-platform.test.ts` for fixed plans, tenant isolation and private Phase 5 tables; they activate only with documented isolated `E2E_PHASE5_*` variables.
- Final repository-only results: `npm test` = 30 passing / 10 skipped across 7 passing / 4 skipped files; `npm run typecheck` passed; `npm run build` passed and generated the Phase 5/6 route set; `git diff --check` passed; pglast parsed migrations 001–006. Vitest emits only the known Vite native-config warning.
- `npm run lint` exits 0 with 69 warnings and 0 errors. `npm run test:integration` exits 0 but all 4 suites/10 tests are skipped without live configuration. No live Supabase, provider, email, Vercel cron/deployment, or browser operation was performed.

### Delivery history

- The Phase 5 work was previously delivered from an earlier branch. This current Phase 6 session is on `arena/805e7dc0-beevo`; do not use the earlier branch/PR details as the current delivery state.


## Phase 6 final audit (2026-12-13)

- `supabase/migrations/006_phase6_final_hardening.sql` adds category/store, product-input-field parent-store, inventory-history parent and fixed-plan catalogue triggers. It parses successfully but remains unapplied.
- `docs/beevo/FINAL_GAP_ANALYSIS.md` and `docs/beevo/FINAL_QA_REPORT.md` are the release source of truth for remaining blockers and exact local results. `docs/beevo/ASSET_MANIFEST.md`, `CONTENT_APPROVAL.md`, `DATABASE_SCHEMA_PHASE6.md` and `LINT_BASELINE.md` capture the asset, content, SQL-hardening and warning decisions.
- Testimonials and product-story UI are explicitly preview/illustrative; no fabricated ratings, counts, verified identities, delivered/read claims or customer screenshots are presented.
- The current branch has not applied migrations and has not used connected Supabase/Vercel resources. Do not claim live RLS, Storage, Auth, provider, cron, email, deployment, public product-image or browser verification until isolated resources are enabled and the release gates pass.
