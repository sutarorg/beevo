-- BEEVO seller dashboard read privileges
-- Apply after 015_onboarding_subscription_read_privileges.sql.
-- These grants only make the existing owner/member RLS policies usable by the
-- authenticated seller dashboard. They do not grant cross-store access or any
-- seller write capability.

grant usage on schema public to authenticated;

grant select on table
  public.orders,
  public.order_items,
  public.products,
  public.analytics_events
  to authenticated;

notify pgrst, 'reload schema';
