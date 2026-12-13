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
| Unit tests | `npm test` | ✅ 16 passing; configured live tests skip without fixtures, including slug/phone/paise/product/media validation |
| Production route build | `npm run build` | ✅ Clean; complete Phase 2/3 auth/API/protected/storefront/product/category route list generated |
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
