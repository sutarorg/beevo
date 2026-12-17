# BEEVO release-candidate test results

**Run date:** 2026-12-13 UTC
**Branch:** `arena/8f51488d-beevo`
**Status:** **RELEASE CANDIDATE — BLOCKED**

## Executed in this sandbox

| Check | Status | Result/evidence |
|---|---|---|
| `npm ci --ignore-scripts` | **Passed** | 504 packages installed; npm reported 0 vulnerabilities. |
| `npm run typecheck` | **Passed** | TypeScript completed with exit 0. |
| `npm test` | **Passed** | 92 tests passed; 11 live integration tests skipped because isolated Supabase/Auth variables are absent. |
| `npm run test:integration` | **Blocked/skipped by environment** | 11 integration tests were discovered and skipped; no live database connection was available. |
| `npm run lint` | **Passed with warnings** | ESLint completed with exit 0, 0 errors and 61 warnings. |
| `npm run build` | **Passed** | Next production build completed and enumerated 57 routes, including the admin shell, protected dashboard maintenance boundary and public storefront routes. |
| `npm audit --audit-level=high` | **Passed** | 0 vulnerabilities. |
| `npm audit --omit=dev --audit-level=high` | **Passed** | 0 production dependency vulnerabilities. |
| `git diff --check` | **Passed** | No whitespace errors. |
| Onboarding route/unit coverage | **Passed** | GET/POST auth, verified-user, empty/existing/malformed draft, missing table/privilege, partial merge, clearing, product/plan, conflicts, failed writes, profile/RPC failure and post-success cleanup cases are covered. |
| Onboarding UI unit coverage | **Passed** | Loading/error/retry, saved-step restore, save failure retention and duplicate-click protection are covered. |
| Local migration/source review | **Passed as source review only** | Additive migrations 008–012, owner-only policies, private avatar/media buckets, Product Studio constraints/RPC, public media metadata contract and schema-cache notifications were reviewed. This is not live PostgreSQL evidence. |
| Retired seller UI and entitlement source review | **Passed as source review only** | Former seller dashboard pages/components are removed; `/dashboard/**` resolves through one protected maintenance boundary; retained API/media/public-storefront contracts, onboarding return-path and admin diagnostic contracts remain present. Store-read failures map to 503 and subscription order/verify recovery remains server-protected. This is not browser/live-service evidence. |

## Required checks not completed

| Check | Status | Exact blocker and closure |
|---|---|---|
| Desktop Chromium Playwright | **Blocked** | `npx playwright install chromium` failed because the restricted runner could not reach `cdn.playwright.dev` (`ECONNRESET`). The full `npm run test:e2e` attempt could not launch Chromium. Install the browser in a networked CI/runner and rerun the configured `chromium` project. |
| Mobile Playwright | **Blocked** | Same Chromium executable/network blocker. Rerun the configured `mobile` project after installation. |
| Authenticated five-step onboarding E2E | **Blocked** | The dedicated `tests/e2e/onboarding.spec.ts` is present and environment-gated, but no disposable verified seller or browser executable was available. |
| Live Supabase migrations/RLS/Storage/Auth | **Blocked** | Supabase connector is off. No production or customer database was queried or changed. Turn on Supabase, use a disposable project, apply migrations 001–016 in order and run the two-seller onboarding, retained API/media, avatar and RLS matrix. |
| Production commit/HTTP/function-log comparison | **Blocked** | Vercel connector is off and the sandbox cannot query the production host. GitHub `main` base for this branch is `eca09d732c0d9476389891a89b390693b97e5f3c`; that is not evidence of the deployed production commit. Turn on Vercel and verify the deployment before release. |
| Preview/deployment verification | **Blocked** | Vercel connector is off; no preview deployment or live authenticated seller journey was exercised. |

## Acceptance interpretation

Local source, type, unit, build, local production HTTP and whitespace gates are green. The release remains **RELEASE CANDIDATE — BLOCKED** until Supabase/Vercel are enabled and the disposable live database plus desktop/mobile browser journey produces evidence for real draft persistence, retained private-media/API behavior, active-entitlement enforcement, RLS isolation and successful one-store creation. The retired dashboard boundary itself is source/build-verified but not live-auth browser-verified in this sandbox.
