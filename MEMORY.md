# BEEVO — Memory

## Current release state

- **Branch:** `arena/e5e086a0-beevo` (active; do not switch branches).
- **Base revision:** `78366a511748325d67ab1e4afcdb978b23f2f87f` from `main`.
- **Decision:** **RELEASE CANDIDATE — BLOCKED**. Local source/build/unit gates pass; required isolated live services and desktop/mobile browsers are unavailable.
- **Connected apps:** Google Drive is on; Supabase and Vercel are connected but off. Turn on the relevant app before using either integration. No live Supabase/Vercel verification has occurred.
- No secrets, supplied credentials, customer data, payment credentials or environment values were copied into the repository or documentation.

## Fixed business rules

- Exactly one default storefront theme.
- Only paid BEEVO plans: ₹299 / ₹799 / ₹2,499 at 29900 / 79900 / 249900 paise. No free plan, no trial, manual renewal.
- Razorpay is only for BEEVO subscriptions; seller-customer orders do not use Razorpay.
- WhatsApp is a customer-controlled handoff. The customer must press Send; opening WhatsApp is not sent/delivered/read/confirmed. Seller confirmation is a separate order state and inventory boundary.
- Seller workspace pages and seller APIs require a future active subscription entitlement. Subscription management, profile/onboarding recovery and first-payment flows remain reachable so sellers can renew.

## Source fixes in this release candidate

- `supabase/migrations/007_public_product_image_delivery.sql` adds `get_public_product_images(uuid[])`, a fixed-search-path `SECURITY DEFINER` RPC that returns only metadata for `is_public_product()` rows. It never returns Storage paths.
- `app/api/storefront/images/[imageId]/route.ts` and `app/api/storefront/media/[mediaId]/route.ts` re-check eligibility, store/product path prefix and private bucket before server-side streaming. `product-media` and `digital-assets` remain private; no anonymous Storage policy was added. The routes require server-only `SUPABASE_SERVICE_ROLE_KEY` and fail closed when unavailable.
- `lib/server/storefront.ts` adds same-origin image/video URLs to eligible public products. Public catalogue, collection and product pages use the private-media delivery routes with truthful fallback behavior.
- `app/error.tsx` and `app/global-error.tsx` provide safe retry/home recovery. `lib/http.ts` adds bounded `request_id`, `x-request-id` and no-store error responses; `lib/observability.ts` provides redacted structured logging.
- `app/manifest.ts`, browser icons, Apple touch icon and `public/logo.svg` support browser/device identity. Root metadata includes canonical, manifest, OG/Twitter and Organization/WebSite JSON-LD.
- `components/ProductStudio.tsx` stages local image/video files, supports desktop/mobile data-honest preview, allowlisted template/CTA choices, PATCH persistence, DELETE reconciliation, private signed seller media and server-validation disclaimers.
- `components/StorefrontProductPreview.tsx` is shared by create and saved-edit flows and selects the saved primary media without fabricating imagery, ratings, stock urgency or reviews.
- `components/ProductDetailManager.tsx` keeps committed media alt text, primary selection and ordering controls while Product Studio owns staged additions/removals.
- `supabase/migrations/011_dashboard_aggregate_contracts.sql` separates provider-verified subscription finance from seller-reported order payments, marks audited manual access, and supplies secure aggregate contracts.
- `app/api/admin/overview/route.ts` and `components/AdminWorkspace.tsx` expose protected source/registry/ledger/aggregate diagnostics without presenting seller order payments as platform revenue.
- `lib/server/store.ts`, `lib/server/seller-access.ts` and seller API routes fail closed with explicit `subscription_required`/`subscription_read_failed`/`store_read_failed` responses rather than misreporting an existing store or a dependency outage as missing. Helper-returning route contexts were audited; subscription history/order/verify retain their renewal path while mapping store lookup failures to 503.
- `components/OnboardingForm.tsx` and `lib/server/onboarding-entitlement.ts` preserve a safe internal return path through first payment and order expired subscription recovery deterministically. `store/lifecycle` now also uses the active-seller gate; onboarding/logo remains an explicit first-payment exception.

## Verification completed

- `npm run typecheck`: passed after the active-entitlement, Product Studio preview and documentation changes.
- `npm run build`: passed; 57 routes generated.
- `npm test`: 13 test files passed, 76 tests passed; 5 integration files/11 tests skipped because isolated Supabase/Auth fixtures are absent. Skips are not passes.
- `npm run lint`: exit 0, 0 errors, 90 warnings; see `docs/beevo/LINT_BASELINE.md` and the command output.
- `npm audit --audit-level=high` and `npm audit --omit=dev --audit-level=high`: 0 vulnerabilities.
- `git diff --check`: passed.
- Local production HTTP on `0.0.0.0:3001`: marketing/pricing/legal/manifest 200, missing route 404, unauthenticated/config-less seller API 503, private image route safe 503 with `x-request-id` and no-store.

## Blocked verification — do not claim as passed

- Playwright Chromium is unavailable. `npm run test:e2e` discovered the desktop/mobile suites, but 56 cases failed at browser launch because the Chromium executable is absent and 32 environment-gated cases were skipped. Install Chromium in a networked CI/runner and rerun both projects.
- Supabase migrations 001–012, RLS, Storage, Auth, tenant isolation, Product Studio upload/delete/primary/reorder, image/video eligibility, order/inventory concurrency and session behavior are not live-tested. Apply in an isolated non-production project only.
- Razorpay test-mode signature/provider/webhook flows, Resend/outbox, cron/jobs, admin interventions and deployment behavior are not live-tested.
- Google/browser-device rendering is source/local-HTTP checked only; Search Console and deployed cache/device behavior are unverified.

## Required documentation

- `docs/beevo/RELEASE_AUDIT.md`: status, fixes, evidence and exact unresolved defects.
- `docs/beevo/TEST_PLAN.md`: isolated test fixtures and complete desktop/mobile/provider/deployment matrix.
- `docs/beevo/TEST_RESULTS.md`: Passed/Failed/Skipped/Blocked evidence.
- `docs/beevo/FINAL_GAP_ANALYSIS.md`, `FINAL_QA_REPORT.md`, `QA_MATRIX.md`, `SECURITY.md`, `ASSET_MANIFEST.md`, `DEPLOYMENT.md`, `README.md`.

## Continuation rules

1. Do not use production Supabase, Vercel, Razorpay or Resend resources.
2. If live verification is requested, ask the user to turn on Supabase/Vercel integrations first; use isolated fixtures and never persist credentials.
3. Before changing the final status, rerun typecheck, tests, lint, audit, build, local smoke and both Playwright projects after the browser is installed.
4. Keep the exact final status wording to one of: `PRODUCTION READY`, `RELEASE CANDIDATE — BLOCKED`, or `NOT READY`.
