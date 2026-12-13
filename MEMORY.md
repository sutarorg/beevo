# BEEVO — Memory

## Current phase and branch

**Phase 4 — public storefront, guest checkout and seller orders** is implemented in this working tree on active branch `arena/d7bc2bed-beevo`, based on main merge commit `689d3ee17118bef563bc61f4dcee5a57efc418d3`. Phase 3 was merged through PR #3 before this branch began.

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
- `order_items` has product/variant/option snapshot columns. Phase 4 must populate them for every new order.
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
- Latest local checks pass: `npm run typecheck`, `npm test` (5 files passed, 3 skipped; 22 tests passed, 8 skipped), `npm run build`, all migration parses with `pglast` (001–004: 52/91/253/85 statements) and staged `git diff --cached --check`. Build emitted the complete App Router route list. `npm run test:e2e` remains blocked because the sandbox has no Playwright Chromium executable; no browser result is claimed.
- Latest built `next start` smoke check returned `/` 200, `/store/demo/` 404, cart/checkout/dashboard orders 200, unavailable availability 503, guest order GET 405 and seller order/analytics APIs 503 without configuration. Responsive/browser checks remain pending.
- `npm run lint` is not usable with this Next 16 project because the legacy `next lint` command interprets `lint` as a directory; no lint result is claimed.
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
