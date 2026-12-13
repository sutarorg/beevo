# BEEVO — Architecture

## System overview
```
Browser (Next.js App Router, React 19)
  ├─ Marketing site (Phase 1, static) ── / , /pricing/, /blog/ …
  ├─ Storefront (Phase 2+) ── /s/[slug] (one default theme)
  └─ Seller dashboard (Phase 2+) ── /dashboard/*
        │  Supabase Auth (anon key, RLS)
        ▼
Supabase Postgres + Storage ── RLS tenant isolation by store_id
        ▲
Server-only (service role): Razorpay webhooks, Resend outbox worker, admin jobs
Razorpay (subscriptions only) · Resend (email) · Vercel (hosting)
```

## Multi-tenancy
- One store per seller account in V1 (`stores.owner_id`, unique `slug`).
- Every merchant-owned row carries `store_id`; RLS policies allow access only to `store_members` of that store. Public storefront reads are limited to published stores.
- `storefront_settings` has **no theme column** — exactly one default theme by schema design.

## Money
- Integer paise everywhere (`price_paise`, `amount_paise`, `total_paise`). Formatting via `lib/format.ts` (`formatINR`). Plans seeded: 29900 / 79900 / 249900.

## Conventions for later phases
- Server Components by default; client components only for interactive islands (header menu, forms).
- All DB access through `lib/supabase/{client,server}.ts`. Service-role client must never be imported by client code.
- Webhooks: verify signature → insert `payment_webhook_events` (unique `event_id`) → process idempotently.
- Email: insert into `email_outbox`, worker sends via Resend, updates status.
- Content: blog posts in `lib/content.ts` with `previewOnly: true` until replaced/approved; no fake reviews/stats anywhere.

## Phase map
1. Foundation + marketing site (this phase) · 2. Auth + store + catalogue + storefront · 3. Razorpay subscriptions · 4. Orders + WhatsApp handoff + dashboard · 5. Email + contact + analytics · 6. Hardening + launch.
