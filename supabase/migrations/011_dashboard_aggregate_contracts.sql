-- BEEVO additive dashboard contracts
-- Apply after 010_commerce_workspace_additions.sql. No deployed migration is
-- edited by this file. Money remains integer INR paise; seller order requests
-- and BEEVO subscription payments are intentionally separate.

-- Admin-granted access must not inflate paid MRR. Existing rows that have an
-- append-only manual-extension audit are marked without rewriting the ledger.
alter table public.store_subscriptions
  add column if not exists access_source text not null default 'provider';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'store_subscriptions_access_source_check'
      and conrelid = 'public.store_subscriptions'::regclass
  ) then
    alter table public.store_subscriptions add constraint store_subscriptions_access_source_check
      check (access_source in ('provider', 'manual', 'free'));
  end if;
end $$;

update public.store_subscriptions ss
set access_source = 'manual'
where exists (
  select 1 from public.audit_logs a
  where a.entity = 'store_subscriptions'
    and a.entity_id = ss.id
    and a.action = 'admin.subscription_extended'
    and coalesce(a.payload ->> 'manual', 'false') = 'true'
);

create index if not exists store_subscriptions_paid_active_idx
  on public.store_subscriptions(status, current_period_end, access_source);

-- Future admin extensions are marked after the existing privileged function
-- writes its audit row. This keeps the function signature backward compatible.
create or replace function public.mark_manual_subscription_access()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.entity = 'store_subscriptions'
     and new.action = 'admin.subscription_extended'
     and coalesce(new.payload ->> 'manual', 'false') = 'true'
     and new.entity_id is not null then
    update public.store_subscriptions
    set access_source = 'manual'
    where id = new.entity_id;
  end if;
  return new;
end;
$$;

revoke all on function public.mark_manual_subscription_access() from public;
drop trigger if exists audit_logs_mark_manual_subscription on public.audit_logs;
create trigger audit_logs_mark_manual_subscription
after insert on public.audit_logs
for each row execute function public.mark_manual_subscription_access();

-- A later provider-verified capture restores paid access semantics if the
-- same subscription row previously carried a manual extension.
create or replace function public.mark_provider_subscription_access()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'captured' and new.verified_at is not null then
    update public.store_subscriptions
    set access_source = 'provider'
    where id = new.subscription_id;
  end if;
  return new;
end;
$$;

revoke all on function public.mark_provider_subscription_access() from public;
drop trigger if exists subscription_payments_mark_provider_access on public.subscription_payments;
create trigger subscription_payments_mark_provider_access
after insert or update of status, verified_at on public.subscription_payments
for each row execute function public.mark_provider_subscription_access();

-- Daily seller reporting uses the business timezone. The period-wide visitor
-- count is provided by a separate secure aggregate and is never a sum of days.
create or replace function public.get_store_analytics(
  p_store_id uuid,
  p_since timestamptz default now() - interval '30 days'
)
returns table (event_date date, event_type text, event_count bigint, unique_visitors bigint)
language sql
security definer
set search_path = public
as $$
  select (e.created_at at time zone 'Asia/Kolkata')::date,
    e.event_type,
    count(*)::bigint,
    count(distinct e.visitor_key)::bigint
  from public.analytics_events e
  where e.store_id = p_store_id
    and public.is_store_member(p_store_id)
    and e.created_at >= coalesce(p_since, now() - interval '30 days')
  group by 1, 2
  order by 1 asc, 2;
$$;
revoke all on function public.get_store_analytics(uuid, timestamptz) from public;
grant execute on function public.get_store_analytics(uuid, timestamptz) to authenticated;

create or replace function public.get_store_analytics_period(
  p_store_id uuid,
  p_since timestamptz default now() - interval '30 days'
)
returns table (event_type text, event_count bigint, distinct_visitors bigint)
language sql
security definer
set search_path = public
as $$
  select e.event_type,
    count(*)::bigint,
    count(distinct e.visitor_key)::bigint
  from public.analytics_events e
  where e.store_id = p_store_id
    and public.is_store_member(p_store_id)
    and e.created_at >= coalesce(p_since, now() - interval '30 days')
  group by e.event_type
  order by e.event_type;
$$;
revoke all on function public.get_store_analytics_period(uuid, timestamptz) from public;
grant execute on function public.get_store_analytics_period(uuid, timestamptz) to authenticated;

-- Bounded comparison window: a previous period cannot bleed current-period
-- events into its counts.
create or replace function public.get_store_analytics_period_window(
  p_store_id uuid,
  p_since timestamptz,
  p_until timestamptz
)
returns table (event_type text, event_count bigint, distinct_visitors bigint)
language sql
security definer
set search_path = public
as $$
  select e.event_type,
    count(*)::bigint,
    count(distinct e.visitor_key)::bigint
  from public.analytics_events e
  where e.store_id = p_store_id
    and public.is_store_member(p_store_id)
    and e.created_at >= p_since
    and e.created_at < p_until
  group by e.event_type
  order by e.event_type;
$$;
revoke all on function public.get_store_analytics_period_window(uuid, timestamptz, timestamptz) from public;
grant execute on function public.get_store_analytics_period_window(uuid, timestamptz, timestamptz) to authenticated;

-- Keep the service-side persisted daily job aligned with seller reporting.
create or replace function public.aggregate_analytics_daily(p_since date default current_date - 30)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  rows_written int := 0;
begin
  insert into public.analytics_daily_aggregates(store_id, event_date, event_type, event_count, unique_visitors)
  select e.store_id, (e.created_at at time zone 'Asia/Kolkata')::date, e.event_type,
    count(*)::bigint, count(distinct e.visitor_key)::bigint
  from public.analytics_events e
  where e.store_id is not null
    and e.created_at >= (coalesce(p_since, current_date - 30)::timestamp at time zone 'Asia/Kolkata')
  group by e.store_id, (e.created_at at time zone 'Asia/Kolkata')::date, e.event_type
  on conflict (store_id, event_date, event_type) do update
    set event_count = excluded.event_count,
        unique_visitors = excluded.unique_visitors,
        updated_at = now();
  get diagnostics rows_written = row_count;
  return rows_written;
end;
$$;
revoke all on function public.aggregate_analytics_daily(date) from public;
grant execute on function public.aggregate_analytics_daily(date) to service_role;

-- Admin aggregates execute through the already protected service-role client.
-- The route still performs the verified admin_users registry check before it
-- calls this function. The function returns complete-period totals and a
-- month-by-month trend, not a browser-side sample of recent rows.
create or replace function public.get_admin_financial_overview(
  p_since timestamptz default now() - interval '12 months'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  paid_mrr bigint := 0;
  active_paid bigint := 0;
  verified_collections bigint := 0;
  seller_count bigint := 0;
  store_count bigint := 0;
  product_count bigint := 0;
  trend jsonb := '[]'::jsonb;
begin
  select count(*) into seller_count from public.profiles;
  select count(*) into store_count from public.stores;
  select count(*) into product_count from public.products;

  select count(*), coalesce(sum(round(sp.price_paise::numeric / greatest(sp.months, 1)))::bigint, 0)
  into active_paid, paid_mrr
  from public.store_subscriptions ss
  join public.subscription_plans sp on sp.id = ss.plan_id
  where ss.status = 'active'
    and ss.current_period_end > now()
    and ss.access_source = 'provider'
    and sp.price_paise > 0;

  select coalesce(sum(p.amount_paise), 0)::bigint into verified_collections
  from public.subscription_payments p
  join public.store_subscriptions ss on ss.id = p.subscription_id
  where p.status = 'captured'
    and p.currency = 'INR'
    and p.expected_amount_paise = p.amount_paise
    and p.verified_at is not null
    and ss.access_source = 'provider'
    and p.created_at >= coalesce(p_since, now() - interval '12 months');

  select coalesce(jsonb_agg(row_to_json(month_row) order by month_row.month_start), '[]'::jsonb)
  into trend
  from (
    select months.month_start::date as month_start,
      coalesce((select sum(p.amount_paise)::bigint
        from public.subscription_payments p
        join public.store_subscriptions ss on ss.id = p.subscription_id
        where p.status = 'captured' and p.currency = 'INR'
          and p.expected_amount_paise = p.amount_paise and p.verified_at is not null
          and ss.access_source = 'provider'
          and p.created_at >= months.month_start
          and p.created_at < months.month_start + interval '1 month'), 0)::bigint as collections_paise,
      (select count(*)::bigint
        from public.store_subscriptions ss
        where ss.status = 'active' and ss.current_period_end > months.month_start
          and ss.access_source = 'provider'
          and ss.current_period_start < months.month_start + interval '1 month') as active_paid_subscriptions,
      coalesce((select sum(round(sp.price_paise::numeric / greatest(sp.months, 1)))::bigint
        from public.store_subscriptions ss
        join public.subscription_plans sp on sp.id = ss.plan_id
        where ss.status = 'active' and ss.current_period_end > months.month_start
          and ss.access_source = 'provider' and sp.price_paise > 0
          and ss.current_period_start < months.month_start + interval '1 month'), 0)::bigint as mrr_paise
    from generate_series(
      date_trunc('month', coalesce(p_since, now() - interval '12 months')),
      date_trunc('month', now()),
      interval '1 month'
    ) as months(month_start)
  ) month_row;

  return jsonb_build_object(
    'activePaidSubscriptions', active_paid,
    'paidMrrPaise', paid_mrr,
    'verifiedCollectionsPaise', verified_collections,
    'sellerCount', seller_count,
    'storeCount', store_count,
    'productCount', product_count,
    'trend', trend,
    'source', 'server aggregate of verified subscription ledger'
  );
end;
$$;
revoke all on function public.get_admin_financial_overview(timestamptz) from public;
grant execute on function public.get_admin_financial_overview(timestamptz) to service_role;

comment on function public.get_admin_financial_overview(timestamptz) is
'Complete server-side BEEVO subscription financial aggregate. Excludes seller-customer order requests and manual/free access.';
