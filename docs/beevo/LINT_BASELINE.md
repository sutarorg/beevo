# BEEVO — lint baseline

**Audit date:** 2026-12-13 UTC
**Command:** `npm run lint` (`eslint .`)
**Current result:** exit 0, 0 errors, 90 warnings.

The lint command was changed from the removed/incompatible `next lint` entry point to the ESLint flat-config command. Warnings remain visible; they are not hidden with a blanket disable.

## Warning inventory

| Rule | Count | Scope decision |
|---|---:|---|
| `@typescript-eslint/no-explicit-any` | 56 | Keep warning-only at database/Supabase response boundaries and legacy integration fixtures for now. Replace with generated Supabase types and narrow JSON schemas in a dedicated typing pass. Do not use `any` for new security-sensitive input without validation. |
| `react-hooks/set-state-in-effect` | 18 | Keep warning-only while data-loading effects and local-storage hydration are refactored. Validate no stale or duplicate request behaviour in browser tests before changing these components. |
| `@next/next/no-img-element` | 5 | Review signed seller/media rendering paths with a trusted loader/`next/image` strategy before public media delivery. |
| `@typescript-eslint/no-unused-vars` | 4 | Remove unused values during the next component/data-boundary cleanup pass. |
| `react-hooks/exhaustive-deps` | 4 | Keep visible; stabilize loader callbacks or move data loading to a better server/client boundary during the component refactor. |
| `jsx-a11y/role-supports-aria-props` | 2 | Review the affected accessible controls during the browser/accessibility pass. |
| `@next/next/no-location-assign-relative-destination` | 1 | Replace the remaining internal `window.location.assign()` with Next router navigation in a focused client-navigation change. External Razorpay checkout navigation is a separate browser boundary. |

A small cleanup pass removed unused imports, unused route parameters, an unused onboarding field constant, an unnecessary category fetch, and an unused digital-media filename parameter. The remaining warnings are explicitly scoped rather than claimed as resolved.

## Release policy

- `npm run lint` must continue to exit 0 with no errors.
- New warnings should not be added without a reason recorded in the PR.
- The warning count should decrease in the typing/navigation/effect refactors; do not lower rule severity further to make the count look better.
- Live browser, RLS, Storage and provider acceptance remains independent of this lint baseline.
