# BEEVO

WhatsApp-first online-store builder for Indian small businesses, independent sellers, creators and Instagram sellers. Each seller owns an independent storefront at `beevo.in/store/{slug}`; customers order through WhatsApp.

## Phase status

**Phase 1 — complete:** marketing foundation, design system, reference-faithful UI, content and SEO pages.

**Phase 2 — implemented:** real Supabase Auth with cookie-based SSR, email verification, password recovery/reset, protected routes, resumable seller onboarding, profile updates, one-store ownership, slug validation, lifecycle state and RLS migration.

**Phase 3 — server contracts retained:** physical/digital/hybrid products, seller-defined options and bounded variants, private media, inventory history, customer input fields, persisted public catalogue and tenant-scoped APIs remain in the repository. The former seller product/category frontend is retired; live Supabase migration/RLS/Storage verification remains pending because the connector is off.

**Phase 4 — public and server contracts retained:** public storefront catalogue/product/collection routes, browser-local cart, guest checkout, authoritative order snapshots, seller-confirmation inventory policy, safe order confirmation and non-PII funnel analytics remain available. The former seller order-management frontend is retired; live Supabase/RLS/concurrency verification remains pending.

**Phase 5 — implemented in this branch:** verified BEEVO subscriptions through Razorpay, webhook/idempotent settlement, expiry/reconciliation jobs, admin/audit controls, contact outbox, protected cron execution and aggregate analytics. Razorpay is for BEEVO subscriptions only; seller-customer orders still use the customer-controlled WhatsApp handoff. Live provider, database, cron, email and deployment verification remains pending.

**Phase 6/7/8 — source hardening and release candidate:** migrations 006–007 add cross-table guards and metadata-only eligible public-media delivery while keeping Storage private. Migrations 010–012 retain commerce ledgers, aggregate/admin contracts, private profile media, Product Studio presentation/media contracts and the active-subscription entitlement gate for server/API compatibility. Root/global recovery, correlation-safe errors, browser identity assets, metadata and release QA documents are included. The seller dashboard frontend is intentionally retired and replaced by a protected maintenance boundary. Live migration/RLS/Storage/provider/browser/deployment acceptance remains pending, so the status is **RELEASE CANDIDATE — BLOCKED**.

## Quick start

```bash
npm install
cp .env.example .env.local
# Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
npm run dev        # http://localhost:3000
npm test           # unit tests
npm run build      # production build
npm run test:e2e   # Playwright; auth integration needs the E2E variables below
```

Apply migrations in order to a non-production Supabase project:

```bash
supabase db push
# or apply supabase/migrations/001_initial_schema.sql through 012_product_studio_profile_entitlements.sql in filename order
```

Supabase Auth settings must allow these redirect URLs for the configured site:

- `https://{site-host}/auth/callback/`
- `https://{site-host}/auth/callback/?next=/onboarding/`
- `https://{site-host}/auth/callback/?next=/reset-password/`

## Routes

Public auth pages: `/signup/`, `/login/`, `/forgot-password/`, `/reset-password/`, `/verify-email/`, `/auth/callback/`.

Protected seller routes: `/onboarding/` remains the setup and first-payment recovery flow. `/dashboard/` and all former nested seller paths (`account`, `products`, `categories`, `orders`, `analytics`, `discounts`, `store` and `subscription`) resolve through one server-protected maintenance boundary; subscription uses verified-auth protection so renewal links can preserve their return path, while other dashboard paths retain the active seller-workspace gate. No retired seller UI or seller data is rendered.

Public storefront pages use one default implementation: `/store/{slug}/`, `/store/{slug}/products/{productSlug}/`, `/store/{slug}/collections/{categorySlug}/`, `/store/{slug}/cart/`, `/store/{slug}/checkout/` and token-protected `/store/{slug}/order-confirmation/{reference}/`.

API routes use server-side validation and the caller's Supabase cookie session where authentication is required:

- `/api/auth/signup`, `/api/auth/login`, `/api/auth/logout`
- `/api/auth/resend-verification`, `/api/auth/forgot-password`, `/api/auth/reset-password`
- `/api/me`, `/api/profile`, `/api/onboarding`, `/api/onboarding/slug`, `/api/onboarding/logo`
- `/api/products`, `/api/products/{id}`, publication, categories, options/values, variants, inventory, attributes, input fields, private images/media and private digital assets
- `/api/store/{slug}/availability`, `/api/store/{slug}/orders`, `/api/orders`, `/api/orders/{id}`, `/api/store/{slug}/analytics`, `/api/analytics`
- `/api/products/{id}/media` — Product Studio's private staged image/video upload and signed seller-media contract
- `/api/storefront/images/{imageId}` and `/api/storefront/media/{mediaId}` — server-only eligible public-media delivery; these routes never expose a Storage path or make the private bucket public
- `/api/admin/overview` — protected operations diagnostics and separated provider/seller ledgers

The server never accepts a user ID, store ID or role from the browser. Ownership is resolved from `auth.uid()`, the `store_members` relationship and RLS. The retired dashboard boundary and seller APIs fail closed unless the relevant authentication and entitlement checks pass; onboarding and the marketing subscription purchase flow remain available so a seller can renew. Signup creates the profile through the `auth.users` database trigger; onboarding creates one store atomically through `create_store_for_current_user`; the retained product API uses the Product Studio-aware `create_product_graph_with_studio` contract even though its former dashboard UI is retired.

## Docs

- `MEMORY.md` — current project state, constraints and release verification notes
- `DEPLOYMENT.md` — hosting, migration and environment notes
- `docs/beevo/` — research, architecture, database, API, security, design, assets and QA
- `supabase/migrations/001_initial_schema.sql` — Phase 1 schema
- `supabase/migrations/002_phase2_auth_onboarding_rls.sql` — Phase 2 columns, trigger, RPCs, RLS and private logo storage
- `supabase/migrations/003_phase3_product_management.sql` — Phase 3 product graph, RPCs, RLS and private media buckets
- `supabase/migrations/004_phase4_orders_checkout.sql` — Phase 4 orders, snapshots, confirmation inventory and analytics RPCs/RLS
- `supabase/migrations/005_phase5_platform_business_systems.sql` — subscriptions, Razorpay boundaries, admin/audit, outbox, jobs and analytics
- `supabase/migrations/006_phase6_final_hardening.sql` — cross-table integrity and fixed-plan catalogue guards
- `supabase/migrations/007_public_product_image_delivery.sql` — metadata-only eligible image RPC; private Storage remains private
- `supabase/migrations/008_onboarding_integrity_repair.sql` — additive onboarding schema, RLS, privilege and PostgREST-cache repair
- `supabase/migrations/009_r2_logo_and_slug_lifecycle.sql` — fixes authenticated logo persistence, records media backend, enables R2 metadata and keeps pre-subscription slugs available to their owner
- `supabase/migrations/010_commerce_workspace_additions.sql` — seller order-payment records, commerce workspace contracts and related RLS
- `supabase/migrations/011_dashboard_aggregate_contracts.sql` — separated provider finance aggregates, manual-access source tracking, secure seller analytics and admin diagnostics contracts
- `supabase/migrations/012_product_studio_profile_entitlements.sql` — private avatars, Product Studio fields, mixed image/video media and atomic create wrapper
- `supabase/migrations/013_admin_registry_operability.sql` — repairs the server-only admin registry contract
- `supabase/migrations/014_admin_service_role_read_privileges.sql` — server-only admin overview read privileges
- `supabase/migrations/015_onboarding_subscription_read_privileges.sql` — authenticated RLS read privileges for store membership and subscription recovery/payment flows
- `supabase/migrations/016_dashboard_seller_read_privileges.sql` — authenticated RLS read privileges retained for seller API/contract compatibility; the former dashboard frontend no longer consumes them
- `supabase/sql/add_admin_by_email.sql` — administrator-run SQL for adding a verified Auth email to the super-admin registry
- `docs/beevo/ONBOARDING_DIAGNOSTICS.sql` — read-only live onboarding schema, policy, privilege and migration checks
- `docs/beevo/DATABASE_SCHEMA_PHASE6.md` — Phase 6 guard rationale and live verification steps
- `docs/beevo/DATABASE_SCHEMA_PHASE7.md` — private eligible public-image RPC and server delivery boundary
- `docs/beevo/API_CONTRACTS_PHASE4.md` — order-system implementation and acceptance boundary
- `docs/beevo/API_CONTRACTS_PHASE7.md` — private eligible public-image delivery contract
- `docs/beevo/RELEASE_AUDIT.md` — current release decision, fixed defects and exact unresolved blockers
- `docs/beevo/TEST_PLAN.md` — isolated live/browser/provider/deployment test plan
- `docs/beevo/TEST_RESULTS.md` — executed results with Passed/Failed/Skipped/Blocked labels
- `docs/beevo/FINAL_GAP_ANALYSIS.md` — release gaps and explicit non-claims
- `docs/beevo/FINAL_QA_REPORT.md` — QA summary and blocked live/browser checks
- `docs/beevo/QA_MATRIX.md` — feature/isolation acceptance matrix
- `docs/beevo/ASSET_MANIFEST.md` — static/runtime/browser asset inventory and delivery audit
- `docs/beevo/CONTENT_APPROVAL.md` — process for replacing preview testimonials with approved evidence
- `docs/beevo/LINT_BASELINE.md` — warning inventory and remediation scope
- `.env.example` — environment variable names only; never commit real secrets

## Fixed rules

- Plans: ₹299/1mo, ₹799/3mo, ₹2,499/12mo (integer paise: 29900/79900/249900). No free plan/trial; manual renewal.
- Exactly one default storefront theme.
- Razorpay is for BEEVO subscriptions only, never seller-order payments.
- WhatsApp order handoff is pre-filled; the customer presses send. Opening WhatsApp is never described as delivered/read.
- Public storefront data is readable only for an eligible published store and published, available products with a sellable variant. A store cannot publish through the lifecycle RPC without a verified active subscription.
- Product originals and digital assets remain private in V1. Sellers receive short-lived signed URLs; eligible public product images are streamed through a server-only eligibility-checked route without public Storage reads. Digital fulfilment remains manual through WhatsApp.
- Product/customer-input fields are separate from seller-defined purchase options; carts, page views and WhatsApp opens never decrement stock.
- No fabricated stats, customer counts, endorsements or verified reviews.

## Phase 4 storefront and orders

Phase 4 adds the shared public storefront at `/store/{slug}/`, product details, published collections, browser-local cart, guest checkout and token-protected order confirmation. The tenant-scoped seller order API remains available for a future management UI, while `/dashboard/orders/` now resolves to the protected maintenance boundary. Guest checkout creates a server-authoritative `NEW` order request and a truthful customer-controlled WhatsApp handoff; it does not collect seller-order payments or decrement stock. A seller confirmation is the only stock decrement boundary.

Phase 5 adds a separate verified subscription boundary for the BEEVO merchant account. The server reads one of the three fixed plan prices, verifies Razorpay order/payment/signature/provider state, settles through a protected database function, and supports webhook reconciliation, expiry, admin intervention, contact outbox and protected jobs. No seller-customer payment is introduced.

Apply migrations 001–016 in filename order in an isolated non-production Supabase project. Migration 013 refreshes the PostgREST schema cache and repairs the server-only admin registry contract for deployments that already applied migration 005. Migration 014 grants the server-only service role the explicit read privileges required by the protected admin overview without adding browser access. Migration 015 grants authenticated sellers the narrow RLS-protected reads required by onboarding and subscription recovery without granting payment writes. Migration 016 retains member-scoped seller reads for the server/API contracts; the former dashboard frontend no longer consumes those reads. Live Auth, RLS, Storage/image delivery, Product Studio media, entitlement enforcement, inventory concurrency, provider, email, cron, browser and deployment acceptance remain pending until those resources are enabled and the release matrix passes.
