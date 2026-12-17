# BEEVO release QA matrix

**Date:** 2026-12-13 UTC
**Decision:** **RELEASE CANDIDATE — BLOCKED**
**Status vocabulary:** Passed / Failed / Skipped / Blocked / Not applicable. A skipped required test is not a pass.

## Local gates

| Matrix item | Command/evidence | Status |
|---|---|---|
| TypeScript | `npm run typecheck` | **Passed** |
| Unit + integration runner | `npm test` | **Passed: 92**; **Skipped: 11 required live integration tests** |
| Production build | `npm run build` | **Passed: 57 generated routes** |
| ESLint | `npm run lint` | **Passed with 0 errors / 61 warnings** |
| Dependency audit | `npm audit --audit-level=high`; production-only audit | **Passed: 0 vulnerabilities** |
| HTTP route smoke | `next start` bound to `0.0.0.0` | **Passed locally**: public/auth/legal 200, unknown route 404, robots/sitemap 200 |
| Error envelope | API/image failure request | **Passed locally**: safe message, request ID, no-store response |
| Browser identity | favicon/icons/manifest/logo + metadata | **Passed locally**: static resources 200 and HTML links/JSON-LD present |
| Desktop/mobile browser | Playwright Chromium | **Blocked**: browser executable/install unavailable |

## Required feature matrix

| Area | Acceptance cases | Local source/unit | Live/browser |
|---|---|---|---|
| Auth | Signup, verification, login, cookie session, logout, recovery/reset, callback, anonymous protected redirects | Source reviewed; unit validation **Passed** | **Blocked**: isolated Auth + Playwright |
| Onboarding | Draft resume, slug races/reserved values, one store, product type, logo, fixed paid plans | Source reviewed; build **Passed** | **Blocked**: Auth/RPC/Storage + Playwright |
| Products/categories | Tenant CRUD, archive/publish, category state/order, price/SKU/type bounds | Source reviewed; unit/build **Passed** | **Blocked**: two-seller RLS + Playwright |
| Options/variants/fields | Seller-defined Cartesian variants, default variant, max bound, input fields separate, invalid mappings | Unit/source **Passed** | **Blocked**: live RPC/RLS + Playwright |
| Retired seller UI / entitlement | Former dashboard/Product Studio UI removed; protected maintenance boundary, retained API/media contracts, explicit active subscription and renewal gates | Source/build **Passed** | **Blocked**: live Supabase/RLS/Storage + Playwright |
| Images | Byte sniff/limits, seller signed URLs, primary/reorder/replace/delete, public eligible route, private bucket | Unit/source **Passed**; image route fails closed without config | **Blocked**: migration 007/Storage + Playwright |
| Digital assets | Private byte-sniffed upload, seller-only signed URLs, no public policy/manual fulfilment | Source reviewed; build **Passed** | **Blocked**: live Storage/RLS |
| Storefront | Eligible store/product/collection, subscription/lifecycle gate, product image, fallback, not-found | Source/build/HTTP **Passed** without live fixture | **Blocked**: public fixture + Playwright |
| Cart/checkout | Browser persistence, quantity/input/address validation, server price/snapshot, idempotency | Unit/source **Passed** | **Blocked**: live Supabase + Playwright |
| Orders | Guest request, tokenized confirmation, seller transitions, inventory lock/concurrency, separate WhatsApp Send | Unit/source **Passed** | **Blocked**: live RPC/concurrency + Playwright |
| Subscriptions | Exactly ₹299/₹799/₹2,499, Razorpay signatures/provider fetch, webhook idempotency, manual renewal | Unit crypto/catalogue **Passed** | **Blocked**: Razorpay test mode + Playwright |
| Admin/audit | Bootstrap, authorization, bounded intervention, append-only audit and aggregates | Source reviewed | **Blocked**: live admin fixture + Playwright |
| Contact/outbox | Validation, honeypot/rate limit, persistence, Resend retry/ack | Source reviewed | **Blocked**: isolated Resend/outbox |
| Jobs/cron | Token, idempotency, locks, expiry/reconciliation/outbox | Source/unit reviewed | **Blocked**: live job runner/deployment |
| SEO/assets | canonical, robots, sitemap, favicon/browser icons, manifest, OG/Twitter, logo JSON-LD | Local HTTP **Passed** | Deployment/browser/Google observation **Blocked** |
| Recovery | root/page/global error, safe structured API error, retry/home, 404 | Source/build/404/error route smoke **Passed** | Forced browser error **Blocked** |

## Isolation/security matrix

| Actor | Must be able to | Must not be able to |
|---|---|---|
| Anonymous buyer | Read eligible store/catalogue/category/variant metadata and eligible image bytes through the route; create a valid guest order | Read unpublished/expired/cross-tenant products, Storage objects directly, seller/customer/order/payment/subscription/digital data |
| Seller A | Manage only own store/product/category/variant/image/digital/order data | Read or mutate Seller B data; bypass server price/status/tenant checks |
| Seller B | Same as Seller A for own store | Read Seller A private records or images |
| Admin | Use bounded, audited platform intervention | Impersonate sellers, reveal payment/customer secrets, bypass audit |
| Job runner | Run protected idempotent expiry/reconciliation/outbox jobs | Run without token or expose secrets in response |

**Live verification of this table is blocked while the Supabase integration is off.**

## Browser/fixture execution

See `TEST_PLAN.md` for fixture creation, commands, desktop/mobile matrix and provider/deployment cases. Record each row as Passed, Failed, Skipped, Blocked or Not applicable in `TEST_RESULTS.md`.
