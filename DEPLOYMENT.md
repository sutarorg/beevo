# BEEVO — Deployment (Vercel)

## Phase 1 (marketing site)

1. Push to GitHub (`sutarorg/beevo`).
2. Import the repo in Vercel; framework preset: Next.js.
3. Set custom domain `beevo.in` in Vercel project settings; add DNS records Vercel provides.
4. Verify: `npm run build` passes; check `/sitemap.xml` and `/robots.txt`.

## Phase 2 — Supabase Auth and onboarding

The Supabase project must be a non-production project first. The Supabase/Vercel connected apps are not used by this branch until explicitly enabled.

1. Create/configure a Supabase project and apply, in order:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_phase2_auth_onboarding_rls.sql`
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
5. Confirm the `store-assets` private bucket and its Storage RLS policies exist after migration.
6. Run the isolated checks with two non-production accounts before production: `npm run test:e2e` and `npm run test:integration`. Do not paste test credentials into the repository.
7. Inspect the Auth trigger, RPC grants, RLS policies and one-store/slug constraints in the SQL editor before enabling seller traffic.

## Phase 3+ additions

- Add Razorpay test/live variables from `.env.example`; Razorpay is for BEEVO subscriptions only.
- Configure Razorpay webhook URL: `https://beevo.in/api/webhooks/razorpay` and verify its signature server-side.
- Add Resend variables only when the Phase 5 outbox integration is implemented.

## Notes

- `proxy.ts` is the Next 16 session-refresh convention; do not replace it with a client-only auth check.
- Static marketing pages are prerendered; auth/dashboard/store pages are dynamic and require Supabase environment variables.
- Preview deployments: every PR gets a Vercel preview URL for visual QA. Add each preview callback URL in Supabase Auth before testing email links.
