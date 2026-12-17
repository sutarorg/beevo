# BEEVO — lint baseline

**Audit date:** 2026-12-13 UTC
**Command:** `npm run lint` (`eslint .`)
**Current result:** exit 0, 0 errors, 61 warnings.

The lint command was changed from the removed/incompatible `next lint` entry point to the ESLint flat-config command. Warnings remain visible; they are not hidden with a blanket disable.

## Warning inventory

| Rule | Count | Scope decision |
|---|---:|---|
| `@typescript-eslint/no-explicit-any` | 52 | Keep warning-only at database/Supabase response boundaries and retained integration fixtures for now. Replace with generated Supabase types and narrow JSON schemas in a dedicated typing pass. Do not use `any` for new security-sensitive input without validation. |
| `react-hooks/set-state-in-effect` | 7 | Keep warning-only while the remaining admin/auth/storefront data-loading effects and local-storage hydration are refactored. Validate no stale or duplicate request behaviour in browser tests before changing these components. |
| `@next/next/no-img-element` | 1 | Review the remaining signed avatar/media rendering path with a trusted loader/`next/image` strategy. |
| `@next/next/no-location-assign-relative-destination` | 1 | Replace the remaining internal `window.location.assign()` with Next router navigation in a focused client-navigation change. External Razorpay checkout navigation is a separate browser boundary. |

A small cleanup pass removed unused imports, unused route parameters, an unused onboarding field constant, an unnecessary category fetch, and an unused digital-media filename parameter. The remaining warnings are explicitly scoped rather than claimed as resolved.

## Release policy

- `npm run lint` must continue to exit 0 with no errors.
- New warnings should not be added without a reason recorded in the PR.
- The warning count should decrease in the typing/navigation/effect refactors; do not lower rule severity further to make the count look better.
- Live browser, RLS, Storage and provider acceptance remains independent of this lint baseline.
