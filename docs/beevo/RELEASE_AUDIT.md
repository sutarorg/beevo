# BEEVO production-readiness audit

**Audit date:** 2026-12-13 UTC
**Branch:** `arena/8f51488d-beevo`
**Base revision:** `eca09d732c0d9476389891a89b390693b97e5f3c`
**Status:** **RELEASE CANDIDATE — BLOCKED**

## Scope

This audit covers the checked-in Next.js route tree, server APIs, client components, Supabase migrations 001–016, private Storage boundaries, provider/job code, metadata/assets, deployment configuration and local automated checks. The cleanup branch also retires the seller dashboard frontend and routes former dashboard paths through a protected maintenance boundary. Source inspection is not represented as live service acceptance. Supabase and Vercel integrations are off for this conversation, and no production or real-payment resource was used.

## Fixes included in this release candidate

- Added migration `007_public_product_image_delivery.sql`. A `SECURITY DEFINER` RPC returns only metadata for images attached to a currently eligible public product; it never returns a Storage path.
- Added `/api/storefront/images/[imageId]/`. It runs server-side with the service-role client, re-checks `is_public_product`, verifies the store/product path prefix, reads from private R2 `r2-media` or legacy `product-media`, and streams the image. No public Storage/R2 policy was added and digital assets remain private.
- Public catalogue, collection and product pages now render eligible seller images through the same-origin delivery route, with a truthful icon fallback and accessible alt text.
- Added root `app/error.tsx` and `app/global-error.tsx` recovery boundaries. Recovery screens do not expose stack traces or provider details and provide a retry/home path plus a client reference.
- API error envelopes now carry a bounded `request_id`, `x-request-id` response header and `cache-control: no-store`. New media delivery failures use structured, redacted server logs.
- Added `favicon.ico`, SVG/PNG browser icons, Apple touch icon, manifest, logo asset, Open Graph/Twitter metadata and Organization/WebSite JSON-LD with a PNG logo URL.
- Repaired onboarding with explicit loading/ready/error UI states, retry-safe draft loading, field validation, duplicate-save protection, partial-draft merge semantics, strict completion and a globally safe slug-availability RPC.
- Added migration `008_onboarding_integrity_repair.sql` and read-only diagnostics for the draft schema, owner-only RLS policies, authenticated SQL grants, store/profile dependencies and PostgREST schema cache.
- Added migration `009_r2_logo_and_slug_lifecycle.sql` to restore the missing authenticated store update privilege, persist logo backend metadata, keep an unpaid owner's slug available until subscription activation and accept the logical R2 media bucket.
- Retired the seller dashboard route tree and seller-only frontend components. Former `/dashboard/**` paths now share a protected maintenance boundary; seller APIs, public storefront delivery, onboarding and subscription purchase/recovery contracts remain separate and preserved. Live browser/database/provider acceptance remains pending.
- Added server-only Cloudflare R2 S3-compatible storage for new logos, product images and image/video digital assets with signed seller URLs and eligibility-checked storefront streaming; legacy Supabase Storage objects remain readable.
- Added onboarding route, slug route, UI state-machine, live RLS integration and desktop/mobile E2E coverage for persistence, resume, optional-product skip, failure recovery and one-store ownership.
- Added regression tests for public image metadata/path boundaries and correlation-safe errors, plus E2E assertions for browser identity assets and not-found recovery.

## Local evidence

| Area | Result | Evidence |
|---|---|---|
| TypeScript | **Passed** | `npm run typecheck` |
| Unit/integration command | **Passed with required skips** | `npm test`: 76 passed, 11 skipped; all 11 skips are live integration tests without configured isolated Supabase fixtures |
| Production build | **Passed** | `npm run build`; 57 routes generated, including the image delivery route and manifest |
| ESLint | **Passed with warnings** | `npm run lint`: exit 0, 0 errors, 61 warnings; see `LINT_BASELINE.md` |
| Dependency audit | **Passed** | `npm audit --audit-level=high` and `npm audit --omit=dev --audit-level=high`: 0 vulnerabilities |
| Local production HTTP | **Passed** | `next start` on `0.0.0.0:3001`: marketing/auth/legal routes 200, missing route 404, favicon/icon/manifest/robots/sitemap served, image route fails closed with structured 503 when server-only Supabase config is absent |
| Browser E2E | **Blocked** | Playwright Chromium is not installed; browser installation previously failed on unavailable apt packages/CDN `ECONNRESET` |
| Live Supabase | **Blocked** | Connector is off; migrations, Auth, RLS, Storage, RPCs and concurrency were not applied or exercised |
| Live Razorpay/Resend/cron/admin/deployment | **Blocked** | No isolated provider or deployment environment was enabled |

## Unresolved defects and launch impact

| ID / severity | Reproduction | Fix / required closure | Launch impact |
|---|---|---|---|
| **RC-001 / P0 — live data-plane acceptance absent** | Run `npm test` without isolated Supabase variables: 11 integration tests are skipped. Connected Supabase is off, so no migration/RLS/Storage/Auth result exists. | Turn on the Supabase integration, create a disposable project and apply 001–016 in order. Run the two-seller RLS, Storage, Auth, publication, image eligibility, inventory-lock and order-snapshot matrix in `TEST_PLAN.md`. | **Blocks launch.** Tenant isolation, private buckets, public image delivery, concurrency and lifecycle gates are not proven against Postgres/Storage.
| **RC-002 / P1 — required desktop/mobile browser acceptance absent** | Browser launch cannot start because the Playwright Chromium executable is unavailable; prior browser-install attempts failed as recorded above. | Run `npx playwright install chromium` in a networked CI/runner, then run `npm run test:e2e` for both `chromium` and `mobile` against isolated fixtures. Add trace/screenshots for failures and rerun after fixes. | **Blocks launch.** Auth, onboarding, product/variant/image UI, storefront/cart/checkout/orders, subscriptions, admin, contact, legal/blog, not-found and error recovery remain browser-unverified.
| **RC-003 / P1 — provider and operations acceptance absent** | No isolated Razorpay test-mode credentials, Resend outbox, protected job runner, admin fixture or Vercel preview was enabled. | Execute the provider/job/admin/deployment cases in `TEST_PLAN.md`; verify raw webhook signatures, idempotency, outbox retry, cron auth, admin audit, expiry and deployment headers/metadata. | **Blocks launch.** Subscription activation, email support, scheduled expiry/reconciliation and deployment behaviour have no live evidence.
| **RC-004 / P1 — new private-image delivery path needs migration/config rollout** | Without migration 007 or `SUPABASE_SERVICE_ROLE_KEY`, a public product image request returns a safe 404/503 and the storefront falls back or cannot query image metadata. | Apply migration 007 and configure the server-only service-role key in the isolated/production environment. Verify the bucket remains `public = false`, anonymous Storage access is denied, and eligible image requests stream only eligible objects. | **Blocks image acceptance until deployed.** The code is fail-closed rather than leaking private media, but a rollout without the migration/key will not display seller photos.
| **RC-005 / P2 — lint warning debt remains** | `npm run lint` exits 0 with 61 warnings, including explicit Supabase-boundary `any`, effect patterns, internal navigation warnings, accessibility-role warnings and existing image warning debt. | Refactor generated database types, effect loaders, router navigation and time injection in a follow-up hardening pass; keep warnings visible and prevent new warning growth. | Does not block a controlled RC by itself, but increases maintenance/regression risk and should be tracked before general availability.

## Acceptance decision

This is a **RELEASE CANDIDATE — BLOCKED**, not a production approval. The source-level blockers found in the prior audit were fixed in this working tree, but the required isolated live services and desktop/mobile browsers remain unavailable. Do not claim `PRODUCTION READY` until RC-001 through RC-004 are closed with evidence.
