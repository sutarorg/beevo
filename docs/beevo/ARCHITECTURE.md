# BEEVO — Architecture

## System overview

```text
Browser (Next.js App Router, React 19)
  ├─ Marketing site ── /, /pricing/, /blog/ …
  ├─ Auth ── /signup/, /login/, /auth/callback/, /reset-password/
  ├─ Seller setup/recovery ── /onboarding/ and subscription purchase components
  ├─ Retired seller dashboard ── /dashboard/** → protected maintenance boundary; no seller data UI
  ├─ Public storefront ── /store/{slug}/, products, collections, cart and checkout (eligible published rows only)
  └─ Retained seller APIs ── products, orders, analytics and lifecycle contracts (tenant-scoped)
        │
        │ cookie session via @supabase/ssr
        ▼
Next 16 proxy.ts ── refreshes cookies with auth.getClaims()
        │
        ▼
Supabase Auth + Postgres + Storage
  ├─ auth.getUser() before protected server data reads
  ├─ RLS tenant isolation by store_members/store_id
  ├─ Auth trigger → profiles
  └─ atomic create_store_for_current_user() RPC

Later server-only integrations:
  Razorpay (subscriptions only) · Resend (transactional email) · Vercel (hosting)
```

## Phase 2 request flow

1. Signup route validates email/password/name/Indian WhatsApp number on the server, calls Supabase Auth `signUp`, and passes only `full_name` and `whatsapp_number` metadata required by the profile trigger.
2. The `auth.users` `after insert` trigger upserts one `profiles` row. This is the safe profile creation path when email confirmation means there is no authenticated browser session yet.
3. Supabase sends its verification email to `/auth/callback/?next=/onboarding/`. The callback exchanges the PKCE code with `exchangeCodeForSession`; the server client writes the session cookies.
4. `proxy.ts` runs on navigation and refreshes the cookie session. It uses `getClaims()` for the redirect decision, but protected pages and API routes call `auth.getUser()` before authorization/data access. No route trusts a client user ID or role.
5. Onboarding writes each step to the private `onboarding_drafts` row. A final request sends validated data to `create_store_for_current_user()`; the function derives `auth.uid()`, validates the slug/plan, inserts the store, owner membership, settings and optional first product in one transaction.
6. New stores are `unpublished`; no subscription is activated in onboarding. Public `/store/{slug}/` can only read rows satisfying the published lifecycle flag plus the active subscription eligibility enforced by `is_public_store()`.
7. Phase 4 public browsing uses one shared default storefront implementation. Browser cart state is a convenience/display cache only; guest checkout sends product/variant IDs, quantities, option values and custom inputs to `create_guest_order()` and never sends an authoritative price, total, stock or store ID.
8. `create_guest_order()` is atomic and idempotent. It locks selected variants in deterministic order for a final read, writes immutable item/customer snapshots and an initial `NEW` event, and leaves stock unchanged. A seller-only `confirm_order()` transaction performs the first tracked-stock decrement.
9. A public confirmation reference is paired with a random token. `get_public_order_confirmation()` returns only a token-authorised summary and snapshot items, never customer phone, email, notes, address or private catalogue assets. The server constructs the encoded WhatsApp URL from the persisted message/snapshots; the customer presses Send.

## SSR session conventions

- `lib/supabase/client.ts` uses `createBrowserClient` with `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (legacy anon fallback).
- `lib/supabase/server.ts` uses `createServerClient` with the current `getAll`/`setAll` cookie adapter. The `setAll` mutation is ignored only when Next Server Components cannot mutate cookies; `proxy.ts` and route handlers can write refresh cookies.
- `getCurrentUser()` uses `auth.getUser()` for a server-validated identity. `getSession()` is not an authorization check.
- Service role is limited to explicitly server-only jobs and is not used for normal seller reads/writes.
- Mutation routes enforce same-origin requests as a CSRF boundary, server-validate input, and return stable error envelopes. Rate limiting belongs at the edge/platform before launch.

## Multi-tenancy

- One store per seller account in V1: `stores.owner_id` has a unique database constraint.
- `store_members` is the access relation for future roles; Phase 2 inserts exactly one `owner` member and has no team UI.
- Every merchant-owned row carries `store_id`; RLS policies use the security-definer `is_store_member()` helper. The helper has a fixed `search_path` and derives the caller from `auth.uid()`.
- Public store/catalogue policies require both a published lifecycle and `is_published = true`. Customer/order/payment/outbox data has no anonymous policy.
- `storefront_settings` has no theme column: exactly one default storefront theme remains a product rule.

## Store lifecycle

| State | Meaning | Owner transition | Public / new orders |
|---|---|---|---|
| `setup_incomplete` | Draft store/setup not complete | onboarding only | No |
| `unpublished` | Setup complete but not public | default after onboarding | No |
| `published` | Public and eligible | requires current verified subscription | Yes, when order phase is enabled |
| `paused` | Owner temporarily paused | owner can pause; publish requires subscription | No |
| `subscription_expired` | Period ended | later subscription expiry job/state machine | No |
| `suspended` | Support/compliance hold | support review only | No |

`transition_store_lifecycle()` rejects publication without an active subscription whose `current_period_end` is in the future. Expiry never deletes seller data.

## Money

Integer paise everywhere (`price_paise`, `amount_paise`, `total_paise`). Formatting via `lib/format.ts`. Plans remain 29900 / 79900 / 249900.

## Phase map

1. Foundation + marketing site — complete.
2. Auth + seller profile + resumable onboarding + one-store ownership + RLS — implemented in this branch; live project verification pending.
3. Product management contracts and public catalogue — retained in this branch; the former seller management UI is retired; live Supabase migration/RLS/Storage verification is pending.
4. Order system, authoritative pricing, confirmed-order stock policy, historical snapshots, guest checkout, retained seller APIs and WhatsApp handoff — implemented in migration 004 and the Phase 4 routes; the former seller order-management UI is retired; live Supabase verification remains pending.
5. Razorpay subscriptions, Resend outbox/contact, super-admin operations, truthful analytics and protected jobs — implemented in migration 005/server routes/admin UI; the former seller subscription/analytics UI is retired; live provider/Supabase/Vercel verification remains pending.

## Phase 5 business systems

Phase 5 adds the server-only platform boundary without changing the Phase 4 seller-order boundary. The former seller dashboard consumer is retired; subscription purchase remains available through onboarding/marketing components and the server contracts stay protected:

```text
Seller browser
  ├─ onboarding/marketing subscription purchase → /api/subscriptions/orders
  ├─ Razorpay Checkout callback → /api/subscriptions/verify (server fetch + HMAC + amount/currency/order checks)
  ├─ retained seller aggregate contract → /api/analytics (tenant RPC, no raw customer data)
  ├─ /contact/ → /api/contact → contact_submissions + email_outbox
  └─ /admin/ → verified Auth user + admin_users registry → audited service-role operations

Razorpay webhook (exact raw body)
  └─ /api/webhooks/razorpay → HMAC → sanitized event → idempotent SQL settlement

Vercel cron / operator
  └─ /api/jobs/?job=all + Bearer JOB_RUNNER_TOKEN/CRON_SECRET
       ├─ expiry, Razorpay reconciliation, Resend retry, Storage cleanup, analytics rollup
       └─ job_runs records every attempt; each SQL transition is idempotent
```

- `005_phase5_platform_business_systems.sql` fixes the three plan rows and records pending/captured/failed payment state, event deliveries, calendar-month periods, expiry restoration state, append-only audits, admin registry, contact submissions, email outbox, daily analytics rollups and job queues.
- A public plan amount is display-only. The order API reads `subscription_plans`, creates a Razorpay **order** (not a subscription/mandate), persists a pending payment, and returns only the public key/order metadata needed by Checkout.
- A browser success callback is never an activation signal. The verify route checks the checkout HMAC, fetches the provider order/payment, checks order ID, payment ID, amount, currency and provider state, then calls a service-role settlement function. The webhook repeats the raw-body HMAC boundary, sanitizes provider data, deduplicates event IDs and prevents an older failure from overwriting captured success.
- Settlement extends the existing period from its future end or starts at the current instant after expiry, using PostgreSQL calendar-month arithmetic. Expiry changes only subscription/store access state; products, customers, orders, media and the seller account remain intact. Renewal can restore a store that the expiry job made private.
- Admin bootstrap requires a verified Auth account plus a deployment-provided one-time `ADMIN_BOOTSTRAP_TOKEN`; there is no hardcoded admin password. Subsequent authorization is the database-backed `admin_users` registry. Admin lifecycle/subscription interventions require a bounded reason and append an audit record; there is no impersonation route.
- Resend is called only by the retry worker after a persisted outbox claim. Contact input is validated, honeypot/rate limited and stored before delivery; a provider failure changes retry state rather than losing the submission.
- Analytics events are real server/database records: public funnel events are allow-listed and rate limited, `order_created` is written inside the order RPC, and seller confirmation is written by a database trigger. Seller UI receives tenant-scoped aggregates, never synthetic counters.
