# BEEVO — Security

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
- `createAdminClient()` fails in a browser and is not used for normal seller operations. Future webhooks/jobs may use it only after signature verification and explicit server-side validation.
- `.env.example` contains names only. Rotate any secret that reaches a client bundle or repository.

## Storage

- Seller logos use a private `store-assets` bucket. The upload endpoint limits MIME type to JPG/PNG/WebP and size to 2 MB, names files under the caller's store ID, and removes the old object after the new database path is saved.
- Storage object RLS checks the first path segment against a store the authenticated caller belongs to. A signed-asset/public storefront strategy must be completed before exposing logos publicly.

## Product rules

- Razorpay, when added in Phase 3, is for BEEVO subscriptions only; never seller-order payments. Amounts are server-read integer paise from `subscription_plans`.
- WhatsApp is a customer-controlled handoff: the customer presses send. BEEVO never claims opening WhatsApp means delivered/read.
- No free plan/trial, no fake stats/reviews, and no automatic publication without a verified active subscription.

## Operational verification still required

The code and migration are present, but this sandbox has no Supabase project credentials and the Supabase connector is off. Before production, apply both migrations in a non-production project, inspect policies with a service-role/admin review, execute cross-tenant tests with two isolated accounts, configure Auth redirect URLs/email provider, and rotate test credentials.
