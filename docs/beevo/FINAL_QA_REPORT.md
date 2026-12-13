# BEEVO — final QA report

**Audit date:** 2026-12-13 UTC
**Branch:** `arena/805e7dc0-beevo`
**Base:** `002ad7593f8bfca9d38ef538f573d6e76db18e3f`
**Scope:** source, migration, content, asset, SEO and local validation review. No live Supabase, provider or deployment resources were enabled.

## Release conclusion

**Not production-approved from this sandbox.** The application source compiles and the pure/unit suite passes, but the release gates that prove database/RLS/Storage/Auth behaviour, payment/webhook behaviour, cron/email delivery, browser rendering and deployment are unavailable or blocked. The non-claims are intentional; a source review is not being promoted to a live acceptance result.

## Local validation

| Check | Result | Interpretation |
|---|---|---|
| `npm run lint` | **PASS**, exit 0; 0 errors, 69 warnings | ESLint flat-config command works. Warning inventory and scope are in `LINT_BASELINE.md`; warnings are not hidden. |
| `npm run typecheck` | **PASS**, exit 0 | TypeScript completed with no errors. |
| `npm test` | **PASS**, exit 0; 30 passed, 10 skipped; 7 files passed and 4 integration files skipped | Unit/content/validation tests passed. Skipped integration tests did not exercise a database. Vitest emitted a non-failing Vite config-loader warning. |
| `npm run test:integration` | **EXIT 0**, but 4 suites/10 tests skipped | `E2E_PHASE5_*`/live Supabase configuration is absent. This is a skipped test run, not integration acceptance. |
| `npm run build` | **PASS**, exit 0 | Next.js 16.5.1 compiled, TypeScript passed, 53 static pages generated, route manifest completed. |
| `npm run test:e2e` | **BLOCKED**, exit 1; 52 tests failed at browser startup and 18 were skipped | Playwright cannot launch because the Chromium headless executable is missing at `/home/user/.cache/ms-playwright/.../chrome-headless-shell`. The failures are launch-environment failures, not application assertions. No browser result is claimed. |
| `git diff --check` | **PASS** | No whitespace errors. |
| SQL parser review | **PASS for parsing only** | `pglast` parsed all six migration files. This does not prove PostgreSQL execution, extensions, existing-data compatibility, grants, RLS or transaction behaviour. |

## Source and security review completed

- Phase 5 source review covers authenticated subscription creation/verification, provider-side order/payment checks, raw-body webhook HMAC and idempotency, expiry/reconciliation, admin registry/audit, contact/outbox, protected jobs and aggregate analytics.
- `public.is_super_admin(uuid)` is no longer executable by `authenticated`; migration 005 grants it only to `service_role`.
- Settlement JSON no longer returns Razorpay order/payment IDs. The verification route only consumes settlement status, period and activation fields.
- The same-origin scan found no unprotected mutation route in the reviewed API surface, excluding intentionally token-protected jobs and raw-body webhooks.
- Browser-facing storefront code has no Razorpay/order-provider coupling. Razorpay remains a BEEVO merchant-subscription boundary, never seller-customer order payment.
- Migration 006 adds category/store, input-field parent-store, inventory-history parent and fixed subscription-plan trigger guards. It has not been applied.
- E2E auth/product-management gating now distinguishes a public Supabase environment from a configured seller account. Without the public environment, the suites skip at collection time; a browser is still required for any E2E execution.

## Content, asset and SEO review

- Preview testimonials remain explicit placeholders and have no star rating, customer count, review schema or verified-customer claim. `tests/unit/content-approval.test.ts` enforces the preview marker. Replacement steps are in `CONTENT_APPROVAL.md`.
- Product-story browser panels are labelled illustrative UI previews, not customer screenshots or live data.
- WhatsApp copy distinguishes “Create order request”, the saved confirmation, and the separate “Open WhatsApp” action. Copy does not claim that opening a chat means sent, delivered, read or confirmed.
- `ASSET_MANIFEST.md` inventories all 12 static JPEGs, dimensions/bytes, alt-text use, private runtime media boundaries, cropping and responsive-delivery gaps. Static asset provenance is declared but not independently verifiable from this checkout.
- Metadata exists for the static marketing/legal routes and dynamic article/store routes; `sitemap.xml` and `robots.txt` are included in the successful build. Rendered canonical, social-card, structured-data, responsive and crawler checks still require a browser/deployed preview.
- Public storefront data intentionally does not expose private seller-uploaded product images in the current V1 source. A future public-image strategy needs signed/derived delivery, consent/licence handling and a separate review.

## Blocked verification matrix

| Area | Evidence still required before launch |
|---|---|
| Supabase migrations | Apply 001–006 in an isolated project; record success, notices, existing-data preflight and rollback/restore evidence. |
| RLS and tenant isolation | Two seller fixtures for reads/writes, anonymous public filtering, admin/service-role grants, Phase 6 trigger rejection paths and no cross-tenant leakage. |
| Auth and Storage | Email verification/recovery, cookie refresh, private buckets, byte sniffing, signed URL expiry, replacement/deletion cleanup and orphan cleanup. |
| Orders and inventory | Guest idempotency, snapshot immutability, confirmation/cancellation state machine, concurrent stock locks and inventory history. |
| Razorpay | Test-mode valid/tampered/mismatched/duplicate/out-of-order callbacks, webhooks, refunds, reconciliation and secret/provider-ID non-disclosure. |
| Email and cron | Resend outbox delivery/retry/provider failure, job token, row-lock claims, duplicate runs, expiry and aggregate jobs. |
| Admin/audit | Bootstrap token, enabled-admin boundary, intervention reasons, append-only audit trigger and response redaction. |
| Browser/UI | Install Chromium, run desktop/mobile Playwright, inspect all route assertions, keyboard/focus states, responsive crops and accessibility. |
| Deployment | Vercel preview, environment variables, Auth callback URLs, cron invocation, domain/canonical headers, sitemap/robots and cache/performance behaviour. |
| Legal/content | Authorised review of Terms, Privacy, Refund and Acceptable Use; replace or remove preview testimonials only with consent/evidence. |

## Reproduction commands for the next environment

```bash
npm install
npm run lint
npm run typecheck
npm test
npm run test:integration
npx playwright install chromium
npm run test:e2e
```

Set isolated non-production Supabase/provider variables only in the test environment. Do not place credentials in Git or in this report. After live checks, append fixture IDs, timestamps, migration output and pass/fail evidence to the release record rather than claiming them from this repository-only result.
