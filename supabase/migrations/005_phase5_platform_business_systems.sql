-- BEEVO Phase 5 — verified subscriptions, platform operations, email outbox,
-- tenant analytics and protected jobs.
--
-- Razorpay is used only for BEEVO merchant subscriptions. Seller-customer
-- orders remain the separate Phase 4 WhatsApp request flow. All money is an
-- integer number of INR paise and all provider state transitions happen in
-- server-only functions after provider/signature/order/amount verification.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Fixed subscription catalogue and payment state
-- ---------------------------------------------------------------------------

-- Fail closed if a previous environment contains an unsupported plan rather
-- than silently charging an amount that the application did not review.
update public.subscription_plans set name = '1 Month', months = 1, price_paise = 29900 where id = 'monthly';
update public.subscription_plans set name = '3 Months', months = 3, price_paise = 79900 where id = 'quarterly';
update public.subscription_plans set name = '12 Months', months = 12, price_paise = 249900 where id = 'annual';
insert into public.subscription_plans (id, name, months, price_paise)
values
  ('monthly', '1 Month', 1, 29900),
  ('quarterly', '3 Months', 3, 79900),
  ('annual', '12 Months', 12, 249900)
on conflict (id) do update set name = excluded.name, months = excluded.months, price_paise = excluded.price_paise;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'subscription_plans_phase5_fixed_check'
      and conrelid = 'public.subscription_plans'::regclass
  ) then
    alter table public.subscription_plans add constraint subscription_plans_phase5_fixed_check
      check (
        (id = 'monthly' and name = '1 Month' and months = 1 and price_paise = 29900)
        or (id = 'quarterly' and name = '3 Months' and months = 3 and price_paise = 79900)
        or (id = 'annual' and name = '12 Months' and months = 12 and price_paise = 249900)
      );
  end if;
end $$;

alter table public.stores
  add column if not exists subscription_expiry_restore_status text;

alter table public.store_subscriptions
  add column if not exists current_period_start timestamptz,
  add column if not exists expired_at timestamptz,
  add column if not exists last_payment_id uuid,
  add column if not exists updated_at timestamptz not null default now();

-- Keep the existing status names for compatibility with Phase 2/4 policies.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'store_subscriptions_phase5_status_check'
      and conrelid = 'public.store_subscriptions'::regclass
  ) then
    alter table public.store_subscriptions add constraint store_subscriptions_phase5_status_check
      check (status in ('active', 'expired', 'cancelled'));
  end if;
end $$;
create unique index if not exists store_subscriptions_one_active
  on public.store_subscriptions(store_id) where status = 'active';
create index if not exists store_subscriptions_expiry_idx
  on public.store_subscriptions(status, current_period_end);

alter table public.subscription_payments
  add column if not exists plan_id text references public.subscription_plans(id),
  add column if not exists expected_amount_paise int,
  add column if not exists currency text not null default 'INR',
  add column if not exists provider_status text,
  add column if not exists failure_code text,
  add column if not exists failure_reason text,
  add column if not exists verified_at timestamptz,
  add column if not exists captured_at timestamptz,
  add column if not exists activated_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

update public.subscription_payments p
set plan_id = ss.plan_id
from public.store_subscriptions ss
where p.subscription_id = ss.id and p.plan_id is null;
update public.subscription_payments set expected_amount_paise = amount_paise where expected_amount_paise is null;
update public.subscription_payments set currency = 'INR' where currency is null or currency = '';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'subscription_payments_phase5_status_check'
      and conrelid = 'public.subscription_payments'::regclass
  ) then
    alter table public.subscription_payments add constraint subscription_payments_phase5_status_check
      check (status in ('created', 'pending', 'authorized', 'captured', 'failed', 'verification_failed', 'refunded'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'subscription_payments_phase5_currency_check'
      and conrelid = 'public.subscription_payments'::regclass
  ) then
    alter table public.subscription_payments add constraint subscription_payments_phase5_currency_check
      check (currency = 'INR');
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'subscription_payments_phase5_amount_check'
      and conrelid = 'public.subscription_payments'::regclass
  ) then
    alter table public.subscription_payments add constraint subscription_payments_phase5_amount_check
      check (amount_paise > 0 and (expected_amount_paise is null or expected_amount_paise = amount_paise));
  end if;
end $$;
create unique index if not exists subscription_payments_razorpay_order_unique
  on public.subscription_payments(razorpay_order_id) where razorpay_order_id is not null;
create index if not exists subscription_payments_status_created
  on public.subscription_payments(status, created_at desc);
create index if not exists subscription_payments_subscription_created
  on public.subscription_payments(subscription_id, created_at desc);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'store_subscriptions_last_payment_fk'
      and conrelid = 'public.store_subscriptions'::regclass
  ) then
    alter table public.store_subscriptions
      add constraint store_subscriptions_last_payment_fk
      foreign key (last_payment_id) references public.subscription_payments(id) on delete set null;
  end if;
end $$;

-- Provider webhook deliveries are durable, replay-safe and contain only the
-- small sanitized payload needed for reconciliation; raw HTTP bodies stay out
-- of logs and audit records.
alter table public.payment_webhook_events
  add column if not exists event_name text,
  add column if not exists payload_hash text,
  add column if not exists status text not null default 'received',
  add column if not exists received_at timestamptz not null default now(),
  add column if not exists last_error text,
  add column if not exists attempt_count int not null default 0,
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'payment_webhook_events_phase5_status_check'
      and conrelid = 'public.payment_webhook_events'::regclass
  ) then
    alter table public.payment_webhook_events add constraint payment_webhook_events_phase5_status_check
      check (status in ('received', 'processed', 'duplicate', 'ignored', 'rejected', 'failed'));
  end if;
end $$;
update public.payment_webhook_events
set status = 'processed'
where processed_at is not null and status = 'received';
create unique index if not exists payment_webhook_events_payload_hash_unique
  on public.payment_webhook_events(payload_hash) where payload_hash is not null;
create index if not exists payment_webhook_events_status_received
  on public.payment_webhook_events(status, received_at);

-- ---------------------------------------------------------------------------
-- Contact submissions and transactional email outbox
-- ---------------------------------------------------------------------------

alter table public.contact_submissions
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists ip_hash text,
  add column if not exists status text not null default 'received',
  add column if not exists email_outbox_id uuid,
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'contact_submissions_phase5_status_check'
      and conrelid = 'public.contact_submissions'::regclass
  ) then
    alter table public.contact_submissions add constraint contact_submissions_phase5_status_check
      check (status in ('received', 'queued', 'responded', 'spam', 'closed'));
  end if;
end $$;
create index if not exists contact_submissions_created_idx on public.contact_submissions(created_at desc);
create index if not exists contact_submissions_email_idx on public.contact_submissions(lower(email), created_at desc);

alter table public.email_outbox
  add column if not exists message_type text not null default 'transactional',
  add column if not exists related_entity text,
  add column if not exists related_id uuid,
  add column if not exists attempts int not null default 0,
  add column if not exists max_attempts int not null default 8,
  add column if not exists next_attempt_at timestamptz not null default now(),
  add column if not exists locked_at timestamptz,
  add column if not exists provider_message_id text,
  add column if not exists last_error text,
  add column if not exists sent_at timestamptz,
  add column if not exists failed_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'email_outbox_phase5_status_check'
      and conrelid = 'public.email_outbox'::regclass
  ) then
    alter table public.email_outbox add constraint email_outbox_phase5_status_check
      check (status in ('queued', 'processing', 'sent', 'failed'));
  end if;
end $$;
create index if not exists email_outbox_retry_idx
  on public.email_outbox(status, next_attempt_at, created_at);
create unique index if not exists email_outbox_contact_unique
  on public.email_outbox(related_entity, related_id, message_type)
  where related_entity = 'contact_submission' and related_id is not null;

create table if not exists public.contact_rate_limits (
  subject_hash text primary key,
  window_started_at timestamptz not null default now(),
  submission_count int not null default 0 check (submission_count between 0 and 100),
  updated_at timestamptz not null default now()
);
alter table public.contact_rate_limits enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'contact_submissions_email_outbox_fk'
      and conrelid = 'public.contact_submissions'::regclass
  ) then
    alter table public.contact_submissions
      add constraint contact_submissions_email_outbox_fk
      foreign key (email_outbox_id) references public.email_outbox(id) on delete set null;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Super-admin registry, append-only audit and protected job records
-- ---------------------------------------------------------------------------

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'super_admin' check (role = 'super_admin'),
  enabled boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  disabled_at timestamptz
);
alter table public.admin_users enable row level security;
create index if not exists admin_users_enabled_idx on public.admin_users(enabled, created_at);

-- The Phase 1 table had no FK so system actors can be represented by NULL.
-- Its append-only trigger is the final guard even for service-role code.
create or replace function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception using errcode = '42501', message = 'Audit logs are append-only';
end;
$$;
drop trigger if exists audit_logs_append_only on public.audit_logs;
create trigger audit_logs_append_only
before update or delete on public.audit_logs
for each row execute function public.prevent_audit_log_mutation();

create table if not exists public.job_runs (
  id uuid primary key default gen_random_uuid(),
  job_name text not null,
  run_key text not null,
  status text not null default 'running' check (status in ('running', 'succeeded', 'failed', 'skipped')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  result jsonb not null default '{}'::jsonb,
  error_message text,
  unique (job_name, run_key)
);
alter table public.job_runs enable row level security;
create index if not exists job_runs_name_started_idx on public.job_runs(job_name, started_at desc);

create table if not exists public.storage_cleanup_queue (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null,
  storage_path text not null,
  reason text not null,
  status text not null default 'queued' check (status in ('queued', 'processing', 'deleted', 'failed')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket_id, storage_path)
);
alter table public.storage_cleanup_queue enable row level security;
create index if not exists storage_cleanup_retry_idx on public.storage_cleanup_queue(status, next_attempt_at);

-- ---------------------------------------------------------------------------
-- Immutable/payment state triggers
-- ---------------------------------------------------------------------------

create or replace function public.set_phase5_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists store_subscriptions_phase5_updated_at on public.store_subscriptions;
create trigger store_subscriptions_phase5_updated_at before update on public.store_subscriptions
for each row execute function public.set_phase5_updated_at();
drop trigger if exists subscription_payments_phase5_updated_at on public.subscription_payments;
create trigger subscription_payments_phase5_updated_at before update on public.subscription_payments
for each row execute function public.set_phase5_updated_at();
drop trigger if exists payment_webhook_events_phase5_updated_at on public.payment_webhook_events;
create trigger payment_webhook_events_phase5_updated_at before update on public.payment_webhook_events
for each row execute function public.set_phase5_updated_at();
drop trigger if exists contact_submissions_phase5_updated_at on public.contact_submissions;
create trigger contact_submissions_phase5_updated_at before update on public.contact_submissions
for each row execute function public.set_phase5_updated_at();
drop trigger if exists email_outbox_phase5_updated_at on public.email_outbox;
create trigger email_outbox_phase5_updated_at before update on public.email_outbox
for each row execute function public.set_phase5_updated_at();
drop trigger if exists storage_cleanup_phase5_updated_at on public.storage_cleanup_queue;
create trigger storage_cleanup_phase5_updated_at before update on public.storage_cleanup_queue
for each row execute function public.set_phase5_updated_at();

create or replace function public.protect_subscription_payment_state()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and (
    new.subscription_id is distinct from old.subscription_id
    or new.plan_id is distinct from old.plan_id
    or new.razorpay_order_id is distinct from old.razorpay_order_id
    or new.amount_paise is distinct from old.amount_paise
    or new.expected_amount_paise is distinct from old.expected_amount_paise
    or new.currency is distinct from old.currency
    or new.created_at is distinct from old.created_at
  ) and coalesce(current_setting('beevo.allow_payment_state', true), '') <> 'true' then
    raise exception using errcode = '42501', message = 'Subscription payment identity is immutable';
  end if;
  if coalesce(current_setting('beevo.allow_payment_state', true), '') <> 'true'
     and ((tg_op = 'INSERT' and new.status not in ('created', 'pending'))
       or (tg_op = 'UPDATE' and new.status <> old.status)) then
    raise exception using errcode = '42501', message = 'Use the verified subscription payment transition';
  end if;
  return new;
end;
$$;
drop trigger if exists subscription_payments_protect_state on public.subscription_payments;
create trigger subscription_payments_protect_state
before insert or update on public.subscription_payments
for each row execute function public.protect_subscription_payment_state();

-- ---------------------------------------------------------------------------
-- Admin and subscription helpers
-- ---------------------------------------------------------------------------

create or replace function public.is_super_admin(target_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select enabled from public.admin_users
    where user_id = target_user_id and role = 'super_admin'
  ), false);
$$;
revoke all on function public.is_super_admin(uuid) from public;
-- This helper accepts an explicit actor UUID for the service-role-only admin
-- intervention RPCs. Do not expose it to browser sessions as an admin oracle.
grant execute on function public.is_super_admin(uuid) to service_role;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stores_subscription_restore_status_check'
      and conrelid = 'public.stores'::regclass
  ) then
    alter table public.stores add constraint stores_subscription_restore_status_check
      check (subscription_expiry_restore_status is null or subscription_expiry_restore_status in ('unpublished', 'published', 'paused'));
  end if;
end $$;

create or replace function public.add_calendar_months(base_time timestamptz, month_count int)
returns timestamptz
language sql
immutable
as $$
  select base_time + make_interval(months => month_count);
$$;

revoke all on function public.add_calendar_months(timestamptz, int) from public;

-- A browser may request an order only for a server-read plan and its own store.
-- It never supplies an amount that can become authoritative.
create or replace function public.create_pending_subscription_payment(
  p_store_id uuid,
  p_plan_id text,
  p_razorpay_order_id text,
  p_amount_paise int,
  p_currency text default 'INR'
)
returns table (payment_id uuid, subscription_id uuid, plan_id text, amount_paise int, currency text)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_id uuid := (select auth.uid());
  plan_row public.subscription_plans;
  subscription_row public.store_subscriptions;
  payment_row public.subscription_payments;
begin
  if caller_id is null or not public.is_store_member(p_store_id) then
    raise exception using errcode = '42501', message = 'Subscription access denied';
  end if;
  if p_currency <> 'INR' then
    raise exception using errcode = '22023', message = 'Only INR subscriptions are supported';
  end if;
  if p_razorpay_order_id is null or p_razorpay_order_id !~ '^order_[A-Za-z0-9]+$' then
    raise exception using errcode = '22023', message = 'Invalid Razorpay order ID';
  end if;
  select * into plan_row from public.subscription_plans where id = p_plan_id;
  if plan_row.id is null then
    raise exception using errcode = '22023', message = 'Invalid subscription plan';
  end if;
  if p_amount_paise <> plan_row.price_paise then
    raise exception using errcode = '22023', message = 'Subscription amount does not match the selected plan';
  end if;

  select * into subscription_row
  from public.store_subscriptions
  where store_id = p_store_id
  order by current_period_end desc nulls last, created_at desc
  limit 1
  for update;

  if subscription_row.id is null then
    insert into public.store_subscriptions(store_id, plan_id, status)
    values (p_store_id, plan_row.id, 'expired')
    returning * into subscription_row;
  end if;

  perform set_config('beevo.allow_payment_state', 'true', true);
  insert into public.subscription_payments(
    subscription_id, plan_id, razorpay_order_id, amount_paise,
    expected_amount_paise, currency, status
  ) values (
    subscription_row.id, plan_row.id, p_razorpay_order_id, plan_row.price_paise,
    plan_row.price_paise, 'INR', 'pending'
  ) returning * into payment_row;

  return query select payment_row.id, subscription_row.id, plan_row.id,
    plan_row.price_paise, 'INR'::text;
exception
  when unique_violation then
    select p.* into payment_row
    from public.subscription_payments p
    join public.store_subscriptions ss on ss.id = p.subscription_id
    where p.razorpay_order_id = p_razorpay_order_id
      and ss.store_id = p_store_id;
    if payment_row.id is not null
       and payment_row.plan_id = p_plan_id
       and payment_row.amount_paise = p_amount_paise
       and payment_row.currency = p_currency then
      return query select payment_row.id, payment_row.subscription_id,
        payment_row.plan_id, payment_row.amount_paise, payment_row.currency;
      return;
    end if;
    raise;
end;
$$;
revoke all on function public.create_pending_subscription_payment(uuid, text, text, int, text) from public;
grant execute on function public.create_pending_subscription_payment(uuid, text, text, int, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Verified settlement: service-role only, used by checkout verification,
-- webhook delivery and reconciliation. It is deliberately not callable by a
-- browser session even if that session knows a payment/order identifier.
-- ---------------------------------------------------------------------------

create or replace function public.settle_subscription_payment(
  p_razorpay_order_id text,
  p_razorpay_payment_id text,
  p_amount_paise int,
  p_currency text,
  p_provider_status text,
  p_source text,
  p_actor_id uuid default null
)
returns table (
  payment_id uuid,
  payment_status text,
  subscription_id uuid,
  subscription_status text,
  current_period_end timestamptz,
  activated boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  payment_row public.subscription_payments;
  subscription_row public.store_subscriptions;
  plan_row public.subscription_plans;
  store_row public.stores;
  next_start timestamptz;
  next_end timestamptz;
  new_payment_status text;
  did_activate boolean := false;
  restore_status text;
begin
  if p_source not in ('checkout_verification', 'webhook', 'reconciliation', 'admin_review') then
    raise exception using errcode = '22023', message = 'Invalid payment settlement source';
  end if;
  if p_currency <> 'INR' or p_amount_paise is null or p_amount_paise <= 0 then
    raise exception using errcode = '22023', message = 'Payment currency or amount is invalid';
  end if;
  if p_provider_status not in ('created', 'authorized', 'captured', 'failed', 'refunded') then
    raise exception using errcode = '22023', message = 'Invalid provider payment status';
  end if;
  if p_razorpay_payment_id is null or p_razorpay_payment_id !~ '^pay_[A-Za-z0-9]+$' then
    raise exception using errcode = '22023', message = 'Invalid Razorpay payment ID';
  end if;

  select p.* into payment_row
  from public.subscription_payments p
  where p.razorpay_order_id = p_razorpay_order_id
  for update;
  if payment_row.id is null then
    raise exception using errcode = 'P0002', message = 'Subscription payment order was not found';
  end if;
  if payment_row.amount_paise <> p_amount_paise
     or payment_row.expected_amount_paise <> p_amount_paise
     or payment_row.currency <> p_currency then
    raise exception using errcode = '22023', message = 'Payment amount or currency does not match the stored plan order';
  end if;

  if payment_row.razorpay_payment_id is not null
     and payment_row.razorpay_payment_id <> p_razorpay_payment_id
     and payment_row.status in ('authorized', 'captured', 'refunded') then
    raise exception using errcode = '23505', message = 'A different payment already settled this order';
  end if;

  select * into subscription_row from public.store_subscriptions
  where id = payment_row.subscription_id for update;
  select * into plan_row from public.subscription_plans where id = payment_row.plan_id;
  select * into store_row from public.stores where id = subscription_row.store_id for update;

  -- A captured/refunded state is never overwritten by an older failure or
  -- authorization. This is the out-of-order/replay protection boundary.
  if payment_row.status = 'refunded' and p_provider_status <> 'refunded' then
    return query select payment_row.id, payment_row.status, subscription_row.id,
      subscription_row.status, subscription_row.current_period_end, false;
    return;
  end if;
  if p_provider_status = 'failed' and payment_row.status in ('authorized', 'captured', 'refunded') then
    return query select payment_row.id, payment_row.status, subscription_row.id,
      subscription_row.status, subscription_row.current_period_end, false;
    return;
  end if;
  if payment_row.status = 'authorized' and p_provider_status = 'created' then
    return query select payment_row.id, payment_row.status, subscription_row.id,
      subscription_row.status, subscription_row.current_period_end, false;
    return;
  end if;
  if payment_row.status = 'captured' and p_provider_status in ('created', 'authorized', 'failed') then
    return query select payment_row.id, payment_row.status, subscription_row.id,
      subscription_row.status, subscription_row.current_period_end, false;
    return;
  end if;

  new_payment_status := case p_provider_status
    when 'captured' then 'captured'
    when 'authorized' then 'authorized'
    when 'failed' then 'failed'
    when 'refunded' then 'refunded'
    else 'pending'
  end;

  perform set_config('beevo.allow_payment_state', 'true', true);
  update public.subscription_payments
  set razorpay_payment_id = coalesce(razorpay_payment_id, p_razorpay_payment_id),
      provider_status = p_provider_status,
      status = new_payment_status,
      verified_at = case when p_provider_status in ('authorized', 'captured') then coalesce(verified_at, now()) else verified_at end,
      captured_at = case when p_provider_status = 'captured' then coalesce(captured_at, now()) else captured_at end,
      failure_code = case when p_provider_status = 'failed' then coalesce(failure_code, 'provider_payment_failed') else failure_code end
  where id = payment_row.id;

  if p_provider_status = 'captured' and payment_row.activated_at is null then
    next_start := case
      when subscription_row.status = 'active' and subscription_row.current_period_end is not null
        and subscription_row.current_period_end > now()
        then coalesce(subscription_row.current_period_start, now())
      else now()
    end;
    next_end := public.add_calendar_months(
      case
        when subscription_row.status = 'active' and subscription_row.current_period_end is not null
          and subscription_row.current_period_end > now()
          then subscription_row.current_period_end
        else now()
      end,
      plan_row.months
    );

    update public.store_subscriptions
    set plan_id = plan_row.id,
        status = 'active',
        current_period_start = next_start,
        current_period_end = next_end,
        expired_at = null,
        last_payment_id = payment_row.id
    where id = subscription_row.id;

    update public.subscription_payments
    set activated_at = now()
    where id = payment_row.id;

    -- A renewal restores a storefront that was made private specifically by
    -- the expiry job. A seller who had paused/unpublished it remains private.
    perform set_config('beevo.allow_lifecycle_transition', 'true', true);
    update public.stores
    set lifecycle_status = case
          when lifecycle_status = 'subscription_expired'
            and subscription_expiry_restore_status = 'published' then 'published'
          when lifecycle_status = 'subscription_expired' then 'unpublished'
          else lifecycle_status
        end,
        is_published = case
          when lifecycle_status = 'subscription_expired'
            and subscription_expiry_restore_status = 'published' then true
          when lifecycle_status = 'subscription_expired' then false
          else is_published
        end,
        subscription_expiry_restore_status = null
    where id = store_row.id;
    did_activate := true;
  end if;

  if p_provider_status = 'refunded'
     and subscription_row.status = 'active'
     and subscription_row.last_payment_id = payment_row.id
     and subscription_row.current_period_end is not null
     and subscription_row.current_period_end > now() then
    restore_status := case
      when store_row.lifecycle_status = 'published' and store_row.is_published then 'published'
      when store_row.lifecycle_status = 'paused' then 'paused'
      else 'unpublished'
    end;
    update public.store_subscriptions
    set status = 'expired', expired_at = coalesce(expired_at, now())
    where id = subscription_row.id and status = 'active';
    if found and store_row.lifecycle_status <> 'suspended' then
      perform set_config('beevo.allow_lifecycle_transition', 'true', true);
      update public.stores
      set subscription_expiry_restore_status = restore_status,
          lifecycle_status = 'subscription_expired',
          is_published = false
      where id = store_row.id;
    end if;
  end if;

  insert into public.audit_logs(actor_id, action, entity, entity_id, payload)
  values (
    p_actor_id,
    case when p_provider_status = 'captured' then 'subscription.payment_verified' else 'subscription.payment_state_observed' end,
    'subscription_payments', payment_row.id,
    jsonb_build_object(
      'source', p_source,
      'providerStatus', p_provider_status,
      'paymentStatus', new_payment_status,
      'amountPaise', p_amount_paise,
      'currency', p_currency,
      'activated', did_activate
    )
  );

  select * into payment_row from public.subscription_payments where id = payment_row.id;
  select * into subscription_row from public.store_subscriptions where id = payment_row.subscription_id;
  return query select payment_row.id, payment_row.status, subscription_row.id,
    subscription_row.status, subscription_row.current_period_end, did_activate;
end;
$$;
revoke all on function public.settle_subscription_payment(text, text, int, text, text, text, uuid) from public;
grant execute on function public.settle_subscription_payment(text, text, int, text, text, text, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Webhook event idempotency and expiry/reconciliation data access
-- ---------------------------------------------------------------------------

create or replace function public.process_razorpay_webhook(
  p_event_id text,
  p_event_name text,
  p_payload jsonb,
  p_payload_hash text
)
returns table (result text, payment_status text, subscription_status text, activated boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_id uuid;
  payment_entity jsonb;
  provider_order_id text;
  provider_payment_id text;
  provider_amount int;
  provider_currency text;
  provider_status text;
  settlement record;
begin
  if p_event_id is null or length(p_event_id) not between 8 and 160
     or p_event_id !~ '^[A-Za-z0-9._:-]+$' then
    raise exception using errcode = '22023', message = 'Invalid webhook event ID';
  end if;
  if p_event_name is null or p_event_name not in ('payment.authorized', 'payment.captured', 'payment.failed', 'payment.refunded') then
    raise exception using errcode = '22023', message = 'Unsupported Razorpay webhook event';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = '22023', message = 'Invalid webhook payload';
  end if;

  insert into public.payment_webhook_events(event_id, provider, event_name, payload, payload_hash, status, attempt_count)
  values (p_event_id, 'razorpay', p_event_name, p_payload, p_payload_hash, 'received', 1)
  on conflict do nothing
  returning id into inserted_id;

  if inserted_id is null then
    return query select 'duplicate'::text, null::text, null::text, false;
    return;
  end if;

  payment_entity := p_payload #> '{payload,payment,entity}';
  provider_order_id := nullif(payment_entity ->> 'order_id', '');
  provider_payment_id := nullif(payment_entity ->> 'id', '');
  provider_amount := nullif(payment_entity ->> 'amount', '')::int;
  provider_currency := coalesce(nullif(payment_entity ->> 'currency', ''), 'INR');
  provider_status := case p_event_name
    when 'payment.captured' then 'captured'
    when 'payment.authorized' then 'authorized'
    when 'payment.failed' then 'failed'
    when 'payment.refunded' then 'refunded'
  end;

  if provider_order_id is null or provider_payment_id is null or provider_amount is null then
    update public.payment_webhook_events set status = 'rejected', last_error = 'Missing payment identifiers or amount' where id = inserted_id;
    return query select 'rejected'::text, null::text, null::text, false;
    return;
  end if;

  if not exists (select 1 from public.subscription_payments where razorpay_order_id = provider_order_id) then
    update public.payment_webhook_events set status = 'ignored', last_error = 'Order does not belong to a BEEVO subscription' where id = inserted_id;
    return query select 'ignored'::text, null::text, null::text, false;
    return;
  end if;

  begin
    select * into settlement
    from public.settle_subscription_payment(
      provider_order_id, provider_payment_id, provider_amount,
      provider_currency, provider_status, 'webhook', null
    );
    update public.payment_webhook_events
    set status = 'processed', processed_at = now(), last_error = null
    where id = inserted_id;
    return query select 'processed'::text, settlement.payment_status,
      settlement.subscription_status, coalesce(settlement.activated, false);
  exception when others then
    update public.payment_webhook_events
    set status = 'rejected', last_error = left(sqlerrm, 500)
    where id = inserted_id;
    return query select 'rejected'::text, null::text, null::text, false;
  end;
end;
$$;
revoke all on function public.process_razorpay_webhook(text, text, jsonb, text) from public;
grant execute on function public.process_razorpay_webhook(text, text, jsonb, text) to service_role;

create or replace function public.expire_due_subscriptions(p_limit int default 200)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  changed_count int := 0;
  subscription_row record;
  restore_status text;
begin
  for subscription_row in
    select ss.id, ss.store_id, s.lifecycle_status, s.is_published
    from public.store_subscriptions ss
    join public.stores s on s.id = ss.store_id
    where ss.status = 'active'
      and ss.current_period_end is not null
      and ss.current_period_end <= now()
    order by ss.current_period_end
    limit greatest(1, least(coalesce(p_limit, 200), 1000))
    for update of ss skip locked
  loop
    restore_status := case
      when subscription_row.lifecycle_status = 'published' and subscription_row.is_published then 'published'
      when subscription_row.lifecycle_status = 'paused' then 'paused'
      else 'unpublished'
    end;
    update public.store_subscriptions
    set status = 'expired', expired_at = coalesce(expired_at, now())
    where id = subscription_row.id and status = 'active';
    if found then
      perform set_config('beevo.allow_lifecycle_transition', 'true', true);
      update public.stores
      set subscription_expiry_restore_status = restore_status,
          lifecycle_status = 'subscription_expired',
          is_published = false
      where id = subscription_row.store_id
        and lifecycle_status <> 'suspended';
      insert into public.audit_logs(actor_id, action, entity, entity_id, payload)
      values (
        null, 'subscription.expired', 'store_subscriptions', subscription_row.id,
        jsonb_build_object('storeId', subscription_row.store_id, 'previousLifecycle', subscription_row.lifecycle_status)
      );
      changed_count := changed_count + 1;
    end if;
  end loop;
  return changed_count;
end;
$$;
revoke all on function public.expire_due_subscriptions(int) from public;
grant execute on function public.expire_due_subscriptions(int) to service_role;

alter table public.subscription_payments add column if not exists attempts int not null default 0;

create or replace function public.claim_pending_subscription_payments(p_limit int default 100)
returns table (
  payment_id uuid,
  subscription_id uuid,
  razorpay_order_id text,
  expected_amount_paise int,
  currency text,
  attempts int
)
language sql
security definer
set search_path = public
as $$
  with candidates as (
    select p.id
    from public.subscription_payments p
    where p.status in ('pending', 'created', 'authorized')
      and p.razorpay_order_id is not null
      and p.created_at > now() - interval '7 days'
    order by p.created_at
    limit greatest(1, least(coalesce(p_limit, 100), 500))
    for update skip locked
  )
  update public.subscription_payments p
  set attempts = coalesce(p.attempts, 0) + 1
  from candidates c
  where p.id = c.id
  returning p.id, p.subscription_id, p.razorpay_order_id,
    p.expected_amount_paise, p.currency, p.attempts;
$$;
revoke all on function public.claim_pending_subscription_payments(int) from public;
grant execute on function public.claim_pending_subscription_payments(int) to service_role;

-- ---------------------------------------------------------------------------
-- Tenant-isolated analytics and daily aggregation
-- ---------------------------------------------------------------------------

alter table public.analytics_events add column if not exists visitor_key text;

do $$
begin
  if exists (
    select 1 from pg_constraint
    where conname = 'analytics_event_type_phase4_check'
      and conrelid = 'public.analytics_events'::regclass
  ) then
    alter table public.analytics_events drop constraint analytics_event_type_phase4_check;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'analytics_event_type_phase5_check'
      and conrelid = 'public.analytics_events'::regclass
  ) then
    alter table public.analytics_events add constraint analytics_event_type_phase5_check
      check (event_type in ('store_view', 'product_view', 'add_to_cart', 'checkout_started', 'order_created', 'whatsapp_opened', 'seller_confirmation'));
  end if;
end $$;

create table if not exists public.analytics_daily_aggregates (
  store_id uuid not null references public.stores(id) on delete cascade,
  event_date date not null,
  event_type text not null,
  event_count bigint not null default 0,
  unique_visitors bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (store_id, event_date, event_type)
);
alter table public.analytics_daily_aggregates enable row level security;
create index if not exists analytics_daily_store_date_idx
  on public.analytics_daily_aggregates(store_id, event_date desc);

create or replace function public.get_store_analytics(
  p_store_id uuid,
  p_since timestamptz default now() - interval '30 days'
)
returns table (event_date date, event_type text, event_count bigint, unique_visitors bigint)
language sql
security definer
set search_path = public
as $$
  select (e.created_at at time zone 'UTC')::date,
    e.event_type,
    count(*)::bigint,
    count(distinct e.visitor_key)::bigint
  from public.analytics_events e
  where e.store_id = p_store_id
    and public.is_store_member(p_store_id)
    and e.created_at >= coalesce(p_since, now() - interval '30 days')
  group by 1, 2
  order by 1 desc, 2;
$$;
revoke all on function public.get_store_analytics(uuid, timestamptz) from public;
grant execute on function public.get_store_analytics(uuid, timestamptz) to authenticated;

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
  select e.store_id, (e.created_at at time zone 'UTC')::date, e.event_type,
    count(*)::bigint, count(distinct e.visitor_key)::bigint
  from public.analytics_events e
  where e.store_id is not null
    and e.created_at >= coalesce(p_since, current_date - 30)::timestamptz
  group by e.store_id, (e.created_at at time zone 'UTC')::date, e.event_type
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

-- ---------------------------------------------------------------------------
-- Email outbox claim/ack and safe contact creation
-- ---------------------------------------------------------------------------

create or replace function public.claim_email_outbox(p_limit int default 25)
returns table (
  id uuid, to_email text, subject text, body text,
  message_type text, related_entity text, related_id uuid, attempts int
)
language sql
security definer
set search_path = public
as $$
  with candidates as (
    select e.id
    from public.email_outbox e
    where (
      e.status = 'queued' and e.next_attempt_at <= now()
    ) or (
      e.status = 'processing' and e.locked_at < now() - interval '15 minutes'
    )
    order by e.created_at
    limit greatest(1, least(coalesce(p_limit, 25), 100))
    for update skip locked
  )
  update public.email_outbox e
  set status = 'processing', locked_at = now(), attempts = e.attempts + 1
  from candidates c
  where e.id = c.id
  returning e.id, e.to_email, e.subject, e.body, e.message_type,
    e.related_entity, e.related_id, e.attempts;
$$;
revoke all on function public.claim_email_outbox(int) from public;
grant execute on function public.claim_email_outbox(int) to service_role;

create or replace function public.complete_email_outbox(p_id uuid, p_provider_message_id text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.email_outbox
  set status = 'sent', provider_message_id = left(p_provider_message_id, 200),
      sent_at = coalesce(sent_at, now()), locked_at = null, last_error = null
  where id = p_id and status = 'processing';
  return found;
end;
$$;
revoke all on function public.complete_email_outbox(uuid, text) from public;
grant execute on function public.complete_email_outbox(uuid, text) to service_role;

create or replace function public.fail_email_outbox(p_id uuid, p_error text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  current_row public.email_outbox;
  next_status text;
  delay_seconds int;
begin
  select * into current_row from public.email_outbox where id = p_id for update;
  if current_row.id is null then return 'missing'; end if;
  if current_row.status = 'sent' then return 'sent'; end if;
  next_status := case when current_row.attempts >= current_row.max_attempts then 'failed' else 'queued' end;
  delay_seconds := least(86400, greatest(60, (2 ^ least(current_row.attempts, 11)) * 60));
  update public.email_outbox
  set status = next_status,
      next_attempt_at = case when next_status = 'queued' then now() + make_interval(secs => delay_seconds) else next_attempt_at end,
      failed_at = case when next_status = 'failed' then coalesce(failed_at, now()) else failed_at end,
      locked_at = null,
      last_error = left(coalesce(p_error, 'Email delivery failed'), 500)
  where id = p_id;
  return next_status;
end;
$$;
revoke all on function public.fail_email_outbox(uuid, text) from public;
grant execute on function public.fail_email_outbox(uuid, text) to service_role;

create or replace function public.create_contact_submission(
  p_name text,
  p_email text,
  p_subject text,
  p_message text,
  p_ip_hash text,
  p_user_id uuid default null,
  p_recipient text default 'tejassutar.business@gmail.com'
)
returns table (submission_id uuid, outbox_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  now_value timestamptz := now();
  rate_row public.contact_rate_limits;
  submission_row public.contact_submissions;
  outbox_row public.email_outbox;
  subject_key text := encode(digest(lower(trim(p_email)) || ':' || coalesce(p_ip_hash, ''), 'sha256'), 'hex');
begin
  if p_name is null or length(trim(p_name)) not between 2 and 120
     or p_email is null or length(trim(p_email)) > 254
     or p_message is null or length(trim(p_message)) not between 10 and 5000 then
    raise exception using errcode = '22023', message = 'Contact form validation failed';
  end if;
  if p_recipient is null or lower(trim(p_recipient)) <> 'tejassutar.business@gmail.com' then
    raise exception using errcode = '22023', message = 'Contact recipient is not allowed';
  end if;

  insert into public.contact_rate_limits(subject_hash, window_started_at, submission_count)
  values (subject_key, now_value, 1)
  on conflict (subject_hash) do update
    set submission_count = case
      when public.contact_rate_limits.window_started_at < now_value - interval '1 hour' then 1
      else public.contact_rate_limits.submission_count + 1
    end,
    window_started_at = case
      when public.contact_rate_limits.window_started_at < now_value - interval '1 hour' then now_value
      else public.contact_rate_limits.window_started_at
    end,
    updated_at = now_value
  returning * into rate_row;
  if rate_row.submission_count > 5 then
    raise exception using errcode = '22023', message = 'Too many contact submissions. Try again later.';
  end if;

  insert into public.contact_submissions(name, email, subject, message, user_id, ip_hash, status)
  values (trim(p_name), lower(trim(p_email)), nullif(trim(p_subject), ''), trim(p_message), p_user_id, p_ip_hash, 'queued')
  returning * into submission_row;

  insert into public.email_outbox(
    to_email, subject, body, message_type, related_entity, related_id, status
  ) values (
    lower(trim(p_recipient)),
    '[BEEVO contact] ' || coalesce(nullif(trim(p_subject), ''), 'New enquiry'),
    'Name: ' || trim(p_name) || E'\nEmail: ' || lower(trim(p_email)) || E'\n\n' || trim(p_message),
    'contact', 'contact_submission', submission_row.id, 'queued'
  ) returning * into outbox_row;

  update public.contact_submissions set email_outbox_id = outbox_row.id where id = submission_row.id;
  return query select submission_row.id, outbox_row.id;
exception
  when unique_violation then
    select * into outbox_row from public.email_outbox
    where related_entity = 'contact_submission' and related_id = submission_row.id and message_type = 'contact';
    if outbox_row.id is not null then
      return query select submission_row.id, outbox_row.id;
    end if;
    raise;
end;
$$;
revoke all on function public.create_contact_submission(text, text, text, text, text, uuid, text) from public;
grant execute on function public.create_contact_submission(text, text, text, text, text, uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- Upload cleanup claim function
-- ---------------------------------------------------------------------------

create or replace function public.claim_storage_cleanup(p_limit int default 100)
returns table (id uuid, bucket_id text, storage_path text, attempts int)
language sql
security definer
set search_path = public
as $$
  with candidates as (
    select q.id
    from public.storage_cleanup_queue q
    where (q.status = 'queued' and q.next_attempt_at <= now())
       or (q.status = 'processing' and q.updated_at < now() - interval '15 minutes')
    order by q.created_at
    limit greatest(1, least(coalesce(p_limit, 100), 500))
    for update skip locked
  )
  update public.storage_cleanup_queue q
  set status = 'processing', attempts = q.attempts + 1
  from candidates c
  where q.id = c.id
  returning q.id, q.bucket_id, q.storage_path, q.attempts;
$$;
revoke all on function public.claim_storage_cleanup(int) from public;
grant execute on function public.claim_storage_cleanup(int) to service_role;

create or replace function public.finish_storage_cleanup(p_id uuid, p_ok boolean, p_error text default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.storage_cleanup_queue
  set status = case when p_ok then 'deleted' else case when attempts >= 8 then 'failed' else 'queued' end end,
      next_attempt_at = case when p_ok or attempts >= 8 then next_attempt_at else now() + interval '1 hour' end,
      last_error = case when p_ok then null else left(coalesce(p_error, 'Storage cleanup failed'), 500) end
  where id = p_id;
  return found;
end;
$$;
revoke all on function public.finish_storage_cleanup(uuid, boolean, text) from public;
grant execute on function public.finish_storage_cleanup(uuid, boolean, text) to service_role;

-- ---------------------------------------------------------------------------
-- RLS adjustments and public read boundaries
-- ---------------------------------------------------------------------------

-- Re-install member subscription reads after adding the new columns; no
-- payment/webhook/outbox/admin/contact write policy is granted to clients.
drop policy if exists store_subscriptions_member_select on public.store_subscriptions;
drop policy if exists store_subscriptions_member_select_phase5 on public.store_subscriptions;
create policy store_subscriptions_member_select_phase5 on public.store_subscriptions
for select to authenticated using (public.is_store_member(store_id));
drop policy if exists subscription_payments_member_select on public.subscription_payments;
drop policy if exists subscription_payments_member_select_phase5 on public.subscription_payments;
create policy subscription_payments_member_select_phase5 on public.subscription_payments
for select to authenticated using (
  exists (select 1 from public.store_subscriptions ss where ss.id = subscription_id and public.is_store_member(ss.store_id))
);
drop policy if exists analytics_daily_member_select_phase5 on public.analytics_daily_aggregates;
create policy analytics_daily_member_select_phase5 on public.analytics_daily_aggregates
for select to authenticated using (public.is_store_member(store_id));

-- Members may read their own raw event rows through the existing Phase 2/4
-- policy, but the application API exposes only aggregates returned by the RPC.
comment on table public.store_subscriptions is
'BEEVO merchant subscription only. Seller-customer order requests never reference this table.';
comment on table public.subscription_payments is
'Razorpay test/live order and payment state for BEEVO plans. Amount and currency are server/provider verified.';
comment on table public.payment_webhook_events is
'Raw provider delivery bodies are not logged. Payload stores a sanitized Razorpay event required for replay-safe settlement.';
comment on table public.audit_logs is
'Append-only privileged/system history. Never store API keys, webhook secrets, card numbers or full payment credentials.';
comment on table public.analytics_daily_aggregates is
'Idempotent rollups of real tenant-scoped analytics_events; never a source for synthetic storefront claims.';

-- ---------------------------------------------------------------------------
-- Explicit, audited super-admin interventions
-- ---------------------------------------------------------------------------

create or replace function public.admin_set_store_lifecycle(
  p_store_id uuid,
  p_next_status text,
  p_actor_id uuid,
  p_reason text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  store_row public.stores;
  active_subscription boolean;
begin
  if not public.is_super_admin(p_actor_id) then
    raise exception using errcode = '42501', message = 'Super-admin authorization required';
  end if;
  if p_next_status not in ('unpublished', 'published', 'paused', 'suspended') then
    raise exception using errcode = '22023', message = 'Unsupported admin lifecycle action';
  end if;
  if p_reason is null or length(trim(p_reason)) not between 5 and 500 then
    raise exception using errcode = '22023', message = 'A bounded intervention reason is required';
  end if;
  select * into store_row from public.stores where id = p_store_id for update;
  if store_row.id is null then
    raise exception using errcode = 'P0002', message = 'Store not found';
  end if;
  if p_next_status = 'published' then
    select exists (
      select 1 from public.store_subscriptions ss
      where ss.store_id = p_store_id and ss.status = 'active' and ss.current_period_end > now()
    ) into active_subscription;
    if not active_subscription then
      raise exception using errcode = '42501', message = 'An active subscription is required to publish';
    end if;
  end if;
  perform set_config('beevo.allow_lifecycle_transition', 'true', true);
  update public.stores
  set lifecycle_status = p_next_status, is_published = (p_next_status = 'published'),
      subscription_expiry_restore_status = case when p_next_status = 'published' then null else subscription_expiry_restore_status end
  where id = p_store_id;
  insert into public.audit_logs(actor_id, action, entity, entity_id, payload)
  values (p_actor_id, 'admin.store_lifecycle_changed', 'stores', p_store_id,
    jsonb_build_object('from', store_row.lifecycle_status, 'to', p_next_status, 'reason', trim(p_reason)));
  return p_next_status;
end;
$$;
revoke all on function public.admin_set_store_lifecycle(uuid, text, uuid, text) from public;
grant execute on function public.admin_set_store_lifecycle(uuid, text, uuid, text) to service_role;

create or replace function public.admin_extend_subscription(
  p_store_id uuid,
  p_plan_id text,
  p_actor_id uuid,
  p_reason text
)
returns table (subscription_id uuid, current_period_end timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  plan_row public.subscription_plans;
  subscription_row public.store_subscriptions;
  store_row public.stores;
  base_time timestamptz;
  next_end timestamptz;
begin
  if not public.is_super_admin(p_actor_id) then
    raise exception using errcode = '42501', message = 'Super-admin authorization required';
  end if;
  if p_reason is null or length(trim(p_reason)) not between 5 and 500 then
    raise exception using errcode = '22023', message = 'A bounded intervention reason is required';
  end if;
  select * into plan_row from public.subscription_plans where id = p_plan_id;
  if plan_row.id is null then
    raise exception using errcode = '22023', message = 'Invalid subscription plan';
  end if;
  select * into store_row from public.stores where id = p_store_id for update;
  if store_row.id is null then
    raise exception using errcode = 'P0002', message = 'Store not found';
  end if;
  select * into subscription_row from public.store_subscriptions
  where store_id = p_store_id
  order by current_period_end desc nulls last, created_at desc
  limit 1 for update;
  if subscription_row.id is null then
    insert into public.store_subscriptions(store_id, plan_id, status)
    values (p_store_id, plan_row.id, 'expired') returning * into subscription_row;
  end if;
  base_time := case when subscription_row.status = 'active' and subscription_row.current_period_end > now() then subscription_row.current_period_end else now() end;
  next_end := public.add_calendar_months(base_time, plan_row.months);
  update public.store_subscriptions
  set plan_id = plan_row.id, status = 'active', current_period_start = case when base_time > now() then coalesce(current_period_start, now()) else now() end,
      current_period_end = next_end, expired_at = null
  where id = subscription_row.id;
  if store_row.lifecycle_status = 'subscription_expired' then
    perform set_config('beevo.allow_lifecycle_transition', 'true', true);
    update public.stores set lifecycle_status = case when subscription_expiry_restore_status = 'published' then 'published' else 'unpublished' end,
      is_published = (subscription_expiry_restore_status = 'published'), subscription_expiry_restore_status = null
    where id = p_store_id;
  end if;
  insert into public.audit_logs(actor_id, action, entity, entity_id, payload)
  values (p_actor_id, 'admin.subscription_extended', 'store_subscriptions', subscription_row.id,
    jsonb_build_object('storeId', p_store_id, 'planId', p_plan_id, 'currentPeriodEnd', next_end, 'reason', trim(p_reason), 'manual', true));
  return query select subscription_row.id, next_end;
end;
$$;
revoke all on function public.admin_extend_subscription(uuid, text, uuid, text) from public;
grant execute on function public.admin_extend_subscription(uuid, text, uuid, text) to service_role;

create or replace function public.bootstrap_super_admin(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('beevo-super-admin-bootstrap', 0));
  if exists (select 1 from public.admin_users where enabled and role = 'super_admin') then
    return false;
  end if;
  insert into public.admin_users(user_id, role, enabled, created_by)
  values (p_user_id, 'super_admin', true, p_user_id);
  insert into public.audit_logs(actor_id, action, entity, entity_id, payload)
  values (p_user_id, 'admin.bootstrap_completed', 'admin_users', p_user_id,
    jsonb_build_object('method', 'one_time_server_bootstrap_token'));
  return true;
end;
$$;
revoke all on function public.bootstrap_super_admin(uuid) from public;
grant execute on function public.bootstrap_super_admin(uuid) to service_role;

create or replace function public.record_seller_confirmation_analytics()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'CONFIRMED' and old.status is distinct from new.status then
    insert into public.analytics_events(store_id, event_type, payload)
    values (new.store_id, 'seller_confirmation', jsonb_build_object('orderReference', new.public_reference));
  end if;
  return new;
end;
$$;
drop trigger if exists orders_seller_confirmation_analytics on public.orders;
create trigger orders_seller_confirmation_analytics
after update of status on public.orders
for each row execute function public.record_seller_confirmation_analytics();
revoke all on function public.record_seller_confirmation_analytics() from public;

-- Phase 4's client analytics RPC is kept under the same signature but now
-- persists the opaque visitor key so aggregation can report real repeat-user
-- counts without accepting PII.
create or replace function public.record_public_analytics_event(
  p_store_slug text,
  p_event_type text,
  p_visitor_key text,
  p_metadata jsonb default '{}'::jsonb
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  target_store uuid;
  safe_metadata jsonb := '{}'::jsonb;
  current_count int;
begin
  if p_event_type is null or p_event_type not in ('store_view', 'product_view', 'add_to_cart', 'checkout_started', 'whatsapp_opened') then
    raise exception using errcode = '22023', message = 'Unsupported analytics event';
  end if;
  if p_visitor_key is null or p_visitor_key !~ '^[a-f0-9]{16,64}$' then
    raise exception using errcode = '22023', message = 'Invalid analytics visitor key';
  end if;
  if p_metadata is null or jsonb_typeof(p_metadata) <> 'object' then
    raise exception using errcode = '22023', message = 'Invalid analytics metadata';
  end if;
  select id into target_store from public.stores where lower(slug) = lower(trim(p_store_slug));
  if target_store is null or not public.is_public_store(target_store) then
    return false;
  end if;
  if p_metadata ? 'product_slug' and jsonb_typeof(p_metadata -> 'product_slug') = 'string'
     and length(p_metadata ->> 'product_slug') between 1 and 80
     and (p_metadata ->> 'product_slug') ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    safe_metadata := jsonb_build_object('product_slug', p_metadata ->> 'product_slug');
  end if;
  insert into public.analytics_rate_limits as rate_limit(store_id, visitor_key, bucket_date, event_count)
  values (target_store, p_visitor_key, current_date, 1)
  on conflict (store_id, visitor_key, bucket_date) do update
    set event_count = least(rate_limit.event_count + 1, 101), updated_at = now()
  returning event_count into current_count;
  if current_count > 100 then return false; end if;
  insert into public.analytics_events(store_id, event_type, payload, visitor_key)
  values (target_store, p_event_type, safe_metadata, p_visitor_key);
  return true;
end;
$$;
revoke all on function public.record_public_analytics_event(text, text, text, jsonb) from public;
grant execute on function public.record_public_analytics_event(text, text, text, jsonb) to anon, authenticated;
