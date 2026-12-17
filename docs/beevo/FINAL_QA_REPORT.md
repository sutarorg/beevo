# BEEVO final QA report

**Date:** 2026-12-13 UTC
**Branch:** `arena/8f51488d-beevo`
**Decision:** **RELEASE CANDIDATE — BLOCKED**

## Executive summary

The source review found and fixed the onboarding state-machine, draft-merge/privilege, slug-availability, diagnostic-contract, public seller-image, missing root error-boundary and browser-identity gaps. The local production build and automated unit gates are green. This is not production approval: the required isolated Supabase/RLS/Storage/Auth/concurrency checks, Razorpay test-mode/Resend/jobs/admin checks, Vercel preview and desktop/mobile Playwright suites could not run in this sandbox.

## Local results

| Test | Result |
|---|---|
| `npm run typecheck` | **Passed** |
| `npm test` | **Passed: 92**; **Skipped: 11** live integration tests due absent isolated Supabase configuration |
| `npm run build` | **Passed**; 57 routes |
| `npm run lint` | **Passed** with 0 errors and 61 warnings |
| `npm audit --audit-level=high` | **Passed**; 0 vulnerabilities |
| `npm audit --omit=dev --audit-level=high` | **Passed**; 0 vulnerabilities |
| Local production HTTP smoke | **Passed** for public/auth/legal routes, 404, robots, sitemap, favicon/icons and manifest |
| New image route failure safety | **Passed**; no server-only config returns generic structured 503 with request ID and no-store |
| Browser/visual E2E | **Blocked**; Chromium executable unavailable and prior install attempts failed |

## Source acceptance review

- **Theme:** one default implementation remains; no theme selector or alternate theme catalogue was introduced.
- **Plans/payments:** source and unit checks preserve exactly 29900/79900/249900 paise, no free/trial plan, manual renewal and Razorpay-only subscription scope.
- **Order/WhatsApp:** checkout remains server-authoritative; WhatsApp opening stays customer-controlled manual Send; seller confirmation remains a separate state/inventory operation.
- **Retired seller UI:** former dashboard/Product Studio components and pages are removed; the dynamic protected maintenance boundary is source/build-verified, while retained product/media APIs and explicit active-entitlement gates remain server-side; live/browser acceptance remains blocked.
- **Images:** product originals remain private; metadata RPC and server stream are eligibility-checked. Direct public Storage read policy was not added. Live Storage/RLS proof is still blocked.
- **Private digital assets:** no public delivery path or policy was added; manual fulfilment remains the source boundary.
- **Recovery:** page/global boundaries and not-found recovery exist; forced runtime-error browser evidence remains blocked.
- **Identity/SEO:** favicon, icons, Apple touch icon, manifest, logo metadata, canonical, OG/Twitter and Organization/WebSite JSON-LD exist and served locally. Deployed browser/device and Google Search Console evidence is not available.

## Blocked mandatory gates

1. Apply migrations 001–016 to a disposable Supabase project and run the two-seller RLS/Storage/Auth/publication/image/order/inventory/concurrency matrix, including the protected retired-dashboard boundary.
2. Install Playwright Chromium and run desktop plus mobile specs, including all flows listed in `TEST_PLAN.md`.
3. Exercise Razorpay test mode, webhook idempotency, subscription expiry/reconciliation, Resend outbox/retry, protected cron, admin bootstrap/intervention and audit.
4. Deploy an isolated preview and verify host/origin, callback URLs, static assets, metadata, image route, security headers and 404/500 recovery.

## Final QA statement

Required skipped or blocked tests are not passes. Until the four gates above produce evidence and no P0/P1 defects remain, BEEVO must remain **RELEASE CANDIDATE — BLOCKED**.
