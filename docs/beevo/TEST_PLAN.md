# BEEVO release-candidate test plan

**Owner:** release engineering
**Environment rule:** disposable non-production Supabase, Razorpay test mode, Resend test/outbox recipient and preview deployment only. Never use production customer data, live-looking payment credentials or real customer messages.

## Retired seller UI and entitlement prerequisites

- Verify `/dashboard/` and former nested seller paths resolve through the protected maintenance boundary, render no seller data/forms, preserve the active-workspace gate, and keep `/dashboard/subscription/` on the verified-auth recovery path.
- Verify retained product/order/media APIs remain tenant-scoped and public storefront delivery remains eligible-only; the former Product Studio and seller-management UI are not part of this release surface.
- Verify migrations 011–012 are applied before testing provider/seller aggregate diagnostics, manual-access source tracking, private avatars or retained product/media contracts.

## Result vocabulary

- **Passed:** executed with expected evidence.
- **Failed:** executed and an acceptance criterion was not met; record reproduction and fix.
- **Skipped:** intentionally not executed by the command/configuration; never count as a pass.
- **Blocked:** could not execute because a required environment/tool was unavailable.
- **Not applicable:** deliberately outside the release scenario, with a reason.

## Fixtures and isolation

1. Create two seller accounts and one buyer fixture in a disposable Supabase project.
2. Give each seller a distinct store, one eligible published product with an image, one unpublished product, one archived product, physical/digital/hybrid coverage, options, variants, required input fields and tracked inventory.
3. Create active, expired, paused, suspended and setup-incomplete lifecycle fixtures without reusing production records.
4. Use a Razorpay test-mode account and fixed BEEVO plan rows only: ₹299/₹799/₹2,499 = 29900/79900/249900 paise. Do not test seller-customer payments through Razorpay.
5. Use a Resend test recipient and a protected job token. Record IDs and emails as redacted fixture labels, never secrets.
6. Install the Playwright browsers before execution and run both configured projects:

```bash
npx playwright install chromium
npm run test:e2e -- --project=chromium
npm run test:e2e -- --project=mobile
```

## Local automated gates

```bash
npm ci
npm run typecheck
npm test
npm run lint
npm audit --audit-level=high
npm audit --omit=dev --audit-level=high
npm run build
```

Review generated route output, `git diff --check`, response headers, browser icons, manifest, robots, sitemap and canonical/structured metadata from a production start.

## Desktop/mobile Playwright matrix

| Area | Desktop and mobile cases | Expected evidence |
|---|---|---|
| Auth | Signup validation and non-enumerating errors; email verification state; login/session persistence/logout; forgot/reset password; invalid/expired callback; protected dashboard/onboarding/API redirect | URL transitions, safe messages, no secret in page/log, 401/redirect boundaries |
| Onboarding | Five-step draft save/resume; slug availability/reserved/case-folding; physical/digital/hybrid product; logo upload limits; one-store completion; fixed plan catalogue and no free/trial | Reload persistence, accessible labels/statuses, one atomic store fixture |
| Retained product contracts | Product/category/options/variants/media API validation, publication/lifecycle gates and tenant isolation; no retired dashboard UI is expected | Seller A cannot see/update seller B; server error envelope and request ID |
| Variants/inventory | Seller-defined options; Cartesian cap; default variant; invalid combinations; variant price/availability; input fields/attributes; stock adjustment and history; concurrent confirmation | No negative stock, no cart/WhatsApp decrement, immutable history |
| Images | Upload byte-signature/size/dimension rejection; primary/reorder/replace/delete; seller signed URL; public eligible image; draft/expired/unavailable image denial; cross-tenant path denial | Private Storage remains denied to anon; public route streams only eligible image; no Storage path in HTML/RPC response |
| Storefront | Eligible store/catalogue/collection/product; unpublished/expired/suspended/not-found; image fallback; responsive navigation and keyboard focus | Correct 200/404, only eligible products/images, usable at 360/768/1024/1440 CSS px |
| Cart/checkout | Local cart hydration/corruption; quantity bounds; option/input validation; physical address; digital without address; server-authoritative total and stock; retry/conflicting idempotency key | Browser display cannot alter persisted paise snapshots; no stock decrement before confirmation |
| Orders/confirmation | Safe tokenized confirmation; refresh; retained seller order API list/detail/status transitions; seller confirm/cancel/fulfil; concurrent confirmation; retired dashboard boundary | Immutable snapshots, one state transition/event, no token in seller API, safe WhatsApp handoff |
| Subscriptions | Exact three plan cards in onboarding/marketing; create BEEVO Razorpay test order; valid/tampered/mismatched payment; duplicate/out-of-order webhook; expiry/manual renewal; retired subscription boundary | Only verified matching INR paise payment activates store; no seller-order payment or recurring mandate |
| Admin | Bootstrap once; unauthorized/admin-only views; bounded intervention reason; audit append-only; tenant-safe aggregates | No impersonation or raw customer/payment credentials; every intervention audited |
| Contact/email/jobs | Honeypot/rate limit/validation; outbox persistence; Resend success/failure/retry; cron auth, duplicate and concurrent job runs; expiry/reconciliation | No lost outbox row, bounded retry, constant-time job token, idempotent run |
| Legal/blog/SEO | Marketing routes, all article routes, legal/contact, robots/sitemap/canonical, icon/manifest/OG/JSON-LD | 200, accurate metadata, no fabricated claims, browser favicon and Apple icon load |
| Error/not-found | Unknown route, forced page error, failed image/provider/API response, retry and home recovery | Generic safe message, reference ID, no stack/secret/provider payload, expected 404/5xx |

## Live Supabase/RLS/Storage/concurrency plan

- Apply migrations 001–016 in filename order in an isolated project and record SQL/editor result.
- Verify RLS is enabled on private tables and legacy `product-media`, `digital-assets` and `store-assets` buckets remain non-public; when R2 is configured, verify the physical R2 bucket is private and credentials never reach the browser.
- Run anonymous, Seller A and Seller B reads/writes for profiles, stores, drafts, categories, products, options, variants, attributes, input fields, images, digital assets, image/video assets, customers, orders, subscriptions, outbox, analytics and audit rows.
- Verify the final onboarding logo path with the authenticated UPDATE grant, R2 upload path, replacement cleanup and retry after a simulated storage/database failure. Verify the current seller's unpaid slug returns available, a paid active store returns unavailable, and another seller cannot receive a false available result for the occupied slug.
- Verify `get_public_product_images` returns metadata only for `is_public_product` rows, cannot be used to enumerate unpublished/expired/cross-tenant images, and never returns `storage_path`.
- Request the public image route for eligible, draft, archived, expired, mismatched and deleted image IDs. Confirm anonymous direct Storage download is denied and route responses are generic for absent/ineligible IDs.
- Run two concurrent seller confirmations against one tracked variant and duplicate checkout/status requests. Assert row locks, idempotency, non-negative stock, one inventory delta and immutable snapshots.
- Test session expiry/refresh through `proxy.ts`, email verification, recovery callback and one-store/slug races.

## Provider/operations/deployment plan

- Razorpay: test-mode order creation, exact plan amount/currency, HMAC tamper, provider fetch mismatch, duplicate and out-of-order webhook, captured/refunded/failed state and expiry reconciliation.
- Resend: contact validation, outbox claim/ack, transient failure/backoff, permanent failure, duplicate worker and redacted logs.
- Jobs/admin: invalid/valid token, replay/concurrency, admin bootstrap one-time rule, interventions and audit rows.
- Preview deployment: env separation, host/origin, CSP/security headers if configured, callback URLs, cron schedule, dynamic storefront image route, favicon/manifest/OG/canonical/sitemap/robots and 404/500 recovery.

Evidence belongs in `TEST_RESULTS.md` with status vocabulary above. Any skipped required case keeps the release blocked.
