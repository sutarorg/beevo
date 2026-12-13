# BEEVO — Phase 4 order-system contract

Phase 4 is deliberately not implemented by Phase 3. Before writing order creation, implement and test this exact sequence:

1. Public catalogue queries must resolve an eligible published store and exclude unpublished, archived, unavailable or non-sellable products/variants.
2. The order endpoint must validate every product ID, variant ID, option-value selection and customer input field server-side against the same store and current active catalogue.
3. Re-read current authoritative integer-paise prices, compare-at values where relevant, availability and inventory state in Postgres immediately before creating an order. Never trust browser totals.
4. Create `orders` and `order_items` transactionally. Populate product name/slug/type, variant SKU and option-value JSON snapshots, quantity and authoritative unit price on every new item. Later catalogue edits/archive/delete must not rewrite those snapshots.
5. Define the confirmed-order inventory policy before enabling orders: row-lock variants, validate requested quantity, decrement only at the chosen confirmed state, write immutable inventory history, and make retries idempotent with a client/order idempotency key. Never decrement for a cart, page view or WhatsApp open.
6. Generate a truthful prefilled WhatsApp message from the persisted order snapshot and the seller number. The customer controls the final WhatsApp handoff and presses Send; BEEVO must not claim delivery/read status.
7. Seller order reads/updates must use `store_members`/RLS and never accept a browser store ID or owner ID. Customer/order/order-item/event tables remain private.
8. Keep seller-customer order payments separate from Razorpay BEEVO subscription payments. Razorpay is only for the fixed BEEVO plans ₹299/₹799/₹2,499; no seller checkout payment is introduced by this phase.
9. Test current-price re-read, invalid combinations, archived/unavailable products, snapshot preservation, concurrent confirmed-order stock, idempotent retries, cross-tenant order reads, truthful WhatsApp text and no-decrement cart/page/WhatsApp paths before enabling public ordering.
