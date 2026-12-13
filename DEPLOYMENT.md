# BEEVO — Deployment (Vercel)

## Phase 1 (marketing site)

1. Push to GitHub (`sutarorg/beevo`).
2. Import the repo in Vercel; framework preset: Next.js.
3. Set custom domain `beevo.in` in Vercel project settings; add DNS records Vercel provides.
4. Verify: `npm run build` passes; check `/sitemap.xml` and `/robots.txt`.

## Phase 2/3 — Supabase Auth, onboarding and product management

The Supabase project must be a non-production project first. The Supabase/Vercel connected apps are not used by this branch until explicitly enabled.

1. Create/configure a Supabase project and apply, in order:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_phase2_auth_onboarding_rls.sql`
   - `supabase/migrations/003_phase3_product_management.sql`

   Migration 003 creates private `product-media` and `digital-assets` buckets and replaces the Phase 2 catalogue policies. Parse/apply it only after 001 and 002; live application has not been run in this sandbox.
2. In Vercel, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`)
   - `SUPABASE_SERVICE_ROLE_KEY` only if a future server job needs it; never expose it to the browser.
   - `NEXT_PUBLIC_SITE_URL=https://beevo.in`
3. In Supabase Auth URL Configuration, set the production Site URL and allow the exact callback origin/path:
   - `https://beevo.in/auth/callback/`
   - `https://beevo.in/auth/callback/?next=/onboarding/`
   - `https://beevo.in/auth/callback/?next=/reset-password/`
   Add the Vercel preview callback URLs separately for preview testing.
4. Enable the email provider and configure its sender/SMTP settings. Supabase sends verification/recovery email in this phase; Resend is a later BEEVO transactional-email integration.
5. Confirm the `store-assets`, `product-media` and `digital-assets` private buckets and their Storage RLS policies exist after migration. Verify signed URL expiry and that anonymous access is denied.
6. Run the isolated checks with two non-production accounts before production: `npm run test:e2e` and `npm run test:integration`. Add the Phase 3 fixtures required by `tests/integration/phase3-product-management.test.ts`; do not paste test credentials into the repository.
7. Inspect the Auth trigger, RPC grants, RLS policies, private bucket policies, one-store/slug constraints, product graph constraints, variant generation and inventory history in the SQL editor before enabling seller traffic.
8. Verify product media with actual byte signatures, not browser MIME declarations, and retain the Phase 3 policy that digital assets are never public.

## Later additions

- Add Razorpay test/live variables from `.env.example` only in the separate BEEVO subscription phase; Razorpay is never seller-order payment.
- Configure the Razorpay webhook URL and verify its signature server-side when that phase is implemented.
- Add Resend variables only when the later outbox integration is implemented.

## Notes

- `proxy.ts` is the Next 16 session-refresh convention; do not replace it with a client-only auth check.
- Static marketing pages are prerendered; auth/dashboard/store pages are dynamic and require Supabase environment variables.
- Preview deployments: every PR gets a Vercel preview URL for visual QA. Add each preview callback URL in Supabase Auth before testing email links.
