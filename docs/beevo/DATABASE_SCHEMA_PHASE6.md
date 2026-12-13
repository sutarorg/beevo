# BEEVO — Phase 6 database hardening

Migration `006_phase6_final_hardening.sql` follows migrations 001–005. It is source-reviewed and SQL-parser-valid in this repository, but it has not been applied to a Supabase project in this sandbox.

## Guards

- `products_category_store_guard` rejects a non-null product category whose `store_id` differs from the product store.
- `product_input_fields_store_guard` rejects a customer-input field whose denormalized `store_id` differs from its product's store.
- `inventory_changes_store_guard` rejects history rows whose store differs from the product or whose variant belongs to another product.
- `subscription_plans_fixed_catalog_guard` prevents deleting a fixed plan and rejects any insert/update that is not the three paid BEEVO terms: monthly 1/₹299, quarterly 3/₹799 and annual 12/₹2,499.

These triggers are defense in depth. Existing foreign keys, RLS, RPCs and server validation remain separate controls. The migration does not make private product media public, add seller-order payments, or change the WhatsApp handoff.

## Required live checks

Apply 001–006 in an isolated database and test both allowed and rejected writes under service-role and authenticated roles. Specifically verify existing data has no inconsistent parent/store rows before enabling the triggers; run product/category moves, input-field writes, order confirmation/inventory history, plan reads and attempted plan edits; inspect `pg_trigger`, `pg_proc` execute grants and RLS policies. Record the migration output and rollback/restore evidence in the final QA report.
