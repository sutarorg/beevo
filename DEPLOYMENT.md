# BEEVO — deployment and release runbook

BEEVO is a Next.js application with Supabase Auth/Postgres, a private media layer (Cloudflare R2 for new uploads with a legacy Supabase Storage fallback) and a separate Razorpay subscription boundary. Use an isolated non-production project for every first migration, provider, email and cron test. The connected Supabase and Vercel apps are off for this branch; no live deployment or migration has been run from this sandbox.

## 1. Build and host

1. Push the current branch to GitHub and import the repository in Vercel with the Next.js preset.
2. Add the production domain only after the isolated acceptance matrix passes. Configure the DNS records Vercel provides.
3. Set the environment variables in `.env.example`; keep service-role, provider, email, job and bootstrap secrets server-only. Never expose them with a `NEXT_PUBLIC_` prefix.
4. Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` in CI before allowing a production deployment.
5. Verify `/sitemap.xml`, `/robots.txt`, canonical URLs, the public SEO pages and the shared storefront implementation with Product Studio template classes in a real preview deployment.

Required public variables:

- `NEXT_PUBLIC_SITE_URL` — the exact canonical origin, for example `https://beevo.in`.
- `NEXT_PUBLIC_SUPABASE_URL`.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or the legacy anon-key fallback).

Required server-only variables for the enabled features:

- `SUPABASE_SERVICE_ROLE_KEY` for verified provider settlement, admin interventions and scheduled jobs.
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` for BEEVO subscriptions only.
- `RESEND_API_KEY`, `EMAIL_FROM`, `CONTACT_RECIPIENT`, and `CONTACT_RATE_LIMIT_SECRET` for the contact outbox.
- `JOB_RUNNER_TOKEN` or `CRON_SECRET` for the protected job endpoint.
- `ADMIN_BOOTSTRAP_TOKEN` for the one-time first-admin bootstrap.
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `R2_BUCKET_NAME` to send new logos, product images and digital image/video assets to private Cloudflare R2. Leave all four unset only when the legacy Supabase Storage buckets are intentionally used.

## 2. Apply the database migrations

In a disposable/non-production Supabase project, apply these files in filename order:

1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_phase2_auth_onboarding_rls.sql`
3. `supabase/migrations/003_phase3_product_management.sql`
4. `supabase/migrations/004_phase4_orders_checkout.sql`
5. `supabase/migrations/005_phase5_platform_business_systems.sql`
6. `supabase/migrations/006_phase6_final_hardening.sql`
7. `supabase/migrations/007_public_product_image_delivery.sql`
8. `supabase/migrations/008_onboarding_integrity_repair.sql`
9. `supabase/migrations/009_r2_logo_and_slug_lifecycle.sql`
10. `supabase/migrations/010_commerce_workspace_additions.sql`
11. `supabase/migrations/011_dashboard_aggregate_contracts.sql`
12. `supabase/migrations/012_product_studio_profile_entitlements.sql`
13. `supabase/migrations/013_admin_registry_operability.sql`
14. `supabase/migrations/014_admin_service_role_read_privileges.sql`
15. `supabase/migrations/015_onboarding_subscription_read_privileges.sql`
16. `supabase/migrations/016_dashboard_seller_read_privileges.sql`

Use the Supabase CLI or SQL editor only after checking that the target project is isolated. Migration 003 creates private product and digital-asset buckets and the associated policies. Migration 004 creates the guest-order/snapshot and seller-confirmation boundaries. Migration 005 creates the subscription, provider, admin, audit, outbox, job and aggregate-analytics boundaries. Migration 006 adds database-level category/store, denormalized parent-store and fixed-plan guards. Migration 007 adds the metadata-only eligible-image RPC; it does not make Storage public. Migration 008 is an additive onboarding repair: it verifies/reconstructs the draft shape, owner-only policies, authenticated table grants and PostgREST schema notification without deleting data. Migration 009 grants the authenticated owner the missing store update privilege required for logo persistence, records the logo backend, accepts R2 media metadata and treats the current seller's unpaid store slug as available until an active subscription exists. Migration 010 adds seller commerce workspace contracts and migration 011 adds dashboard aggregate/admin contracts. Migration 012 adds private profile-avatar metadata and Storage policy, allowlisted Product Studio template/CTA/size-chart fields, mixed image/video metadata, the atomic Product Studio product-creation wrapper and the recreated public media metadata RPC. Migration 013 repairs drifted `admin_users` shape/privileges and explicitly reloads the PostgREST schema cache so the server-only registry query can see the table after an existing 005 deployment. Migration 014 grants the server-only service role the explicit read privileges required by the protected admin overview; it does not add browser policies and treats the optional seller-payment ledger safely when migration 010 is absent. Migration 015 grants authenticated sellers the narrow SELECT privileges required by the RLS-protected onboarding and subscription reads (`store_members`, plans, their subscription rows and their payment rows); it does not grant payment writes or bypass tenant RLS. Migration 016 grants the dashboard's authenticated seller reads for orders, order items, products and analytics events while retaining the existing member-scoped RLS policies. The server-only image/media delivery routes additionally require `SUPABASE_SERVICE_ROLE_KEY`; R2 requires all four `R2_*` variables and keeps the physical bucket private. Do not put either server-only credential set in a `NEXT_PUBLIC_` variable.

After application, record:

- migration success and any notices/errors;
- RLS enabled on every private table and Storage policy;
- function `EXECUTE` grants, especially service-role-only admin/provider helpers;
- the three fixed plans and their integer paise values;
- private bucket names and signed URL expiry;
- a clean rollback/restore plan before any production application.

Do not treat the committed SQL, local unit tests or a successful build as proof that Postgres accepted the migration or that RLS behaves correctly. This repository currently has no live migration result.

## 3. Configure Supabase Auth and Storage

Set the production Site URL and allow the exact callback paths:

- `https://beevo.in/auth/callback/`
- `https://beevo.in/auth/callback/?next=/onboarding/`
- `https://beevo.in/auth/callback/?next=/reset-password/`

Add equivalent Vercel preview callback URLs only for preview testing. Enable email verification and password recovery with a verified sender/SMTP configuration. Verify that recovery links create the expected callback session and that no external `next` path is accepted.

Confirm private legacy `store-assets`, `product-media`, `digital-assets` and `profile-assets` buckets if fallback storage is enabled. For R2, create one private bucket and configure the four `R2_*` variables; the application stores the logical `r2-media` value and uses server-side R2 uploads, signed seller URLs and eligibility-checked image/video streaming. Test avatar and product upload byte-signature checks, image/video size limits, path scoping, seller signed URL expiry, replacement/deletion cleanup and anonymous denial. Public seller images/videos are delivered only through `/api/storefront/images/{imageId}/` or `/api/storefront/media/{mediaId}/`: migration 007/012 return safe metadata without object paths, and the server-only routes re-check the public media RPC before reading either backend. Verify in an isolated project that direct anonymous Storage/R2 reads remain denied and that draft, expired, unavailable, cross-tenant and unexpected-bucket/media-type IDs return a generic denial. Do not make digital assets, avatars or R2 credentials public.

## 4. Configure Razorpay and email in test mode

Razorpay is used only to activate the BEEVO merchant subscription. It is not used for seller-customer orders. Before production:

1. Create test-mode credentials and a test webhook endpoint.
2. Verify the server creates orders only for the fixed plan amount read from the database, in INR paise, with partial payment disabled.
3. Exercise valid, invalid, duplicate, mismatched-order, mismatched-amount, mismatched-currency, failed and out-of-order callbacks.
4. Verify raw-body webhook HMAC checking, provider fetches, idempotent event handling, settlement activation, refunds/expiry and reconciliation.
5. Confirm provider IDs and secrets are not returned in public API responses or logged in audit payloads.
6. Configure Resend only after the contact outbox is tested for validation, rate limiting, claim/ack/retry and provider failure. Verify sender/domain and recipient configuration.

No live provider result is claimed in this repository-only audit.

## 5. Configure protected jobs and Vercel cron

`vercel.json` schedules `/api/jobs/?job=all` once daily at 00:00 UTC (05:30 IST), which is compatible with Vercel Hobby limits. The endpoint still requires a constant-time checked `JOB_RUNNER_TOKEN`/`CRON_SECRET`, records `job_runs`, claims work with database locks and bounds retries. Configure the same secret in Vercel and the isolated Supabase test environment; do not rely on the cron path itself as authentication. Upgrade to Vercel Pro and restore a higher-frequency schedule only if the operational requirements justify it.

After deployment, verify expiry, reconciliation and outbox jobs with controlled fixtures, duplicate invocations and concurrent invocations. Confirm a missed job does not reopen an expired storefront: public reads and guest-order creation independently require future active eligibility. Vercel cron scheduling has not been verified from this sandbox.

## 6. Release acceptance gates

Before production traffic, use two isolated seller accounts and a disposable buyer fixture to run:

- unit and integration suites, with the required `E2E_PHASE5_*` variables for live integration;
- Playwright Chromium smoke, auth, product-management and storefront/order flows;
- two-seller RLS reads/writes, Storage policy and signed URL checks;
- order idempotency, snapshot immutability and concurrent confirmation/inventory checks;
- Razorpay test-mode verification, webhook and reconciliation matrix;
- contact outbox, job-token, admin bootstrap/intervention and audit append-only checks;
- responsive/keyboard/accessibility review at 360, 768, 1024 and 1440 CSS-pixel widths;
- SEO/canonical/sitemap/robots and asset-crop review in a deployed preview.

Record pass/fail evidence in `docs/beevo/TEST_RESULTS.md` and summarize it in `docs/beevo/FINAL_QA_REPORT.md`. Use the full matrix in `docs/beevo/TEST_PLAN.md` and `docs/beevo/QA_MATRIX.md`. A skipped integration suite, missing browser executable, local build, or source review must be labelled as such rather than promoted to a live acceptance result.

## Operational notes

- `proxy.ts` is the Next 16 session-refresh convention; do not replace it with a client-only auth check.
- Static marketing pages are prerendered; auth, dashboard and storefront data paths are dynamic and require Supabase configuration.
- The customer-controlled WhatsApp URL is a handoff, not a sent/delivered/read confirmation. The customer must press Send and the seller confirms availability separately.
- Product uploads are private runtime media. Marketing JPEGs in `public/images` are illustrative assets and are catalogued in `docs/beevo/ASSET_MANIFEST.md`.
- If any secret reaches a browser bundle, log, repository or support ticket, revoke and rotate it before continuing the release.
