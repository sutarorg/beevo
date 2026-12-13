# BEEVO — final gap analysis

**Audit date:** 2026-12-13 UTC
**Branch:** `arena/805e7dc0-beevo`
**Decision:** source-complete for this pass; **not production-ready until the blocked live/browser gates are closed**.

## What is now covered

1. **Phase 1 marketing and SEO source audit** — public route metadata, article metadata/canonicals, sitemap, robots rules, alt text, illustrative UI labelling and fixed pricing copy were reviewed. The build includes 53 generated static pages and the sitemap/robots routes.
2. **Phase 2–4 application boundaries** — Auth/session usage, same-origin mutation protection, one-store ownership, product/category/variant boundaries, private media, guest order snapshots, WhatsApp handoff, seller confirmation and inventory policy were reviewed in source.
3. **Phase 5 platform systems** — Razorpay settlement/webhook boundaries, expiry/reconciliation, admin bootstrap/interventions, append-only audits, contact/outbox, protected jobs and aggregate analytics were reviewed in source. Documentation was refreshed from future-tense wording to implemented-but-unverified wording.
4. **Phase 6 hardening** — `006_phase6_final_hardening.sql` adds database triggers for cross-table store consistency and fixed plan protection. `DATABASE_SCHEMA_PHASE6.md` records the intended live checks.
5. **Claims and content honesty** — star ratings were removed from preview testimonials; sample and illustrative content is labelled; WhatsApp copy now distinguishes creating a request from opening a chat. `CONTENT_APPROVAL.md` defines the evidence/consent process for real testimonials.
6. **Media/asset audit** — `ASSET_MANIFEST.md` records the 12 static JPEGs, dimensions, bytes, alt text, crops, runtime private media controls and responsive delivery gaps.
7. **Validation tooling** — `next lint` was replaced with ESLint flat-config execution, low-risk unused-symbol warnings were reduced, the unit content-approval test was added, and the warning baseline is documented in `LINT_BASELINE.md`.

## Release blockers — close before production

### P0 — live database and tenant security

**Gap:** No connected Supabase project is enabled. Migrations 001–006 have not been applied or executed against real Postgres.

**Required evidence:**

- apply all six migrations in filename order to an isolated non-production project;
- capture migration success and any notices/errors;
- preflight existing rows before enabling Phase 6 triggers;
- inspect RLS, Storage policies, function security, `EXECUTE` grants and the service-role-only `is_super_admin`/settlement boundaries;
- run two-seller cross-tenant reads/writes, anonymous public filtering, category/store mismatch, input-field parent mismatch, inventory-history mismatch and fixed-plan rejection tests;
- run transaction/idempotency/concurrency tests for orders, inventory, settlement, webhooks and jobs.

**Why this blocks launch:** SQL parsing and source review cannot prove policy behaviour, extensions, trigger execution, deadlock handling, existing-data compatibility or transaction semantics.

### P0 — providers, email, jobs and deployment

**Gap:** Razorpay test/live operations, Resend delivery, Vercel cron and a deployed preview have not been exercised. Supabase/Vercel connected apps are off.

**Required evidence:**

- test-mode Razorpay valid, tampered, wrong-order, wrong-amount, wrong-currency, failed, duplicate, refund and out-of-order cases;
- raw-body webhook signature, event idempotency, reconciliation and secret/provider-ID redaction;
- Resend outbox claim/ack/retry/provider-failure checks;
- `JOB_RUNNER_TOKEN`/`CRON_SECRET` rejection and duplicate/concurrent job checks;
- Vercel preview with exact environment variables, Auth callback URLs, cron invocation and domain headers.

**Why this blocks launch:** the provider and scheduler boundaries are source-only in this checkout.

### P0 — browser, accessibility and responsive acceptance

**Gap:** Playwright was invoked, but Chromium is not installed. The final run reported 52 launch failures and 18 skipped tests; the failure is the missing headless executable, not an application assertion.

**Required evidence:**

- install the pinned Playwright Chromium executable;
- run desktop and mobile auth, smoke, product and storefront/order suites;
- verify keyboard/focus/error states and accessible names;
- inspect 360, 768, 1024 and 1440 CSS-pixel layouts, image crops, overflow, touch targets and CTA wording;
- capture screenshots or an equivalent deployed-preview review before claiming visual parity.

**Why this blocks launch:** no rendered behaviour, visual diff, Core Web Vitals or accessibility result can be inferred from a successful Next build.

### P0 — legal and testimonial approval

**Gap:** Legal pages are implementation drafts, and testimonials are sample placeholders.

**Required evidence:** authorised legal review; seller consent, claim/source evidence, exact-copy approval and image rights for every real testimonial. Until then, retain the current preview labels and do not add review/rating structured data.

## P1 — product and content decisions

### Public seller product images

The public storefront source currently returns catalogue/product/variant information but deliberately keeps uploaded product media private. Seller APIs use short-lived signed URLs; public product cards use a package icon/illustration. This is a safe privacy boundary, but it is also a product gap if the storefront promise requires real seller photography.

Before enabling public images, decide and test: consent/licence retention, signed or transformed delivery, responsive derivatives, cache invalidation, deletion/orphan cleanup, alt-text ownership, crop/focal-point behaviour and anonymous Storage policy. Do not solve this by making the private bucket public.

### SEO and social rendering

Source coverage is good for metadata, article canonicals, sitemap and robots. Remaining deployed-preview checks are exact canonical headers/HTML, title/description lengths, Open Graph/Twitter cards, dynamic store/product canonical URLs, noindex behaviour for tokenized/private routes, structured data policy and crawler access. Seller store URLs are dynamic and are intentionally not enumerated in the marketing sitemap until real eligible stores exist.

### Asset delivery and performance

Static JPEGs are small enough for the current source and `next/image` requests AVIF/WebP, but no browser/network measurement was possible. Measure LCP/CLS/INP, responsive transfer sizes, cache headers, image negotiation and mobile crop quality in a deployed preview. Runtime seller uploads currently store dimensions but do not generate derivatives; add them before sending originals broadly.

### Lint warning baseline

`npm run lint` exits 0 with 69 warnings and no errors. The remaining warnings are 51 `no-explicit-any` database/API boundary uses, nine state-in-effect findings, four dependency-array findings, three internal `location.assign` findings, one raw `<img>`, and one render-time `Date.now()` purity finding. They are visible and scoped in `LINT_BASELINE.md`, not silently disabled. A follow-up should replace boundary `any` with generated Supabase types, stabilize loaders/router navigation, and handle time/media rendering explicitly.

## P2 — maintenance follow-ups

- Decide whether the unused `public/images/story-orders.jpg` should remain; the current route graph has no code reference.
- Keep `README.md`, `DEPLOYMENT.md`, `SECURITY.md`, `API_CONTRACTS.md`, `DATABASE_SCHEMA.md` and `.env.example` aligned whenever a provider, migration or environment variable changes.
- After a live run, append migration version, fixture identifiers, provider mode, browser version, screenshot location and pass/fail evidence to the release record.
- Never claim live RLS, Storage, Auth, provider, cron, email, deployment, public product-image or browser verification from this repository-only pass.

## Exit criteria

This gap analysis can move from **not production-ready** to **release candidate** only when all P0 rows have recorded evidence in an isolated environment, the browser suite runs with a real executable, legal/content approval is complete, and the final report distinguishes passed, skipped and unavailable checks. Production launch should then be a separate change with production credentials and a rollback plan, not an implied consequence of this source audit.
