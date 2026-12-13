# BEEVO — Database Schema

## Migration order

- `supabase/migrations/001_initial_schema.sql` creates the Phase 1 tables and enables RLS.
- `supabase/migrations/002_phase2_auth_onboarding_rls.sql` adds Auth/profile trigger, onboarding drafts, store lifecycle/contact fields, ownership constraints, atomic RPCs, policies and private `store-assets` Storage.
- `supabase/migrations/003_phase3_product_management.sql` adds product/category fields, seller-defined options and variants, private product/digital Storage buckets, secure RPCs, inventory history, customer-input fields and initial order snapshot columns.
- `supabase/migrations/004_phase4_orders_checkout.sql` adds guest checkout/order snapshots, safe references and idempotency, token-protected public confirmation, uppercase seller lifecycle transitions, seller-only order reads/RPC writes, confirmed-order inventory history and rate-limited non-PII funnel analytics.

Apply all four in order to a non-production Supabase project before running live auth/product/order/storage/concurrency tests. The repository does not contain a project URL or credentials.

## Phase 2 tables and additions

| Table | Purpose | Phase 2 rules |
|---|---|---|
| `auth.users` | Supabase Auth identity | Managed by Supabase; never write a caller-provided ID from the browser |
| `profiles` | Seller profile | `id` = `auth.users.id`; Auth trigger creates/upserts; seller can select/update only own row |
| `stores` | One seller storefront | `owner_id` unique; lower-case unique `slug`; business/contact/description/logo/selected plan fields; lifecycle state |
| `store_members` | Future access/roles | `(store_id,user_id)` primary key; Phase 2 creates one `owner` member |
| `storefront_settings` | Store settings | `store_id` primary key; currency/announcement; no theme selection column |
| `onboarding_drafts` | Resumable setup state | `user_id` primary key; private RLS; does not grant store access |
| `subscription_plans` | Fixed BEEVO plan catalogue | public read only; `monthly=29900`, `quarterly=79900`, `annual=249900` |
| `store_subscriptions` | Subscription periods | member read only; no client writes; later verified webhook writes |
| `storage.objects` / `store-assets` | Private seller logos | first path segment must be a store the caller belongs to; image upload route enforces type/size |

The catalogue, customers, orders, analytics and payment tables from migration 001 remain in place. Their Phase 2 policies are installed even though their dashboard/order UI is later-phase work.

## Store columns

`stores.lifecycle_status` is one of:

- `setup_incomplete`
- `unpublished`
- `published`
- `paused`
- `subscription_expired`
- `suspended`

`is_published` remains for compatibility with the Phase 1 schema but public policies require both it and `lifecycle_status = 'published'`. New onboarding stores are `unpublished`, never active/published by default. `selected_plan_id` records seller intent only and never activates a subscription.

## Ownership and atomic functions

### `create_store_for_current_user(...)`

`SECURITY DEFINER`, executable only by `authenticated`. It:

1. derives `caller_id` from `auth.uid()`;
2. validates business fields, slug and selected plan;
3. relies on the `stores_one_per_owner` unique constraint for concurrent safety;
4. inserts `stores`, the owner `store_members` row and `storefront_settings`;
5. optionally creates a first product plus one price variant;
6. returns `store_id`, `store_slug`, `lifecycle_status`.

It accepts no owner/user ID and does not touch `store_subscriptions`.

### `transition_store_lifecycle(store_id, next_status)`

Owner-only RPC. It rejects invalid transitions and rejects `published` unless a verified active subscription has a future `current_period_end`. `suspended` can only be cleared by support/server operations. Product publication remains a separate catalogue status and still requires an eligible published store for public visibility.

## RLS policy model

- **Profiles:** authenticated caller can select/update only `id = auth.uid()`; inserts are trigger-only.
- **Stores/settings:** members can read; only owner can update lifecycle/store; anonymous/authenticated public reads require explicitly published rows.
- **Onboarding drafts:** select/insert/update/delete only where `user_id = auth.uid()`.
- **Catalogue:** members can manage their own store; public reads require published store, and products/variants must be active.
- **Customers/orders/order items/events:** member-only; no anonymous order creation in Phase 2.
- **Plans:** public select only.
- **Subscriptions/payments/analytics:** seller member read where appropriate; no client writes to payment/webhook/outbox data.
- **Storage:** private `store-assets`; path ownership is checked against `store_members`.

The `is_store_member()` and `is_store_owner()` helper functions are `SECURITY DEFINER`, use a fixed `search_path`, and derive the identity from `auth.uid()`. They prevent cross-tenant access without trusting request parameters.

## Future schema dependencies

## Phase 4 order and checkout boundary

`customers` remains store-private and gains optional email/notes/delivery JSON. `orders` gains:

- a store-scoped safe `public_reference`, private `confirmation_token`/hash, `idempotency_key` and request fingerprint;
- `NEW`, `CONFIRMED`, `PROCESSING`, `COMPLETED` and `CANCELLED` status values, with `updated_at`/`confirmed_at`;
- immutable seller/customer snapshots, `physical`/`digital`/`mixed` fulfilment, integer `subtotal_paise`/`total_paise`, currency and persisted WhatsApp message;
- no seller-order payment columns. Razorpay tables remain exclusively for BEEVO subscriptions.

`order_items` gains immutable `line_total_paise`, custom-input JSON and product/slug/type/variant-SKU/option-value snapshots. `order_events` is append-only and records the creation event plus every seller status transition. `inventory_changes` gains an optional `order_id`; confirmation decrement and cancellation restoration are append-only rows with before/after values.

`create_guest_order(store_slug, items, customer, idempotency_key)` is a `SECURITY DEFINER` RPC granted to `anon`/`authenticated`. It checks `is_public_store`, validates same-store published/sellable products and exact options/input fields, locks variants in UUID order, re-reads prices and stock, requires an address for physical/hybrid items, and inserts the order/items/event atomically. It does not decrement inventory. A repeated key with the same fingerprint returns the original safe result; a different payload is rejected.

`get_public_order_confirmation(store_slug, reference, token)` is the only public order read. The random token is required in addition to the reference and the response contains no customer contact/address/notes. `confirm_order(order_id)` and `transition_order_status(order_id, next_status)` are authenticated store-member RPCs. Only confirmation decrements tracked variants under row locks; cancellation after confirmation restores stock under the same protection. Direct client order/item/event/inventory writes are not granted by RLS.

`analytics_rate_limits` is private. `record_public_analytics_event()` accepts only five client funnel events, an opaque hex visitor key and a small product-slug metadata field, with a database daily cap; the atomic order RPC writes the separate authoritative `order_created` event. Seller analytics reads return aggregate event counts only.

The fixed BEEVO subscription tables remain the payment boundary for the later Razorpay phase. That phase must add verified Razorpay state transitions and idempotent webhook processing, not a second payment model.
