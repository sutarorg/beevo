# BEEVO — Deployment (Vercel)

## Phase 1 (marketing site)
1. Push to GitHub (`sutarorg/beevo`).
2. Import the repo in Vercel; framework preset: Next.js. No env vars required for Phase 1.
3. Set custom domain `beevo.in` in Vercel project settings; add DNS records Vercel provides.
4. Verify: `npm run build` passes locally; check `/sitemap.xml` and `/robots.txt`.

## Phase 2+ additions
- Add env vars from `.env.example` in Vercel (Supabase, Razorpay, Resend). Service-role/Razorpay/Resend keys are server-only.
- Apply `supabase/migrations/001_initial_schema.sql` in the Supabase SQL editor (after review), then enable Auth email provider.
- Configure Razorpay webhook URL: `https://beevo.in/api/webhooks/razorpay`.

## Notes
- Static marketing pages are prerendered; `next/image` serves AVIF/WebP automatically.
- Preview deployments: every PR gets a Vercel preview URL for visual QA.
