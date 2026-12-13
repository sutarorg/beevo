# BEEVO — API Contracts (planned)

Phase 1 has no API routes. Contracts below are the target for Phases 2–5; implement exactly these shapes.

## Auth (Supabase Auth)
- `POST /auth/signup` { email, password, fullName, whatsappNumber, storeName } → creates auth user, profile, store (slug from storeName, unique), storefront_settings. 201 { storeId, slug }.
- `POST /auth/login` { email, password } → session cookies via @supabase/ssr.

## Storefront (public, published stores only)
- `GET /s/[slug]` → store, categories, active products with images/options/variants.
- `GET /s/[slug]/products/[id]` → product detail.
- `POST /s/[slug]/orders` { customer, items[], address } → creates order + items + event, returns { orderId, whatsappUrl } where whatsappUrl is `https://wa.me/<seller>?text=<encoded summary>`. The customer sends the message themselves.

## Dashboard (authenticated, RLS)
- CRUD `/api/products`, `/api/categories`, `/api/orders` — all scoped to caller's store via RLS; server validates store membership.

## Subscriptions (Razorpay, server-only secrets)
- `POST /api/subscriptions/checkout` { planId } → creates Razorpay order, returns { razorpayOrderId, amountPaise, keyId }.
- `POST /api/webhooks/razorpay` → verify signature, dedupe on event_id, activate/extend store_subscriptions, insert subscription_payments.

## Contact (Phase 5)
- `POST /api/contact` { name, email, subject, message } → inserts contact_submissions + email_outbox to tejassutar.business@gmail.com.

## Errors
- `{ error: { code, message } }` with 400 validation, 401 unauthenticated, 403 forbidden, 404 not found, 409 conflict (e.g. slug taken), 500 internal.
