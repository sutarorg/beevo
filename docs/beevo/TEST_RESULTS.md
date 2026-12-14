# BEEVO release-candidate test results

**Run date:** 2026-12-13 UTC
**Branch:** `arena/c6ba1d37-beevo`
**Status:** **RELEASE CANDIDATE — BLOCKED**

## Executed in this sandbox

| Check | Status | Result/evidence |
|---|---|---|
| `npm run typecheck` | **Passed** | TypeScript completed with exit 0 after the image/error/metadata changes. |
| `npm test` | **Passed** | 33 tests passed. 10 integration tests were **Skipped** because live isolated Supabase configuration/fixtures are absent; the skips are not passes. |
| `npm run build` | **Passed** | Next production build completed; 54 routes generated, including `/api/storefront/images/[imageId]/` and `/manifest.webmanifest`. |
| `npm run lint` | **Passed with warnings** | Exit 0, 0 errors, 70 warnings. Warning inventory is tracked in `LINT_BASELINE.md`; no lint error is hidden. |
| `npm audit --audit-level=high` | **Passed** | 0 vulnerabilities. |
| `npm audit --omit=dev --audit-level=high` | **Passed** | 0 vulnerabilities in the production dependency graph. |
| Production HTTP smoke | **Passed** | `next start -- -H 0.0.0.0 -p 3001`; `/`, `/pricing/`, auth/legal routes, `/robots.txt`, `/sitemap.xml`, `/favicon.ico`, `/icon.svg`, `/icon-192.png`, `/apple-touch-icon.png` and `/manifest.webmanifest` returned 200; an unknown route returned 404. |
| Structured image failure smoke | **Passed** | With no configured server-only Supabase key, the image delivery route failed closed with HTTP 503, safe message, `request_id`, `x-request-id` and `cache-control: no-store`; no provider detail was returned. |
| Source/migration review | **Passed as source review only** | Product image delivery, private buckets, RPC grants, error boundaries and metadata were inspected. This is not evidence that PostgreSQL accepted migration 007 or that live RLS/Storage behaves correctly. |

## Required checks not completed

| Check | Status | Exact blocker and closure |
|---|---|---|
| Desktop Chromium Playwright | **Blocked** | An explicit smoke attempt started 28 tests but every launch failed because `/home/user/.cache/ms-playwright/chromium_headless_shell-1259/.../chrome-headless-shell` is absent. Earlier `npx playwright install --with-deps chromium` could not obtain apt packages and `npx playwright install chromium` ended with CDN `ECONNRESET`. Install in a networked CI/runner and run the desktop project. |
| Mobile Playwright | **Blocked** | Same browser installation blocker. Run the `mobile` project after Chromium is installed. |
| Auth/onboarding/product/variant/image UI | **Blocked** | Requires the browser and isolated Supabase/Auth fixtures; current Playwright specs remain environment-gated. |
| Storefront/cart/checkout/orders | **Blocked** | Requires a public eligible fixture, applied migrations and browser. |
| Subscription/Razorpay | **Blocked** | No Razorpay test-mode fixture/credentials were loaded; no payment action was attempted. |
| Resend/outbox/jobs/admin | **Blocked** | No isolated provider/job/admin environment was enabled. |
| Live Supabase migrations/RLS/Storage/Auth/concurrency | **Blocked** | Supabase connected app is off. No production resource was used. |
| Vercel/deployment behavior | **Blocked** | Vercel connected app is off; no preview deployment was exercised. |

## Acceptance interpretation

The local source/build/test gates are green, but required live and browser suites are blocked. The release remains **RELEASE CANDIDATE — BLOCKED** until the live matrix in `TEST_PLAN.md` is executed and all P0/P1 items in `RELEASE_AUDIT.md` are closed.
