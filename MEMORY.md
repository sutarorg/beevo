# BEEVO — Memory

## Current release state

- **Branch:** `arena/c6ba1d37-beevo` (active; do not switch branches).
- **Base revision:** `78366b579583eaa337a3e45c1aea3f14d263dcfe` from `main`.
- **Decision:** **RELEASE CANDIDATE — BLOCKED**. Local source/build/unit gates pass; required isolated live services and desktop/mobile browsers are unavailable.
- **Connected apps:** Google Drive is on; Supabase and Vercel are connected but off. Turn on the relevant app before using either integration. No live Supabase/Vercel verification has occurred.
- No secrets, supplied credentials, customer data, payment credentials or environment values were copied into the repository or documentation.

## Fixed business rules

- Exactly one default storefront theme.
- Only paid BEEVO plans: ₹299 / ₹799 / ₹2,499 at 29900 / 79900 / 249900 paise. No free plan, no trial, manual renewal.
- Razorpay is only for BEEVO subscriptions; seller-customer orders do not use Razorpay.
- WhatsApp is a customer-controlled handoff. The customer must press Send; opening WhatsApp is not sent/delivered/read/confirmed. Seller confirmation is a separate order state and inventory boundary.

## Source fixes in this release candidate

- `supabase/migrations/007_public_product_image_delivery.sql` adds `get_public_product_images(uuid[])`, a fixed-search-path `SECURITY DEFINER` RPC that returns only metadata for `is_public_product()` rows. It never returns Storage paths.
- `app/api/storefront/images/[imageId]/route.ts` re-checks eligibility, store/product path prefix and private bucket before server-side streaming. `product-media` and `digital-assets` remain private; no anonymous Storage policy was added. The route requires server-only `SUPABASE_SERVICE_ROLE_KEY` and fails closed when unavailable.
- `lib/server/storefront.ts` adds same-origin image URLs to eligible public products. Public catalogue, collection and product pages use `next/image` with the delivery route and icon fallback.
- `app/error.tsx` and `app/global-error.tsx` provide safe retry/home recovery. `lib/http.ts` adds bounded `request_id`, `x-request-id` and no-store error responses; `lib/observability.ts` provides redacted structured logging for the new route.
- `app/manifest.ts`, `public/favicon.ico`, SVG/PNG icons, Apple touch icon and `public/logo.svg` support browser/device identity. Root metadata includes canonical, icon, manifest, OG/Twitter and Organization/WebSite JSON-LD.
- Regression tests cover public image metadata/path boundaries, safe correlation errors, identity assets and not-found recovery.

## Verification completed

- `npm run typecheck`: passed.
- `npm test`: 33 passed, 10 skipped. The 10 required integration tests skip without isolated Supabase configuration; skips are not passes.
- `npm run build`: passed; 54 routes generated.
- `npm run lint`: exit 0, 0 errors, 70 warnings; see `docs/beevo/LINT_BASELINE.md`.
- `npm audit --audit-level=high` and `npm audit --omit=dev --audit-level=high`: 0 vulnerabilities.
- Local `next start` on `0.0.0.0:3001`: public/auth/legal 200, missing route 404, favicon/icons/manifest/robots/sitemap 200; image route returns safe 503 without server-only Supabase configuration.

## Blocked verification — do not claim as passed

- Playwright Chromium is unavailable. Prior `npx playwright install --with-deps chromium` failed on unavailable apt packages and `npx playwright install chromium` failed with CDN `ECONNRESET`. Desktop/mobile auth, onboarding, products, variants, images, storefront, cart, checkout, orders, subscriptions, admin, contact, legal/blog, not-found and forced-error flows remain blocked.
- Supabase migrations 001–007, RLS, Storage, Auth, tenant isolation, image eligibility, order/inventory concurrency and session behavior are not live-tested. Apply in an isolated non-production project only.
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
