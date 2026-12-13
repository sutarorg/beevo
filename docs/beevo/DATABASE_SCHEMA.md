# BEEVO — Database Schema

## Migration order

- `supabase/migrations/001_initial_schema.sql` creates the Phase 1 tables and enables RLS.
- `supabase/migrations/002_phase2_auth_onboarding_rls.sql` adds Auth/profile trigger, onboarding drafts, store lifecycle/contact fields, ownership constraints, atomic RPCs, policies and private `store-assets` Storage.
- `supabase/migrations/003_phase3_product_management.sql` adds product/category fields, seller-defined options and variants, private product/digital Storage buckets, secure RPCs, inventory history, customer-input fields, order snapshots and Phase 3 RLS.

Apply all three in order to a non-production Supabase project before running live auth/product/storage tests. The repository does not contain a project URL or credentials.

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

The fixed BEEVO subscription tables remain the payment boundary for the later Razorpay phase. That phase must add verified Razorpay state transitions and idempotent webhook processing, not a second payment model. Phase 4 can add order/public checkout operations using the already-scoped `store_id`, catalogue visibility and order snapshot columns.
