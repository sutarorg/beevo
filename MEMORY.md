# BEEVO — Memory

## Current phase

**Phase 2 of 6 — AUTHENTICATION, ACCOUNT MANAGEMENT, SELLER ONBOARDING AND STORE OWNERSHIP**

Branch: `arena/35d7d60c-beevo` · base: `b855286adeb493705e3aec6b489ac1c12324f8ae` from `main` · status: active

## Phase 1 — complete

- Next.js 16.5 + React 19 + TypeScript App Router marketing site and design system.
- Plus Jakarta Sans self-hosted, deep forest-green + lime palette, inline SVG icons, zero emojis, responsive reference-faithful geometry.
- Marketing/use-case/legal/blog routes, 10 long-form SEO articles, 12 original AI images, sitemap/robots/404.
- Fixed business rules: ₹299 / ₹799 / ₹2,499 in integer paise, no free plan/trial, same features on paid terms, manual renewal, one default storefront theme, Razorpay subscriptions only, honest WhatsApp handoff.
- Phase 1 commits were merged to `main` in PR #1 at merge commit `b855286`.

## Phase 2 — implemented in this branch

### Authentication and session handling

- Updated `@supabase/ssr` to current npm release `0.12.7` while retaining `@supabase/supabase-js` 2.120.
- `lib/supabase/client.ts` creates the browser client with the public publishable key (legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` fallback).
- `lib/supabase/server.ts` creates a cookie-backed server client with working `getAll`/`setAll`; `getCurrentUser()` uses `auth.getUser()` rather than trusting `getSession()` for authorization.
- `proxy.ts` is the Next 16 proxy convention. It refreshes cookie sessions with `auth.getClaims()` and redirects anonymous users away from `/onboarding/` and `/dashboard/`; pages/API routes still call `getUser()` and RLS.
- Routes: `/signup/`, `/login/`, `/forgot-password/`, `/reset-password/`, `/verify-email/`, `/auth/callback/`, `/api/auth/*`, `/api/me`, `/api/profile`.
- Signup validates server-side, normalizes Indian WhatsApp numbers, passes only required profile metadata to Auth, handles duplicate-email responses, and sends a verification redirect.
- Auth callback exchanges the PKCE code for a session. Password recovery uses a non-enumerating response, callback exchange and a session-gated password update. Logout clears the local cookie session.
- Mutation routes check same-origin requests, validate JSON on the server, return stable `{ error: { code, message, field? } }` errors, and client forms disable duplicate submissions and expose loading/error/success states.

### Profile, onboarding and account management

- `supabase/migrations/002_phase2_auth_onboarding_rls.sql` adds profile timestamps, store business/contact/description/logo/selected-plan fields, explicit `lifecycle_status`, one-store unique constraint, and private `onboarding_drafts`.
- `auth.users` trigger creates/upserts exactly one profile safely. It does not accept a caller-provided user ID.
- `/onboarding/` is protected and resumable. `OnboardingForm` saves each step to `onboarding_drafts`; it collects business name/category/contact person, store name/slug/description, WhatsApp/business contact details, optional first product, optional JPG/PNG/WebP logo, and a valid intended plan.
- `create_store_for_current_user` is a SECURITY DEFINER RPC that derives the owner from `auth.uid()`, enforces one store per account, validates the slug and plan again, creates `stores`, owner `store_members`, `storefront_settings`, and an optional first product/price variant atomically. It never activates a subscription.
- `/dashboard/` and `/dashboard/account/` are protected. `/api/me` retrieves the current user/profile without returning raw Auth metadata; `/api/profile` updates only the caller's profile. Logo upload is private, type/size checked and scoped to the caller's store in Supabase Storage.
- Public URL is `/store/{slug}`. Only rows that are both `lifecycle_status = 'published'` and `is_published = true` pass the public RLS policy. Phase 2 leaves a new store `unpublished` because publishing requires a verified active subscription.

### Ownership, slugs and lifecycle

- Slugs are lowercase, 3–60 characters, alphanumeric segments separated by single hyphens; reserved application routes are rejected in both TypeScript and SQL.
- Server checks availability for UI feedback; the database has a unique lower-case slug index and a one-owner unique constraint. Concurrent creation is handled by the constraint/RPC error path.
- Lifecycle values: `setup_incomplete`, `unpublished`, `published`, `paused`, `subscription_expired`, `suspended`. `transition_store_lifecycle` is owner-only and exposed through `/api/store/lifecycle`; publishing requires an active subscription with a future period end; suspension can only be cleared by support. Expiry does not delete data and unpublished/expired stores do not pass public storefront RLS.
- All merchant reads/writes use the cookie client and RLS. Service-role is not used for normal seller operations.

### Database and RLS

- `002_phase2_auth_onboarding_rls.sql` enables policies for profiles, stores, members, settings, onboarding drafts, catalogue tables, customer/order tables, subscriptions, analytics and storage. Public catalogue/store policies require an explicitly published store; payment/webhook/outbox/contact/audit data has no broad public policy.
- Supabase project provisioning and live RLS execution have **not** been performed in this sandbox. The Supabase connector is off for this conversation; turn it on before using a connected Supabase project.

## Verification in this branch

- `npm run typecheck` — clean.
- `npm test` — 11/11 unit tests passing (format, content, slug/phone/price validation).
- `npm run build` — clean; 50 routes including Phase 2 API/protected/storefront/lifecycle routes; Next 16 `proxy.ts` detected.
- `tests/e2e/auth.spec.ts` — anonymous boundary and configured Supabase login/recovery tests. They require a non-production Supabase environment plus app `NEXT_PUBLIC_SUPABASE_URL`/publishable key and test credentials; they are skipped when those variables are absent.
- Playwright browser was unavailable in the sandbox during Phase 1; do not claim browser E2E or live RLS has passed until CI/non-production Supabase execution.

## Remaining / honest gaps

- A Supabase project must be provisioned, migrations 001 and 002 applied, Auth email provider/redirect URLs configured, Storage bucket created by migration, and an isolated test account used before claiming live authentication works.
- Resend verification email delivery depends on Supabase Auth email settings; transactional BEEVO email is Phase 5.
- Product catalogue CRUD/dashboard, customer order creation, WhatsApp handoff and checkout are not Phase 2 deliverables.
- Logo upload is implemented after store creation; it uses private Storage and needs a signed-public-asset strategy in the storefront phase.
- Legal pages remain drafts requiring authorised review.

## Exact Phase 3 dependencies

1. A configured Supabase project with migrations 001+002 applied, RLS verified, `subscription_plans` seeded, Auth redirect URLs set, and a non-production account/test store.
2. Razorpay account/test mode, subscription/order API credentials, webhook endpoint and signing secret; no seller-order payment credentials should be introduced.
3. Server-only Razorpay SDK/API integration that reads the authoritative plan amount from `subscription_plans`, never trusts browser price/plan amounts, verifies checkout signatures, and deduplicates webhook event IDs.
4. Phase 3 must add checkout/payment routes and an idempotent payment state machine that creates/extends `store_subscriptions` only after verified payment, writes `subscription_payments`, and transitions expired subscriptions without deleting stores/products/orders.
5. The existing `transition_store_lifecycle` function is the publishing gate: Phase 3 may allow an owner to request `published` only when the verified active subscription period is current. Manual renewal remains the V1 rule; no free plan/trial or automatic renewal.
6. Update the dashboard/onboarding plan CTA to open Razorpay checkout, add server/webhook integration tests with Razorpay test fixtures, and keep Razorpay secrets server-only.
