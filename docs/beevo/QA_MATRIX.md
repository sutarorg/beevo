# BEEVO — QA Matrix

## Phase 1 regression

| Check | Command | Status |
|---|---|---|
| Unit tests (format, content, preview flags) | `npm test` | ✅ Passing |
| Typecheck | `npm run typecheck` | ✅ Passing |
| Production build | `npm run build` | ✅ Passing |
| Marketing route/CTA E2E | `npm run test:e2e` | ⚠ Playwright browser was unavailable in the sandbox; run in CI |
| Marketing HTTP checks | `next start` + Python/HTTP | ✅ Phase 1 verified |
| Design system | `docs/beevo/DESIGN_SPEC.md` | ✅ Preserved; Phase 2 uses same CSS tokens/components |

## Phase 2 code checks

| Check | Command / asset | Status |
|---|---|---|
| TypeScript | `npm run typecheck` | ✅ Clean |
| Unit tests | `npm test` | ✅ 11/11 passing, including slug/phone/paise validation |
| Production route build | `npm run build` | ✅ Clean; 50 routes, auth/API/protected/storefront/lifecycle routes included |
| Next 16 SSR convention | `proxy.ts` + `@supabase/ssr@0.12.7` | ✅ Build detects Proxy; cookie `getAll`/`setAll` implemented |
| Auth forms | `components/AuthForm.tsx`, `VerificationPanel.tsx` | ✅ Server POST, disabled duplicate submit, loading/error/success/keyboard states |
| Onboarding forms | `components/OnboardingForm.tsx` | ✅ Five steps, draft save/resume, slug check, optional product/logo, valid plan selection |
| Server ownership | `create_store_for_current_user()` | ✅ RPC derives `auth.uid()`, owner unique constraint and atomic membership/settings creation in migration |
| API errors/CSRF | `lib/http.ts` + route handlers | ✅ Same-origin mutation boundary and stable error envelope |
| Browser E2E spec | `tests/e2e/auth.spec.ts` | ⚠ Configured tests require non-production Supabase variables; skipped without them |

## Live Supabase checks required before acceptance

These cannot be honestly marked passed without a connected non-production Supabase project. The user has Supabase connector off in this conversation; turn it on before using a connected project.

| Scenario | Required verification |
|---|---|
| Signup | New isolated account receives verification email; trigger creates exactly one profile; no store until onboarding |
| Duplicate signup | Same email returns a safe duplicate response; no duplicate profile/store |
| Email verification | Callback exchanges code, writes cookies, and resumes onboarding |
| Login/logout | Valid login persists across reload; invalid/unverified login fails; logout clears cookies |
| Password recovery | Known/unknown emails have non-enumerating response; valid recovery updates password; invalid/expired token fails |
| Session expiry | Expired access token refreshes through `proxy.ts`; invalid refresh redirects protected pages and returns 401 APIs |
| Onboarding persistence | Each draft step survives a reload/sign-out/sign-in and resumes at saved step |
| Store creation | RPC creates profile-linked store, owner membership, settings and optional product/variant atomically |
| One-store constraint | Two concurrent completion requests produce one store; second is idempotent/conflict, never a second owner row |
| Slug safety | Lowercase/hyphen rules, reserved routes, case-folded unique collision and concurrent slug race |
| Lifecycle | New store unpublished; publish denied without verified active subscription; expired/suspended/unpublished rows not public |
| Cross-tenant RLS | Seller A cannot select/update Seller B profiles, stores, drafts, catalogue, orders or storage objects |
| Public RLS | Anonymous can retrieve only published store/catalogue rows and no private seller/order/payment data |
| Unauthorized APIs | `/api/me`, profile, onboarding and logo endpoints return 401 without a valid cookie session |
| Logo upload | Only image JPG/PNG/WebP ≤2 MB under caller store path; old path removal and cross-store path rejection |

## How to run configured browser/integration checks

Use a non-production Supabase project and isolated accounts only. Do not put a service-role key in browser-exposed variables.

```bash
NEXT_PUBLIC_SUPABASE_URL=... \
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=... \
E2E_SUPABASE_URL=... \
E2E_TEST_EMAIL=phase2-owner@example.test \
E2E_TEST_PASSWORD='use-a-test-only-password' \
npm run test:e2e
```

The Playwright auth spec is intentionally skipped when these variables are absent. The isolated RLS integration spec is `tests/integration/phase2-rls.test.ts` and runs with `npm run test:integration` when `E2E_OWNER_A_*`, `E2E_OWNER_B_*` and `E2E_PRIVATE_STORE_A_SLUG` are supplied. These tests do not claim that live Auth or RLS passed in this sandbox.

## Visual/accessibility

- Phase 2 pages reuse Plus Jakarta Sans, forest/lime tokens, existing buttons, cards, form controls and responsive breakpoints.
- Auth/onboarding inputs have labels, focus outlines, `aria-invalid`, live error/status regions, keyboard-submit forms and disabled loading states.
- No new imagery was required. Logo upload is seller-supplied and replaceable.
