# BEEVO

WhatsApp-first online-store builder for Indian small businesses, independent sellers, creators and Instagram sellers. Each seller owns an independent storefront at `beevo.in/store/{slug}`; customers order through WhatsApp.

## Phase status

**Phase 1 — complete:** marketing foundation, design system, reference-faithful UI, content and SEO pages.

**Phase 2 — implemented in this branch:** real Supabase Auth with cookie-based SSR, email verification, password recovery/reset, protected routes, resumable seller onboarding, profile updates, one-store ownership, slug validation, lifecycle state and RLS migration. The implementation is ready for a configured non-production Supabase project; this sandbox has no project credentials.

**Next:** Phase 3 — Razorpay subscription checkout and verified payment activation. See `MEMORY.md` and `docs/beevo/ARCHITECTURE.md` for exact dependencies.

## Quick start

```bash
npm install
cp .env.example .env.local
# Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
npm run dev        # http://localhost:3000
npm test           # unit tests
npm run build      # production build
npm run test:e2e   # Playwright; auth integration needs the E2E variables below
```

Apply migrations in order to a non-production Supabase project:

```bash
supabase db push
# or apply supabase/migrations/001_initial_schema.sql then 002_phase2_auth_onboarding_rls.sql
```

Supabase Auth settings must allow these redirect URLs for the configured site:

- `https://{site-host}/auth/callback/`
- `https://{site-host}/auth/callback/?next=/onboarding/`
- `https://{site-host}/auth/callback/?next=/reset-password/`

## Phase 2 routes

Public auth pages: `/signup/`, `/login/`, `/forgot-password/`, `/reset-password/`, `/verify-email/`, `/auth/callback/`.

Protected seller pages: `/onboarding/`, `/dashboard/`, `/dashboard/account/`.

API routes use server-side validation and the caller's Supabase cookie session:

- `/api/auth/signup`, `/api/auth/login`, `/api/auth/logout`
- `/api/auth/resend-verification`, `/api/auth/forgot-password`, `/api/auth/reset-password`
- `/api/me`, `/api/profile`, `/api/onboarding`, `/api/onboarding/slug`, `/api/onboarding/logo`

The server never accepts a user ID or role from the browser. Ownership is resolved from `auth.uid()`, the `store_members` relationship and RLS. Signup creates the profile through the `auth.users` database trigger; onboarding creates one store atomically through `create_store_for_current_user`.

## Docs

- `MEMORY.md` — current project state, constraints and Phase 3 dependencies
- `DEPLOYMENT.md` — hosting and environment notes
- `docs/beevo/` — research, architecture, database, API, security, design, assets and QA
- `supabase/migrations/001_initial_schema.sql` — Phase 1 schema
- `supabase/migrations/002_phase2_auth_onboarding_rls.sql` — Phase 2 columns, trigger, RPCs, RLS and private logo storage
- `.env.example` — environment variable names only; never commit real secrets

## Fixed rules

- Plans: ₹299/1mo, ₹799/3mo, ₹2,499/12mo (integer paise: 29900/79900/249900). No free plan/trial; manual renewal.
- Exactly one default storefront theme.
- Razorpay is for BEEVO subscriptions only, never seller-order payments.
- WhatsApp order handoff is pre-filled; the customer presses send. Opening WhatsApp is never described as delivered/read.
- Public storefront data is readable only for explicitly published stores. A store cannot publish through Phase 2 without a verified active subscription.
- No fabricated stats, customer counts, endorsements or verified reviews.
