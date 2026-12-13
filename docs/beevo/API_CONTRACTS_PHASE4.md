# BEEVO — Phase 4 order-system contract and implementation

Phase 4 is implemented additively after migrations 001–003. It keeps one shared default storefront, separates seller-customer orders from BEEVO subscription payments, and treats the browser as an untrusted display/client only.

## Public boundary

1. `is_public_store()` must pass: lifecycle `published`, `is_published = true`, and a future active verified subscription. Unpublished, paused, expired and suspended stores cannot create orders. `GET /api/store/:slug/availability` distinguishes the state labels, but returns no subscription detail or suspension reason; public catalogue/order data still requires `published`.
2. Public queries expose only the store's public name/description/contact details and published categories/products/attributes/options/input fields/sellable active variants. They never expose owner profiles, internal notes, subscription/payment rows, customer/order data, private media paths or digital assets.
3. `/store/[slug]/`, `/products/[productSlug]/`, `/collections/[categorySlug]/`, cart and checkout all use one default storefront implementation. Cart state is local browser convenience state; adding to cart, opening checkout, page views and opening WhatsApp never change inventory.

## Atomic guest order creation

`POST /api/store/[slug]/orders` validates same-origin JSON with:

```json
{
  "items": [{
    "productId": "uuid",
    "variantId": "uuid",
    "optionValueIds": ["uuid"],
    "quantity": 1,
    "customInputs": { "Personalisation note": "Blue" }
  }],
  "customer": {
    "name": "Asha Rao",
    "whatsappNumber": "98765 43210",
    "email": "optional@example.com",
    "notes": "Please call after 6",
    "deliveryAddress": {
      "line1": "12 Market Road",
      "city": "Pune",
      "state": "Maharashtra",
      "postalCode": "411001"
    }
  },
  "idempotencyKey": "checkout-opaque-key"
}
```

The route validates bounds and normalises the Indian WhatsApp number. `create_guest_order()` then:

1. resolves the store by slug, never by a browser-supplied store ID, and requires `is_public_store()`;
2. validates every product/variant belongs to that store and is published, active, available and sellable;
3. validates exact active option-value membership and one value per active option;
4. validates each active customer-input field, required value, select option and rejects unknown custom keys;
5. requires a complete physical delivery address for `physical` and `hybrid` products; digital-only orders require no physical address;
6. locks selected variants in deterministic UUID order, re-reads authoritative current integer-paise prices, availability and tracked stock, and rejects an insufficient quantity;
7. inserts/reuses a private customer row and creates `orders`, `order_items` and the initial `ORDER_CREATED` event in one transaction;
8. snapshots product name/slug/type, variant SKU, selected option values, custom inputs, quantity, authoritative unit price and line total in every new item;
9. computes subtotal/total in integer paise. Browser prices/totals are not accepted;
10. writes the persisted truthful WhatsApp message and returns a random confirmation token. It does **not** decrement inventory.

The `(store_id, idempotency_key)` unique index and request fingerprint make retries safe. The same key and same payload return the existing order result; the same key with different details is rejected. The exception retry path is store-scoped.

## Safe confirmation and WhatsApp handoff

The route returns a non-secret-looking `BV-...` reference plus a random token. `/store/[slug]/order-confirmation/[reference]?token=...` calls `get_public_order_confirmation()` and returns only the token-authorised store name, status, item snapshots, totals, fulfilment type and persisted WhatsApp message. Customer phone, email, notes and delivery address are not returned. This token-authorised historical snapshot remains usable if the seller later pauses the storefront; it does not make a paused catalogue public.

The API/page creates an encoded URL of the form:

```text
https://wa.me/<seller-digits>?text=<encodeURIComponent(persisted-order-message)>
```

The message says the customer would like to place an order and asks the seller to confirm availability/next steps. The customer manually presses Send. BEEVO never calls a WhatsApp send API and never claims sent, delivered, read or confirmed status. Digital fulfilment remains a manual seller/customer conversation.

## Seller lifecycle and inventory

`GET /api/orders` and `GET /api/orders/[id]` derive the seller store from the authenticated `store_members` relationship. They return only seller-visible customer/order fields, immutable items and append-only event history; RLS also blocks cross-tenant reads.

`PATCH /api/orders/[id]` calls `transition_order_status()` with only:

- `NEW -> CONFIRMED` or `CANCELLED`;
- `CONFIRMED -> PROCESSING` or `CANCELLED`;
- `PROCESSING -> COMPLETED` or `CANCELLED`.

`confirm_order()` locks each tracked variant, checks the current quantity, decrements only at `CONFIRMED`, writes an immutable `inventory_changes` row with `order_id`, before/after stock, delta and seller actor, updates the order and appends a `STATUS_CHANGED` event. A retry of an already confirmed order is idempotent and does not decrement again. Cancellation after confirmation atomically restores tracked stock and appends its own inventory/event records. Direct browser writes to customers, orders, items, events or inventory history are not granted.

## Safe analytics

`POST /api/store/[slug]/analytics` accepts only five client-allow-listed non-PII funnel events: `store_view`, `product_view`, `add_to_cart`, `checkout_started` and `whatsapp_opened`. `order_created` is written only inside the atomic order RPC, never asserted by a browser. The endpoint accepts a generated opaque hex visitor key and at most a validated product slug. The security-definer RPC strips arbitrary payload fields and caps each visitor/store/day at 100 events. `GET /api/analytics` returns seller aggregate counts only; it does not return raw payloads or customer/order PII.

## Required verification

Before production enablement, apply migration 004 to an isolated non-production Supabase project and verify:

- lifecycle gates for published, unpublished, paused, subscription-expired, suspended and not-found stores;
- public filtering of archived/unavailable products/categories and non-sellable variants;
- invalid product/variant/option/input references and cross-tenant IDs;
- current-price re-read, integer-paise totals, quantity limits and physical/digital address rules;
- guest customer creation, optional email/notes, normalized WhatsApp and immutable snapshots;
- same-key idempotent retry versus same-key/different-payload rejection;
- concurrent seller confirmations against one stock row, no negative stock and exactly one decrement;
- every allowed/denied lifecycle transition and event history;
- safe confirmation token/reference access and truthful encoded WhatsApp text;
- no inventory changes on browse, cart, checkout start, analytics or WhatsApp open;
- analytics allow-list, PII stripping, daily cap and aggregate-only seller reads;
- Seller A/B cross-tenant order list/detail/transition isolation.

Supabase, Vercel and live production resources are intentionally off in this branch; local tests and migration parsing do not claim those live results.
