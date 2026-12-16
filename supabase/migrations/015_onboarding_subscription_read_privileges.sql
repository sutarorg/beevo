-- BEEVO authenticated onboarding/subscription read privileges
-- Apply after 014_admin_service_role_read_privileges.sql.
-- These grants only make the caller's existing RLS policies evaluable. They do
-- not grant cross-store access and do not expose provider secrets or payment
-- write operations to the browser.

grant usage on schema public to authenticated;

grant select on table
  public.store_members,
  public.subscription_plans,
  public.store_subscriptions,
  public.subscription_payments
  to authenticated;

-- Keep PostgREST aware of the repaired privilege contract immediately.
notify pgrst, 'reload schema';
