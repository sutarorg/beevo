# BEEVO — QA Matrix

## Phase 1 regression

| Check | Command | Status |
|---|---|---|
| Unit tests (format, content, preview flags) | `npm test` | ✅ Passing |
| Typecheck | `npm run typecheck` | ✅ Passing |
| Production build | `npm run build` | ✅ Passing |
| Marketing route/CTA E2E | `npm run test:e2e` | ⚠ Playwright browser was unavailable in the sandbox; run in CI |
| Marketing HTTP checks | `next start` + HTTP | ✅ Phase 1 verified |
| Design system | `docs/beevo/DESIGN_SPEC.md` | ✅ Preserved; Phase 2/3 use the same CSS tokens/components and responsive workspace styles |

## Phase 2 code checks

| Check | Command / asset | Status |
|---|---|---|
| TypeScript | `npm run typecheck` | ✅ Clean |
| Unit tests | `npm test` | ✅ 22 passing; configured live tests skip without fixtures, including slug/phone/paise/product/media, storefront price and Phase 4 checkout/WhatsApp validation |
| Production route build | `npm run build` | ✅ Clean; complete Phase 2–4 auth/API/protected/storefront/product/category/cart/checkout/order route list generated |
| Next 16 SSR convention | `proxy.ts` + `@supabase/ssr@0.12.7` | ✅ Build detects Proxy; cookie `getAll`/`setAll` implemented |
| Auth forms | `components/AuthForm.tsx`, `VerificationPanel.tsx` | ✅ Server POST, disabled duplicate submit, loading/error/success/keyboard states |
| Onboarding forms | `components/OnboardingForm.tsx` | ✅ Five steps, draft save/resume, slug check, optional hybrid/physical/digital product/logo, valid plan selection |
| Server ownership | `create_store_for_current_user()` | ✅ RPC derives `auth.uid()`, owner unique constraint and atomic membership/settings/product creation in migration |
| API errors/CSRF | `lib/http.ts` + route handlers | ✅ Same-origin mutation boundary and stable error envelope |
| Browser E2E spec | `tests/e2e/auth.spec.ts`, `tests/e2e/product-management.spec.ts` | ⚠ Configured tests require non-production Supabase variables; the sandbox also lacks the Playwright Chromium executable |
| Migration source parse | `pglast` against 001, 002 and 003 | ✅ Parsed locally; no Supabase/PostgreSQL application result claimed |
| Built HTTP smoke | `next start` + HTTP | ✅ `/` and `/pricing/` 200; unconfigured `/api/products/` 503; unconfigured store slug 404 |
| Lint | `npm run lint` | ⚠ Legacy `next lint` is not compatible with this Next 16 project; no lint result claimed |

## Live Supabase checks required before acceptance

These cannot be honestly marked passed without a connected non-production Supabase project. The Supabase connector is off in this conversation; turn it on before using a connected project.

| Scenario | Required verification |
|---|---|
| Signup/verification | Isolated account receives verification email; Auth trigger creates exactly one profile and no store before onboarding; callback resumes onboarding |
| Login/logout/recovery | Valid login persists across reload, unverified/invalid login fails, logout clears cookies, recovery remains non-enumerating and rejects expired tokens |
| Session expiry | Expired access token refreshes through `proxy.ts`; invalid refresh redirects protected pages and returns 401 APIs |
| Onboarding persistence | Draft steps survive reload/sign-out/sign-in; completion creates one store, owner membership, settings and optional product/variant atomically |
| One-store/slug safety | Concurrent completion produces one store; reserved/case-folded slug conflicts and races are handled |
| Lifecycle/public RLS | New store unpublished; lifecycle publish denied without verified active subscription; expired/suspended/unpublished rows are not public |
| Phase 2 tenant boundaries | Seller A cannot select/update Seller B profiles, stores, drafts, catalogue, orders or storage objects; anonymous cannot read private seller/order/payment data |
| Logo storage | Only signed/validated JPG/PNG/WebP ≤2 MB under caller store path; cross-store path rejected |

## Phase 3 product-management checks

| Scenario | Required verification / local status |
|---|---|
| Product graph | `create_product_graph()` creates product, options, attributes, bounded variants and opening stock transactionally; local route/build coverage present |
| Product types/prices/SKUs | physical/digital/hybrid; integer paise cap 2,000,000,000; SKU trimmed length 1–100; new product inventory tracking defaults enabled |
| Categories | store-scoped CRUD, draft/published/archived lifecycle, restore and atomic active ordering |
| Images | JPG/PNG/WebP byte signatures, actual-size/dimension metadata, 20-image DB/API limit, private `product-media`, signed seller URLs, primary/reorder/replace/delete rollback behavior |
| Digital assets | PDF/ZIP/image/text byte signatures, 50 MB limit, private `digital-assets`, signed seller URLs, no public policy or automatic fulfilment |
| Options/variants | seller-defined options, separate customer fields/attributes, max 256 Cartesian combinations, default optionless variant, stale combination deactivation and RPC variant updates |
| Inventory | row lock, bounded non-negative stock, immutable `inventory_changes`, no cart/page-view/WhatsApp decrement |
| Public catalogue | only eligible published store, published active/available product and active/available sellable variant; anonymous/private media boundaries remain to verify live |
| Tenant isolation | Seller B cannot read/update Seller A private product graph, categories, options, variants, inventory history or media; requires two-account Supabase fixture |
| Live Storage/RLS | Supabase connector is off; migration/application, private bucket policy, signed URL expiry and cross-tenant checks remain pending |

## How to run configured browser/integration checks

Use a non-production Supabase project and isolated accounts only. Do not put a service-role key in browser-exposed variables.

```bash
NEXT_PUBLIC_SUPABASE_URL=... \
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=... \
E2E_SUPABASE_URL=... \
E2E_TEST_EMAIL=phase3-owner@example.test \
E2E_TEST_PASSWORD='use-a-test-only-password' \
npm run test:e2e
```

The Playwright auth/product specs are intentionally skipped when account variables are absent. The isolated RLS integration specs are `tests/integration/phase2-rls.test.ts` and `tests/integration/phase3-product-management.test.ts`; run `npm run test:integration` with two isolated accounts and the required product/store/variant fixtures. These tests do not claim that live Auth, RLS or Storage passed in this sandbox.

## Visual/accessibility

- Phase 2/3 pages reuse Plus Jakarta Sans, forest/lime tokens, existing buttons, cards, form controls and responsive breakpoints.
- Auth/onboarding/product/category inputs have labels, focus outlines, live error/status regions, keyboard-submit forms and disabled loading states.
- Product/media tables scroll on narrow screens; private image alt text uses sanitized seller metadata and signed URLs.
- Responsive browser/accessibility review remains pending because no Playwright browser is installed in this sandbox.

## Phase 4 local/code checks

| Check | Command / asset | Status |
|---|---|---|
| Phase 4 unit validation | `tests/unit/phase4-order.test.ts` | ✅ Passing: checkout IDs/quantities, guest phone/address/key validation and truthful encoded WhatsApp handoff |
| TypeScript | `npm run typecheck` | ✅ Clean after storefront/order implementation |
| Production build | `npm run build` | ✅ Clean; includes public storefront, cart, checkout, safe confirmation, seller orders and analytics routes |
| Migration source parse | `pglast` against 001–004 | ✅ Parsed locally; no database application result claimed |
| Diff whitespace | `git diff --check` | ✅ Clean after the current implementation pass |
| Browser storefront/order flow | `npm run test:e2e` | ⚠ Playwright Chromium is unavailable in this sandbox; route spec is provided for CI/non-production fixtures |

## Phase 4 live Supabase acceptance (required)

The Supabase connector is off and no production resource may be used. Apply migrations 001–005 to an isolated non-production project, then run the following with two seller accounts and dedicated public/provider fixtures:

| Scenario | Required verification |
|---|---|
| Lifecycle gates | Published + active subscription can browse/order; setup-incomplete, unpublished, paused, expired and suspended stores cannot accept orders; not-found stays generic and suspension details are not exposed |
| Public privacy | Anonymous reads include only eligible public store/contact/catalogue/category/attribute/option/input data; no owner profile, internal notes, customer, order, payment, subscription, private media or digital asset result |
| Product and variant validation | Cross-tenant product/variant IDs, archived/unavailable products, inactive/non-sellable variants, wrong option combinations, missing required custom inputs and unknown inputs fail atomically |
| Price/quantity/fulfilment | Browser price/total changes do not affect integer-paise snapshots; quantities are bounded; physical/hybrid requires address; digital-only succeeds without one and does not require physical data |
| Guest order/idempotency | Name/phone normalization, optional email/notes, customer creation, safe reference/token, all immutable snapshots, same-key retry and different-payload conflict; no partial order on failure |
| Inventory concurrency | Two seller confirmations against the same tracked variant cannot produce negative stock or two decrements for one order; carts, page views, checkout starts and WhatsApp opens create no inventory history |
| Status/events | Only NEW→CONFIRMED/CANCELLED, CONFIRMED→PROCESSING/CANCELLED and PROCESSING→COMPLETED/CANCELLED succeed; each actual transition has an event; confirmation/cancellation history is immutable |
| WhatsApp | Encoded `wa.me` URL contains persisted reference/item snapshot/total and seller number; UI says customer presses Send and never claims sent/delivered/read/confirmed |
| Seller isolation | Seller A cannot list/read/update Seller B orders, events, customers, snapshots or inventory; browser store/owner IDs are ignored |
| Analytics abuse | Arbitrary event names/PII/JSON are rejected or stripped, visitor/day cap holds, inactive stores do not record public events and seller reads return aggregates only |

## Phase 4 browser fixtures

`tests/e2e/storefront-orders.spec.ts` covers public route navigation and the customer-controlled WhatsApp wording when a non-production public fixture is configured. It is skipped without the isolated environment; full cart/checkout, fulfilment and seller-lifecycle browser coverage remains a required follow-up. `tests/integration/phase4-orders.test.ts` covers the database-level scenarios when the documented E2E Supabase variables and fixture IDs are supplied.

## Phase 5 local/code checks

| Check | Command / asset | Status |
|---|---|---|
| Provider/unit boundaries | `tests/unit/phase5-platform.test.ts` | ✅ Signature/raw-body, fixed terms, tampered amount/currency/order, webhook sanitization and Resend backoff cases are covered locally |
| TypeScript | `npm run typecheck` | ✅ Clean after Phase 5 routes/components |
| Production build | `npm run build` | ✅ Clean; includes subscription, contact, admin, analytics and jobs routes |
| Unit suite | `npm test` | ✅ 29 passing, 10 skipped; live Supabase/provider fixtures remain skipped |
| Migration source review | `supabase/migrations/005_phase5_platform_business_systems.sql` | ⚠ SQL reviewed as source only; no connected Postgres application result claimed |
| Provider calls | Razorpay test mode / Resend | ⚠ Not configured in this sandbox; no payment, webhook, email or delivery result claimed |
| Browser checks | `npm run test:e2e` | ⚠ Playwright Chromium unavailable; no browser result claimed |

## Phase 5 required non-production acceptance

These checks require the Supabase connector/project and isolated Razorpay test/Resend resources to be enabled. Do not run them against production data.

| Scenario | Required verification |
|---|---|
| Fixed plans | Only monthly ₹299/29900, quarterly ₹799/79900 and annual ₹2,499/249900 are queryable; arbitrary/free/trial plan or browser amount is rejected |
| Payment tampering | Altered plan/amount/currency/order ID/payment ID/signature is rejected; no activation or period extension occurs |
| Checkout success/failure | Test captured payment activates exactly once; failed payment persists failure without access; callback-only or provider-fetch failure never activates |
| Webhook security | Exact raw-body signature required; duplicate event is no-op; failed→captured settles; captured→old failed does not overwrite; current-payment refund revokes access safely while an older-payment refund does not revoke a later renewal; unrelated order is ignored; replay is durable |
| Calendar periods | Monthly/quarterly/annual add calendar months, including month-end cases; renewal before expiry extends from current end; expired renewal starts from current time |
| Expiry/restoration | Due job is idempotent, blocks public reads/orders, preserves all seller data, and renewal restores only the state previously made private by expiry |
| Admin bootstrap/escalation | Wrong/missing token, unverified user and second bootstrap fail; only registry admins can view/action; lifecycle/extension actions require a reason and create append-only audit rows; no impersonation |
| Contact/Resend | Invalid fields, honeypot and rate limit are handled; submission persists before outbox; Resend failure retries/backoffs then marks failed; success records provider ID; recipient is exact |
| Analytics isolation | Seller A sees only A aggregates; B sees only B; public events are real persisted rows; order creation and seller confirmation are server-only; no synthetic counters appear |
| Cron/job auth/idempotency | Missing/wrong token is rejected; expiry/reconciliation/email/cleanup/aggregate runs log status, safely retry, and do not double-activate/send/delete |
