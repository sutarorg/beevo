# BEEVO — Research

## Stack decisions

- **Next.js 16.5 + React 19 + TypeScript** (App Router). Server Components are default; client components are limited to interactive forms/menu.
- **Supabase:** `@supabase/ssr@0.12.7` and `@supabase/supabase-js@2.120.0`. The current official `@supabase/ssr` README was checked from the package/npm registry and Supabase's official GitHub repository on 2026-12-13. It confirms `createBrowserClient`/`createServerClient`, cookie storage for SSR, the `getAll`/`setAll` adapter, and the current guidance to choose deliberately between `getSession()`, `getUser()` and `getClaims()`.
- **SSR decision:** BEEVO's Next 16 `proxy.ts` calls `auth.getClaims()` to refresh/check the cookie session before navigation. Protected pages and API routes call `auth.getUser()` for a server-validated identity before authorization or data queries. No authorization path trusts `getSession()` or client claims alone.
- **Next 16 convention:** the Next build warning on the older `middleware.ts` convention was removed by using `proxy.ts`, the current Next 16 convention. The proxy is only a session/navigation boundary; RLS remains the tenant-isolation authority.
- **Postgres/RLS:** every merchant row is scoped to `store_id`; `store_members` and fixed-search-path security-definer helpers enforce membership. Public reads require an explicitly published store.
- **Testing:** Vitest for pure validation/constants; Playwright for route/auth integration. Browser and live Supabase checks require CI/non-production credentials and are not claimed from this sandbox.

## Auth research conclusions applied

1. Email confirmation means a signup request may create `auth.users` without a browser session. A database `after insert` trigger creates the profile safely; onboarding/store creation waits for an authenticated session.
2. Supabase Auth redirect URLs must include the exact `/auth/callback/` URL. The callback exchanges the PKCE code server-side and allows only internal `next` paths.
3. SSR refresh cookies need to be written from the proxy/route response. A no-op server `setAll` adapter is insufficient; BEEVO implements `getAll` and `setAll` and catches the immutable-cookie case in Server Components.
4. `auth.getUser()` performs the authoritative current-user lookup for protected data access. `getClaims()` is useful for the proxy refresh/check path.
5. A Supabase service-role client bypasses RLS and is therefore not used for normal seller data; only explicit server jobs may use it later.

## Product research carried forward

- Reference image reverse-engineered section-by-section in `DESIGN_SPEC.md`. BEEVO reuses principles (forest green, lime, pill labels, rounded cards, alternating dark/light) with original content/assets.
- WhatsApp handoff honesty: opening WhatsApp with a pre-filled message is not delivered/read; the customer presses send.
- No marketplace, no customer payments in V1, exactly one default storefront theme, no free plan/trial, manual renewal.

## What remains unverified

- Supabase project provisioning, migrations 001–006, Auth email delivery, Storage and live RLS are not available in this sandbox. The Supabase connector is off; turn it on before using a connected Supabase project.
- The Phase 5 Razorpay/Resend implementation was refreshed against the official repositories on 2026-12-13. Provider credentials, delivery, webhook behaviour and database application remain unverified until isolated live resources are enabled.
- The legal pages remain drafts pending authorised review.

## Phase 5 official integration refresh (2026-12-13)

Implementation was checked against the current official repositories available in the sandbox:

- Razorpay Node SDK: <https://github.com/razorpay/razorpay-node>. The SDK documents server instantiation with `key_id`/`key_secret`, order creation in integer subunits, `validatePaymentVerification({ order_id, payment_id }, signature, secret)` and `validateWebhookSignature(rawBody, signature, webhookSecret)`. BEEVO uses equivalent constant-time HMAC helpers plus provider fetches so tests can exercise the exact raw-body/order/payment boundary.
- Razorpay order docs in the official SDK repository: <https://github.com/razorpay/razorpay-node/blob/master/documents/order.md>. Orders accept `amount`, `currency`, unique receipt and `partial_payment`; BEEVO sends INR, a fixed database amount and `partial_payment: false`.
- Resend Node SDK: <https://github.com/resend/resend-node>. The SDK's documented `new Resend(apiKey)` and `resend.emails.send({ from, to, replyTo, subject, text/html })` shape is isolated in `lib/server/email.ts`; the API key is never imported by a client module. Delivery is invoked only from a claimed database outbox row.
- Supabase platform repository: <https://github.com/supabase/supabase>. The implementation keeps Auth/RLS/Postgres/Storage boundaries in SQL and uses the existing SSR cookie client plus an explicit server-only service-role client. No connected Supabase project was available for applying or verifying migrations 001–006.
- Vercel/Next repository: <https://github.com/vercel/next.js>. The deployment config uses a Vercel cron path, but the endpoint still requires the server cron token and persists job runs; no Vercel deployment verification was performed.

No live provider, webhook, Resend delivery, Supabase migration, RLS, Vercel cron or browser result is claimed in this repository-only pass.
