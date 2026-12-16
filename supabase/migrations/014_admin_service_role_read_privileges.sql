-- BEEVO admin overview service-role read privileges
-- Apply after 013_admin_registry_operability.sql.
-- The service-role key is server-only. These grants do not add any browser
-- policy and do not weaken tenant-facing RLS.

grant usage on schema public to service_role;
grant select on table
  public.profiles,
  public.stores,
  public.products,
  public.store_subscriptions,
  public.subscription_payments,
  public.contact_submissions,
  public.analytics_events,
  public.email_outbox,
  public.payment_webhook_events,
  public.job_runs,
  public.admin_users,
  public.audit_logs
  to service_role;

-- The commerce ledger is intentionally optional for the overview. Grant access
-- when migration 010 created it, without making this repair migration fail on
-- deployments that have not applied that optional table yet.
do $$
begin
  if to_regclass('public.seller_payment_records') is not null then
    execute 'grant select on table public.seller_payment_records to service_role';
  end if;
end $$;

notify pgrst, 'reload schema';
