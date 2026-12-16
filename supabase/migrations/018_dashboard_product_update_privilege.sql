-- BEEVO seller product editor privilege repair
-- Apply after 017_dashboard_seller_workspace_repair.sql. The existing
-- products_member_update RLS policy remains the tenant boundary.

grant usage on schema public to authenticated;
grant update on table public.products to authenticated;

notify pgrst, 'reload schema';
