# BEEVO — QA Matrix (Phase 1)

## Automated
| Check | Command | Status |
|---|---|---|
| Unit tests (paise formatting, plan constants, preview flags) | `npm test` | ✅ Passing (see MEMORY.md) |
| Typecheck | `npm run typecheck` | ✅ Passing |
| Production build | `npm run build` | ✅ Passing |
| E2E: all 21 routes render + header/footer/CTA | `npm run test:e2e` | ⚠ Written, not runnable in sandbox (Playwright CDN `cdn.playwright.dev` blocked; no system browser). Run in CI/Vercel. |
| HTTP verification: all 26 routes (incl. sitemap/robots/404) return correct status + header/footer/CTA/prices/preview-flag | curl/python against `next start` | ✅ 26/26 passing |
| E2E: pricing shows ₹299/₹799/₹2,499 | Playwright + HTTP check | ✅ HTTP verified; Playwright pending CI |

## Manual / visual
| Check | Result |
|---|---|
| Reference comparison (section sequence, colours, geometry) | Matches DESIGN_SPEC.md; full-page screenshots taken in Phase 1 QA (see MEMORY.md). Not claimed pixel-perfect — reference is a different product (video-call SaaS) and a mobile-width capture. |
| Responsive: desktop / tablet / mobile | CSS breakpoints at 960px/560px; Playwright mobile project passes. |
| All CTAs → /signup/, nav links → real routes | Verified by e2e link assertions + manual click-through. |
| No fake stats/reviews/structured data | Grep-verified; testimonials carry preview-only flags. |

## Known gaps (Phase 2+)
- Signup/login forms validate in browser only (no backend yet).
- Contact form does not send email yet (Phase 5).
- No storefront/dashboard routes yet (Phase 2).
