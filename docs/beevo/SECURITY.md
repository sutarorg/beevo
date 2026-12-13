# BEEVO — Security

- **Keys**: anon key is public; `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RESEND_API_KEY` are server-only env vars, never `NEXT_PUBLIC_`. `lib/supabase/server.ts` throws if the admin client is used in the browser.
- **RLS**: enabled on all tables; merchant data isolated by `store_id` + `store_members`. Public storefront reads limited to published stores. Payment/webhook/outbox tables have no public policy.
- **Payments**: Razorpay signature verification on checkout callback and webhooks; webhook idempotency via unique `event_id`; amounts in integer paise, always re-checked server-side against `subscription_plans`.
- **WhatsApp handoff**: no claim of delivery/read; no automated sending in V1.
- **Forms**: browser validation in Phase 1; Phase 2+ adds server validation, rate limiting, and CSRF-safe cookie handling via @supabase/ssr.
- **Content honesty**: testimonials/blog are `previewOnly` and excluded from production publication and structured data until replaced and approved. No fake stats, counts, or review schema.
- **Secrets hygiene**: `.env.example` lists names only; `.env*` is gitignored. Rotate any key that ever reaches a client bundle.
