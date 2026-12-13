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

- Razorpay, when added in the later subscription phase, is for BEEVO subscriptions only; never seller-order payments. Amounts are server-read integer paise from `subscription_plans`.
- WhatsApp is a customer-controlled handoff: the customer presses send. BEEVO never claims opening WhatsApp means delivered/read.
- No free plan/trial, no fake stats/reviews, and no automatic publication without a verified active subscription.

## Operational verification still required

The code and migration are present, but this sandbox has no Supabase project credentials and the Supabase connector is off. Before production, apply migrations 001, 002 and 003 in a non-production project, inspect policies with a service-role/admin review, execute cross-tenant tests with two isolated accounts, configure Auth redirect URLs/email provider, and rotate test credentials.

## Phase 3 product, media and inventory boundaries

- Product routes resolve the authenticated caller with `auth.getUser()` and `store_members`; no request body can select a seller, user, role or tenant. Postgres product/category constraints and RLS remain authoritative even if a route is bypassed.
- Products accept only `physical`, `digital` or `hybrid`; URLs are lower-case store-scoped slugs; money and stock are bounded integers. Compare-at prices cannot be below current prices. Product options are relational and seller-defined; attributes and customer input fields are separate and never silently become variants.
- Product creation is the `create_product_graph()` transaction. Variant generation creates only bounded Cartesian combinations or a `default` optionless variant, archives stale combinations, and rejects duplicate/invalid mappings. Direct variant table writes are not granted to authenticated members; prices/availability/image references go through `set_product_variant()`.
- `adjust_variant_inventory()` locks the variant row and writes immutable `inventory_changes` with before/after values, delta, reason and actor. No application path decrements stock for a cart, page view or WhatsApp open. Phase 4 must define confirmed-order decrement and idempotency separately.
- `product-media` and `digital-assets` are private Storage buckets. Upload routes use server-generated random paths, actual byte signatures, dimensions and size limits; browser MIME declarations and filenames are not trust boundaries. Seller responses use short-lived signed URLs. Digital assets have no public Storage or database policy and V1 fulfilment is manual through WhatsApp.
- Product images are private by default in V1. The public storefront can show catalogue records only after `is_public_product()` passes; it does not expose private digital files or unsigned object paths. Any later public image strategy must be explicitly reviewed.
- Publication/archive transitions use database RPCs. Public RLS excludes drafts, archived products, unavailable products, ineligible stores and products without a sellable active variant. Historical product/order meaning is protected by order-item snapshot columns for Phase 4.

## Phase 3 live verification still required

Migration 003 has not been applied in this sandbox. After Supabase is enabled and a non-production project is configured, separately verify: migration success against 001/002; owner/member/cross-tenant product/category/option/variant reads and writes; slug conflicts; private Storage upload/replace/delete/reorder/primary paths; MIME/size rejection; signed-URL expiry; public unpublished/archive/unavailable filtering; option-combination rejection; default variants; concurrent inventory locks/history; and snapshot preservation fixtures. Do not treat local typecheck/build/unit tests as live RLS or Storage acceptance.
