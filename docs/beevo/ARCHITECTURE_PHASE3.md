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

Migration 004 and the public/seller routes implement the boundary without turning a cart, page view or WhatsApp open into stock mutation. `create_guest_order()` reads only an eligible public store catalogue, validates product/variant/options/customer-input selections, re-reads current integer-paise prices/availability/inventory under deterministic locks and creates immutable snapshots/idempotent orders. `confirm_order()` is the only initial tracked-stock decrement path; it writes immutable inventory history and events. A token-protected confirmation creates a truthful prefilled WhatsApp handoff where the customer presses Send. Seller reads/transitions remain `store_members`/RLS scoped, immutable snapshots survive catalogue edits and the exposed archive paths (hard product deletion is not exposed), and seller-customer order flows remain separate from Razorpay BEEVO subscription payments. Live Supabase/concurrency verification is still pending.
