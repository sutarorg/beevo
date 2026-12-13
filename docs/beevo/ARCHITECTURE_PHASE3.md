# BEEVO — Phase 3 architecture supplement

This supplement records the implemented product-management boundary without replacing the Phase 1/2 architecture in `ARCHITECTURE.md`.

## Product request flow

1. A protected seller page calls a same-origin Next route with the SSR cookie session.
2. The route calls `auth.getUser()` through `getStoreContext()`, resolves the caller's store from `store_members`, and never accepts a browser user/store ID.
3. Input validation rejects unsupported product types, malformed store-scoped slugs, unsafe integer prices, duplicate seller-defined option values, invalid attributes and overlarge Cartesian products.
4. Supabase Postgres constraints/RLS/RPCs remain authoritative. Product creation uses `create_product_graph()` as one transaction; variant generation, publication, image primary selection/reorder, attributes and inventory use authenticated RPCs where a multi-row invariant matters.
5. Seller media is uploaded through the server after byte-signature and dimension/size checks. Storage paths are random and server-controlled; metadata keeps only a sanitized original filename. Private images/digital assets are returned to the seller through one-hour signed URLs.
6. Public `/store/{slug}/` reads only products passing `is_public_product()`: published, active, available, eligible store, and at least one active/available sellable variant. Digital assets never enter the public query and V1 fulfilment is manual through WhatsApp.

## Phase 4 order boundary

Phase 4 must not turn a cart, page view or WhatsApp open into stock mutation. Order creation must:

- read only an eligible public store catalogue;
- validate product, variant and customer-input selections on the server;
- re-read current integer-paise variant prices/availability in Postgres;
- create immutable product/variant/SKU/option snapshots in `order_items`;
- define confirmed-order stock decrement with row locks, an idempotency key and immutable inventory history;
- generate a truthful prefilled WhatsApp handoff where the customer presses Send;
- authorize seller order reads through `store_members` and preserve history after catalogue edits/archive/delete;
- keep seller-customer order flows separate from Razorpay BEEVO subscription payments.
