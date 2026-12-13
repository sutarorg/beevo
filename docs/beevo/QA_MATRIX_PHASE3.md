# BEEVO — Phase 3 QA matrix

## Local checks completed in this branch

| Check | Result |
|---|---|
| `npm run typecheck` | Passing after product/category/API/UI changes |
| `npm test` | Passing: 16 tests, 5 live integration tests skipped without Supabase; product validators and media byte-sniffing included |
| `npm run build` | Passing after the final Phase 3 edits; the complete App Router route list was generated. This does not infer live database acceptance. |
| Migration source audit | 001/002/003 parse with `pglast` as 52/91/253 statements; PostgreSQL/Supabase application has not been run because Supabase is off |
| Playwright product E2E | Added and skipped without isolated Auth/Supabase variables; the full command cannot launch here because the Playwright Chromium executable is not installed |
| Built HTTP smoke | `/` and `/pricing/` returned 200; `/api/products/` returned the expected 503 without Supabase config; an unconfigured store slug returned 404 |
| `npm run lint` | Not available with the legacy `next lint` script on Next 16; no lint result claimed |

## Required product scenarios

- Product create/read/update/archive is store-scoped; duplicate slug returns a conflict; product type accepts only physical/digital/hybrid.
- Category create/edit/reorder/publish/archive/restore is store-scoped; archived category does not appear publicly.
- Product images reject fake signatures, unsupported types, >6 MB, invalid dimensions and cross-tenant Storage paths; replacement removes the old object; primary selection and reorder are atomic; signed URLs are time-limited.
- Digital assets reject extension-only binaries and >50 MB, remain private, and can be removed; no public asset URL or automatic fulfilment is exposed.
- Zero/one/multiple seller-defined options generate valid Cartesian combinations; duplicate names/values, missing option values, stale combinations and >256 variants are rejected or archived safely.
- Products without active options receive exactly one `default` variant; variant price/compare-at/SKU/availability/image references remain server-validated; duplicate combinations are impossible.
- Attributes and customer input fields do not affect variant combinations.
- Inventory adjustments lock rows, reject negative stock, record immutable history and remain correct under concurrent requests. Cart/page-view/WhatsApp paths do not adjust stock.
- Anonymous/public queries exclude unpublished, archived and unavailable products and require an eligible published store.
- Seller B cannot read/update Seller A products, categories, options, variants, inventory history, images or digital assets.

## Live/non-production gate

The Supabase connector is off and no migration has been applied. With Supabase enabled, run the Phase 2 RLS suite plus `tests/integration/phase3-product-management.test.ts` and `tests/e2e/product-management.spec.ts` using isolated accounts/fixtures. Separately record migration success, RLS policy review, Storage policy review, signed URL expiry, concurrency results and responsive browser checks. Until then report these as pending, not passed.
