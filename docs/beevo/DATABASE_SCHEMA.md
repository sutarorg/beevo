# BEEVO — Database Schema

## Migration order

- `supabase/migrations/001_initial_schema.sql` creates the Phase 1 tables and enables RLS.
- `supabase/migrations/002_phase2_auth_onboarding_rls.sql` adds Auth/profile trigger, onboarding drafts, store lifecycle/contact fields, ownership constraints, atomic RPCs, policies and private `store-assets` Storage.
- `supabase/migrations/003_phase3_product_management.sql` adds product/category fields, seller-defined options and variants, private product/digital Storage buckets, secure RPCs, inventory history, customer-input fields and initial order snapshot columns.
- `supabase/migrations/004_phase4_orders_checkout.sql` adds guest checkout/order snapshots, safe references and idempotency, token-protected public confirmation, uppercase seller lifecycle transitions, seller-only order reads/RPC writes, confirmed-order inventory history and rate-limited non-PII funnel analytics.
- `supabase/migrations/005_phase5_platform_business_systems.sql` adds fixed-plan enforcement, verified Razorpay state/expiry, admin/audit, contact/outbox, real analytics aggregation and protected-job queues.
- `supabase/migrations/008_onboarding_integrity_repair.sql` repairs the onboarding draft shape, grants and owner-only RLS boundary.
- `supabase/migrations/009_r2_logo_and_slug_lifecycle.sql` fixes logo update privileges, records the logo backend, accepts the R2 logical media bucket and keeps the current seller's unpaid slug available until an active subscription exists.

Apply all migrations in filename order to an isolated non-production Supabase project before running live auth/product/order/payment/provider/storage/concurrency tests. The repository does not contain a project URL or credentials.

## Phase 2 tables and additions

| Table | Purpose | Phase 2 rules |
|---|---|---|
| `auth.users` | Supabase Auth identity | Managed by Supabase; never write a caller-provided ID from the browser |
| `profiles` | Seller profile | `id` = `auth.users.id`; Auth trigger creates/upserts; seller can select/update only own row |
| `stores` | One seller storefront | `owner_id` unique; lower-case unique `slug`; business/contact/description/logo/selected plan fields; `logo_storage_bucket`; lifecycle state |
| `store_members` | Future access/roles | `(store_id,user_id)` primary key; Phase 2 creates one `owner` member |
| `storefront_settings` | Store settings | `store_id` primary key; currency/announcement; no theme selection column |
| `onboarding_drafts` | Resumable setup state | `user_id` primary key; private RLS; does not grant store access |
| `subscription_plans` | Fixed BEEVO plan catalogue | public read only; `monthly=29900`, `quarterly=79900`, `annual=249900` |
| `store_subscriptions` | Subscription periods | member read only; no client writes; later verified webhook writes |
| `storage.objects` / `store-assets` | Legacy private seller logos | first path segment must be a store the caller belongs to; image upload route enforces type/size |
| Cloudflare R2 / logical `r2-media` | New private logos, product images and digital image/video objects | physical bucket/key are server-only; seller signed URLs and server-side public image delivery are required |

The catalogue, customers, orders, analytics and payment tables from migration 001 remain in place. Their policies and server contracts are preserved even though the former dashboard/order UI is retired.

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

The fixed BEEVO subscription tables are the only payment boundary for BEEVO merchant subscriptions. Phase 5 adds verified Razorpay state transitions and idempotent webhook processing; seller-customer orders remain payment-free and do not call the provider.

## Phase 5 subscription, operations and analytics schema

Migration `005_phase5_platform_business_systems.sql` is additive after 001–004. It does not create a second order-payment model.

| Table / function | Purpose and invariant |
|---|---|
| `subscription_plans` | Database check permits exactly `monthly/1/29900`, `quarterly/3/79900`, `annual/12/249900`; no free/trial/zero row can satisfy it. |
| `store_subscriptions` | One current active period per store, `current_period_start/end`, expiry timestamp and restoration state. `add_calendar_months()` preserves calendar-month renewal arithmetic. |
| `subscription_payments` | Pending/provider/verified state for BEEVO Razorpay orders only; expected amount, INR currency, provider IDs, capture/activation timestamps and failure state. Identity fields are immutable. |
| `payment_webhook_events` | Sanitized Razorpay event payload, provider event ID/hash, processing status, attempt/error timestamps. Event ID uniqueness makes delivery replay-safe. |
| `admin_users` / `audit_logs` | Server-authorized super-admin registry and append-only privileged/system history. Audit payloads contain bounded operational identifiers/status, never keys, secrets or full payment credentials. |
| `contact_submissions` / `email_outbox` | Persisted validated support messages plus queued Resend delivery, claim lock, attempts, provider message ID, retry/failure state. Recipient is restricted to `tejassutar.business@gmail.com`. |
| `analytics_daily_aggregates` | Idempotent rollup of real `analytics_events`; raw event writes remain allow-listed and tenant-scoped. |
| `job_runs` / `storage_cleanup_queue` | Protected scheduled-job history and retry-safe cleanup work. |

### Subscription state machine

`create_pending_subscription_payment()` is authenticated and checks store membership, the server plan row, exact paise amount, INR and Razorpay order shape. Only the service-role `settle_subscription_payment()` can change a payment to authorized/captured/failed/refunded or activate a period. Its captured path is idempotent on `activated_at`; a future active period is extended from its existing end, while an expired/no-period subscription starts at `now()` and adds the plan's calendar months. `process_razorpay_webhook()` inserts the unique event before settlement and tolerates duplicate, unrelated, rejected and out-of-order deliveries.

`expire_due_subscriptions()` locks only due active rows, marks them expired once, makes public access private and records the previous public state. It never deletes or archives seller data. The existing `is_public_store()` and Phase 4 guest-order RPC independently require a future active period, so a missed job cannot leave an expired public purchase boundary open.

### Admin and background boundaries

`bootstrap_super_admin()` serializes first-admin creation with an advisory transaction lock. `is_super_admin()` reads only the enabled database registry. `admin_set_store_lifecycle()` and `admin_extend_subscription()` require that registry, validate safe inputs and write audit rows. No RLS policy grants a browser access to admin registry, webhook, outbox, contact or job tables.

`claim_email_outbox()`, `complete_email_outbox()`, `fail_email_outbox()`, `claim_pending_subscription_payments()`, `claim_storage_cleanup()` and the aggregate/expiry RPCs are service-role-only. Claims use row locks/attempts; retries are bounded and job runs are persisted. `get_store_analytics()` checks `is_store_member()` and returns date/type/count/visitor aggregates, not customer/order payloads.
