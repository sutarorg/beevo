# BEEVO — Database Schema

Full DDL: `supabase/migrations/001_initial_schema.sql` (design in Phase 1; apply in Phase 2 after review).

| Table | Purpose | Key columns |
|---|---|---|
| profiles | Seller account profile | id→auth.users, email, whatsapp_number |
| stores | One store per seller (V1) | owner_id, slug unique, whatsapp_number, is_published |
| store_members | Store access | (store_id, user_id), role owner/member |
| storefront_settings | Storefront config | store_id PK, announcement, currency — **no theme column** |
| categories | Product categories | store_id, name, sort_order |
| products | Catalogue items | store_id, category_id, name, is_digital, is_active |
| product_images | Product photos | product_id, storage_path, sort_order |
| product_options / product_option_values | e.g. Size → M/L | product_id / option_id |
| product_variants | Sellable combinations | product_id, sku, price_paise, stock |
| variant_option_values | Variant ↔ option values | (variant_id, option_value_id) |
| product_attributes | Free-form attributes | product_id, key, value |
| digital_assets | Files for digital products | product_id, storage_path |
| customers | Store customers | store_id, name, phone, address |
| orders / order_items / order_events | Orders | store_id, status, total_paise, whatsapp_message |
| subscription_plans | Fixed plans | monthly 29900, quarterly 79900, annual 249900 |
| store_subscriptions / subscription_payments | Subscription state | plan_id, status, razorpay ids, amount_paise |
| payment_webhook_events | Webhook idempotency | provider, event_id unique, payload |
| analytics_events | Store analytics | store_id, event_type, payload |
| email_outbox | Queued email | to_email, subject, body, status |
| contact_submissions | Contact form | name, email, subject, message |
| audit_logs | Audit trail | actor_id, action, entity, entity_id, payload |

Rules: uuid PKs; `store_id` on all merchant tables; integer paise; RLS enabled on every table; public reads only for published stores; payment/webhook/outbox tables have no public policy (server-only).
