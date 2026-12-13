# BEEVO — API Contracts

All paths below are shown without a trailing slash; Next accepts the configured trailing-slash form. JSON mutations require a same-origin `Origin` header and use the Supabase SSR cookie session. The server derives the caller from `auth.getUser()`/`auth.uid()`; clients never send a user ID or role.

## Stable error envelope

```json
{ "error": { "code": "validation_error", "message": "...", "field": "email" } }
```

`field` is optional. Statuses: `400` validation, `401` unauthenticated, `403` CSRF/permission, `404` missing, `409` ownership/slug conflict, `503` missing backend configuration, `500` unexpected server error.

## Auth

### `POST /api/auth/signup`

Request:

```json
{ "fullName": "Asha Rao", "email": "asha@example.com", "whatsappNumber": "9876543210", "password": "...", "passwordConfirmation": "..." }
```

Server validates the fields, normalizes the Indian number to `+91…`, calls Supabase Auth `signUp`, and sends the verification redirect to `/auth/callback/?next=/onboarding/`. The database `auth.users` trigger creates/upserts the profile. It does not create a store before onboarding.

Success `201`:

```json
{ "ok": true, "verificationRequired": true, "redirect": "/verify-email/" }
```

If email confirmation is disabled in a test project, `verificationRequired` is false and the redirect is `/onboarding/`. Existing-email responses are `409 email_exists` when Supabase exposes the duplicate signal; reset/login remain the non-enumerating recovery paths.

### `POST /api/auth/login`

Request `{ "email": "…", "password": "…", "next": "/onboarding/" }`. The server calls `signInWithPassword`, writes SSR session cookies, rejects unverified email, and accepts only a safe internal `next` path. Success `{ "ok": true, "redirect": "/onboarding/" }`. The protected page/API then decides whether the account has a store.

### `POST /api/auth/logout`

No body. Calls `signOut()` on the cookie client and clears the local session. Success `{ "ok": true, "redirect": "/login/" }`.

### `POST /api/auth/resend-verification`

Request `{ "email": "…" }`. Calls Supabase `auth.resend({ type: "signup" })`. Success is intentionally generic to avoid email enumeration.

### `POST /api/auth/forgot-password`

Request `{ "email": "…" }`. Calls `resetPasswordForEmail` with `/auth/callback/?next=/reset-password/`. Success is the same generic shape whether or not the address exists.

### `POST /api/auth/reset-password`

Request `{ "password": "…", "passwordConfirmation": "…" }`. Requires a valid callback-created recovery session, calls `auth.updateUser`, signs out the recovery session, and returns `{ "ok": true, "redirect": "/login/?reset=success" }`. Missing/expired token is `401 invalid_reset_token`.

### `GET /auth/callback`

Exchanges the Supabase PKCE `code` for a cookie session. `next` is allow-listed to internal paths; external/open redirects are rejected. Errors return to `/verify-email/` with a generic state.

### `GET /api/me`

Requires the current Auth user. Returns a minimal current-user/profile shape:

```json
{
  "user": { "id": "…", "email": "…", "emailConfirmedAt": "…" },
  "profile": { "id": "…", "email": "…", "full_name": "…", "whatsapp_number": "…" }
}
```

Raw Auth metadata, tokens and roles are not returned.

### `PATCH /api/profile`

Request may contain `{ "fullName": "…", "whatsappNumber": "…" }`. Updates only the row whose ID is the validated current user. No arbitrary profile ID is accepted.

## Onboarding

### `GET /api/onboarding`

Requires Auth. Returns the current user email/verification state, the caller's private draft, and at most the caller's own store. It never accepts an owner ID.

### `POST /api/onboarding` — save a step

Request fields are the camel-case form fields: `businessName`, `businessCategory`, `contactPerson`, `storeName`, `slug`, `storeDescription`, `whatsappNumber`, `contactEmail`, `contactPhone`, `firstProduct`, `selectedPlanId`, `currentStep`. Use `action: "draft"` (default). The row is upserted under the server-derived `auth.uid()`.

`firstProduct` is either `null` or `{ "product_type": "physical"|"digital", "name": "…", "description": "…", "price": "799" }`. Prices are converted to integer paise server-side.

Success: `{ "ok": true, "saved": true, "currentStep": 2 }`.

### `POST /api/onboarding` — complete

Send the same fields with `action: "complete"`. The route merges the saved draft and validates all required fields, then calls the atomic `create_store_for_current_user` RPC. The selected plan is validated against `subscription_plans` but does not activate payment/subscription.

Success `201`:

```json
{ "ok": true, "store": { "store_id": "…", "store_slug": "asha-rao", "lifecycle_status": "unpublished" }, "redirect": "/dashboard/" }
```

Repeated completion after a successful first request returns the existing caller-owned store rather than creating a second one. Slug/owner races return `409 store_conflict`.

### `GET /api/onboarding/slug?slug=asha-rao`

Requires Auth, validates format/reserved routes, checks the database for availability, and returns `{ "slug": "asha-rao", "available": true }`. The RPC/database unique index is authoritative for concurrent requests.

### `POST /api/onboarding/logo`

Requires Auth and a caller-owned store. Multipart field `file`, limited to JPG/PNG/WebP and 2 MB. Uploads to private `store-assets/{store_id}/…` and updates only that store's `logo_path`. The Storage RLS policy independently checks membership.

### `PATCH /api/store/lifecycle`

Request `{ "status": "paused" }` (or another allowed lifecycle state). The server resolves the caller's only store and calls the owner-only `transition_store_lifecycle` RPC. It never accepts a store ID. Publishing is rejected unless a verified active subscription exists; suspended stores require support review.

## Protected page routes

- `/onboarding/` calls `getUser()` and redirects anonymous visitors to `/login/`.
- `/dashboard/` and `/dashboard/account/` do the same and query only caller-owned rows through RLS.
- `/store/{slug}/` uses public RLS and returns only published stores. Unpublished/expired/suspended stores are not public.

## Later phase contracts

- `POST /api/subscriptions/checkout` (Phase 3): accepts only a plan ID, reads amount from `subscription_plans`, creates Razorpay order server-side.
- `POST /api/webhooks/razorpay` (Phase 3): verifies signature, deduplicates event ID and activates/extends `store_subscriptions`.
- `POST /s/[slug]/orders` (Phase 4): validates current active product/variant/price and creates order + pre-filled WhatsApp URL; customer presses send.
- Catalogue CRUD (Phase 4): authenticated member-only `/api/products`, `/api/categories`, options/variants, all RLS-scoped.
