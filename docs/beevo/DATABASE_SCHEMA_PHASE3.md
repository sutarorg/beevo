# BEEVO — Phase 3 schema contract

## Product and category columns

`products` keeps the Phase 1 compatibility columns and adds:

- `slug`, unique per `store_id`;
- `product_type` constrained to `physical`, `digital` or `hybrid`;
- `publication_status` constrained to `draft`, `published` or `archived`;
- bounded integer `base_price_paise` and optional `compare_at_price_paise`;
- optional SKU, `inventory_tracking` (enabled by default for new products), `available` and `archived_at`.

`categories` adds a store-scoped slug, `publication_status`, `archived_at` and server-controlled `updated_at`. Category archive is soft and preserves product/history references.

## Relational catalogue

- `product_options` and `product_option_values` are seller-defined, case-insensitively unique while active, and limited by server/database validation.
- `product_variants` adds combination key, default flag, variant compare-at price, availability, image reference, timestamps and integer stock. A unique `(product_id, combination_key)` and one-default partial index prevent duplicates.
- `variant_option_values` is validated by trigger/RPC so every value belongs to the same product and a variant has at most one value per active option.
- `product_attributes` are informational and separate from variant options.
- `product_input_fields` collects customer-provided product information separately; it never participates in Cartesian variant generation.
- `inventory_changes` is append-only by policy/RPC and records delta, before/after stock, reason, actor and timestamp.

`order_items` receives product name/slug/type, variant SKU and option-value JSON snapshots now so Phase 4 can preserve historical meaning. Existing nullable rows are not rewritten; Phase 4 order creation must populate snapshots for every new order.

## RPCs

- `create_store_for_current_user` is replaced after the Phase 3 columns exist so onboarding hybrid products receive a slug and a default variant.
- `create_product_graph` atomically creates a product, options/values, attributes, generated variants and optional optionless opening stock.
- `generate_product_variants` produces a bounded Cartesian product or a `default` combination, archives stale combinations and never deletes history.
- `set_product_variant` validates prices, image/product scope, one value per option and duplicate combinations.
- `adjust_variant_inventory` locks the variant row, rejects negative stock and inserts immutable history. No cart/page-view/WhatsApp decrement path exists.
- `set_product_publication` and `set_category_publication` gate lifecycle changes; archive is soft.
- `replace_product_attributes`, `set_product_primary_image`, `reorder_product_images` and `reorder_categories` make multi-row updates atomic and tenant-scoped.

All security-definer functions use a fixed `search_path`, derive `auth.uid()` and are executable only by `authenticated` where applicable.

## Storage

`product-media` and `digital-assets` are private buckets created by migration 003. Storage object policies allow a caller only under a first path segment matching a store membership. The app creates random paths under `store_id/products/...`; the browser filename and declared MIME type are metadata only. Product images are byte-sniffed JPG/PNG/WebP and capped at 6 MB. Digital assets are byte-sniffed supported PDF/ZIP/image/text formats and capped at 50 MB. Private assets require authenticated access or short-lived signed URLs.

## Public visibility

The `is_public_product()` helper requires an eligible published store, product status `published`, an active, unarchived/available product and at least one active/available variant; tracked inventory also requires positive stock. Public RLS policies use that helper. Digital assets have no public policy. Live migration, RLS and Storage acceptance remains pending until Supabase is enabled and a non-production project is configured.

## Phase 4 boundary

Migration `004_phase4_orders_checkout.sql` consumes the product graph above. It does not change the one-theme storefront rule or add a seller-order payment model. Guest order creation re-reads current product/variant state and writes immutable snapshots into `order_items`; only authenticated seller confirmation can decrement tracked inventory. See `docs/beevo/API_CONTRACTS_PHASE4.md` and `docs/beevo/DATABASE_SCHEMA.md` for the full lifecycle/RLS contract.
