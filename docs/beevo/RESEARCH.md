# BEEVO — Research

## Stack decisions (researched against official docs, Dec 2025)
- **Next.js 16.5 + React 19 + TypeScript** (App Router). Latest stable on npm at research time (`next@16.5.1`, `react@19.3.1`). App Router for static marketing pages + future server components; `metadata` API for SEO; `sitemap.ts`/`robots.ts` conventions.
- **Supabase** (`@supabase/ssr` + `@supabase/supabase-js@2.120`): Postgres, Auth, Storage, RLS. Browser client uses anon key only; service-role key is server-only (`lib/supabase/server.ts` guards against browser use). RLS is the primary tenant-isolation mechanism — every merchant table carries `store_id` and policies check `store_members`.
- **Razorpay**: subscriptions only. Orders are created server-side, payment signature verified server-side, webhooks verified with `RAZORPAY_WEBHOOK_SECRET` and deduplicated via `payment_webhook_events.event_id`. Amounts in integer paise.
- **Resend**: transactional email via `email_outbox` (Phase 5). Contact recipient: `tejassutar.business@gmail.com`.
- **Testing**: Vitest (unit, jsdom) + Playwright (e2e, chromium + Pixel 7). `npm test`, `npm run test:e2e`.
- **Hosting**: Vercel (see DEPLOYMENT.md).

## Product research
- Reference image reverse-engineered section-by-section in DESIGN_SPEC.md. The reference is a video-call SaaS; BEEVO reuses its visual system (deep green, lime, pill labels, rounded cards, alternating dark/light) with original content and imagery.
- WhatsApp handoff honesty rule: opening WhatsApp with a pre-filled message ≠ delivered/read. All copy, FAQ and checkout text follow this rule.
- No marketplace, no customer payments in V1, exactly one default storefront theme, no free plan/trial, manual renewal — all fixed business rules are encoded in `lib/site.ts` and tested in `tests/unit/format.test.ts`.

## What was NOT researched/verified
- Live reference website responsive behaviour could not be inspected from the sandbox (outbound hosts restricted). Responsive behaviour is instead specified from the mobile-width capture and verified with Playwright at desktop + Pixel 7 widths.
- Supabase project, Razorpay keys and Resend keys do not exist yet — Phase 2/3/5 must provision them.
