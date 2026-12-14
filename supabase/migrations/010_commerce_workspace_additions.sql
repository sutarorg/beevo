-- BEEVO Phase 10 — commerce workspace additions
-- Apply after 009_r2_logo_and_slug_lifecycle.sql.
--
-- This migration is additive. It adds seller-managed coupons, an explicit
-- seller-reported payment ledger, store branding/slug history, and the
-- server-authoritative coupon checkout wrapper. BEEVO subscription payments
-- remain separate from seller-customer order requests.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Seller coupons and order discount snapshots
-- ---------------------------------------------------------------------------

create table if not exists public.store_coupons (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  code text not null,
  discount_type text not null check (discount_type in ('percentage', 'fixed')),
  discount_value int not null,
  minimum_subtotal_paise int not null default 0,
  max_redemptions int,
  redemption_count int not null default 0,
  starts_at timestamptz,
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint store_coupons_code_length check (length(trim(code)) between 3 and 40),
  constraint store_coupons_code_format check (trim(code) = upper(trim(code)) and trim(code) ~ '^[A-Z0-9][A-Z0-9_-]*$'),
  constraint store_coupons_value_check check (
    (discount_type = 'percentage' and discount_value between 1 and 100)
    or (discount_type = 'fixed' and discount_value between 1 and 2000000000)
  ),
  constraint store_coupons_minimum_check check (minimum_subtotal_paise between 0 and 2000000000),
  constraint store_coupons_redemptions_check check (redemption_count >= 0 and (max_redemptions is null or max_redemptions > 0)),
  constraint store_coupons_dates_check check (expires_at is null or starts_at is null or expires_at > starts_at)
);
create unique index if not exists store_coupons_store_code_unique on public.store_coupons(store_id, lower(code));
create index if not exists store_coupons_store_active_idx on public.store_coupons(store_id, is_active, expires_at);

alter table public.orders
  add column if not exists coupon_id uuid references public.store_coupons(id) on delete set null,
  add column if not exists coupon_code_snapshot text,
  add column if not exists discount_paise int not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'orders_phase10_discount_check'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders add constraint orders_phase10_discount_check
      check (discount_paise between 0 and subtotal_paise and total_paise = subtotal_paise - discount_paise);
  end if;
end $$;

create table if not exists public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.store_coupons(id) on delete restrict,
  order_id uuid not null references public.orders(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  discount_paise int not null check (discount_paise > 0),
  created_at timestamptz not null default now(),
  unique (coupon_id, order_id)
);
create index if not exists coupon_redemptions_store_created_idx on public.coupon_redemptions(store_id, created_at desc);

create or replace function public.set_phase10_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists store_coupons_phase10_updated_at on public.store_coupons;
create trigger store_coupons_phase10_updated_at before update on public.store_coupons
for each row execute function public.set_phase10_updated_at();

alter table public.store_coupons enable row level security;
alter table public.coupon_redemptions enable row level security;

drop policy if exists store_coupons_member_select on public.store_coupons;
create policy store_coupons_member_select on public.store_coupons
for select to authenticated using (public.is_store_member(store_id));
drop policy if exists store_coupons_member_insert on public.store_coupons;
create policy store_coupons_member_insert on public.store_coupons
for insert to authenticated with check (public.is_store_member(store_id));
drop policy if exists store_coupons_member_update on public.store_coupons;
create policy store_coupons_member_update on public.store_coupons
for update to authenticated using (public.is_store_member(store_id)) with check (public.is_store_member(store_id));
drop policy if exists store_coupons_member_delete on public.store_coupons;
create policy store_coupons_member_delete on public.store_coupons
for delete to authenticated using (public.is_store_member(store_id));
drop policy if exists coupon_redemptions_member_select on public.coupon_redemptions;
create policy coupon_redemptions_member_select on public.coupon_redemptions
for select to authenticated using (public.is_store_member(store_id));

-- The order snapshot trigger remains immutable for every normal client path.
-- Only the security-definer coupon wrapper can change the total after the
-- original server-side item validation has completed.
create or replace function public.protect_phase4_order_snapshots()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' and (
    new.public_reference is null or new.idempotency_key is null
    or new.confirmation_token is null or new.confirmation_token_hash is null
    or new.seller_name_snapshot is null or new.seller_whatsapp_snapshot is null
    or new.customer_name_snapshot is null or new.customer_phone_snapshot is null
  ) then
    raise exception using errcode = '22023', message = 'Order snapshots are required';
  end if;
  if tg_op = 'UPDATE' and (
    new.store_id is distinct from old.store_id
    or new.customer_id is distinct from old.customer_id
    or new.public_reference is distinct from old.public_reference
    or new.idempotency_key is distinct from old.idempotency_key
    or new.request_fingerprint is distinct from old.request_fingerprint
    or new.confirmation_token is distinct from old.confirmation_token
    or new.confirmation_token_hash is distinct from old.confirmation_token_hash
    or new.seller_name_snapshot is distinct from old.seller_name_snapshot
    or new.seller_whatsapp_snapshot is distinct from old.seller_whatsapp_snapshot
    or new.customer_name_snapshot is distinct from old.customer_name_snapshot
    or new.customer_phone_snapshot is distinct from old.customer_phone_snapshot
    or new.customer_email_snapshot is distinct from old.customer_email_snapshot
    or new.customer_notes_snapshot is distinct from old.customer_notes_snapshot
    or new.delivery_address_snapshot is distinct from old.delivery_address_snapshot
    or new.fulfilment_type is distinct from old.fulfilment_type
    or new.subtotal_paise is distinct from old.subtotal_paise
    or new.total_paise is distinct from old.total_paise
    or new.coupon_id is distinct from old.coupon_id
    or new.coupon_code_snapshot is distinct from old.coupon_code_snapshot
    or new.discount_paise is distinct from old.discount_paise
    or new.currency is distinct from old.currency
    or new.created_at is distinct from old.created_at
    or (new.whatsapp_message is distinct from old.whatsapp_message and old.whatsapp_message is not null)
  ) and coalesce(current_setting('beevo.allow_coupon_order_update', true), '') <> 'true' then
    raise exception using errcode = '42501', message = 'Order snapshots are immutable';
  end if;
  return new;
end;
$$;

create or replace function public.calculate_coupon_discount(
  p_coupon_id uuid,
  p_store_id uuid,
  p_subtotal_paise int
)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  coupon_row public.store_coupons;
  discount_value int;
begin
  if p_subtotal_paise is null or p_subtotal_paise < 0 then
    raise exception using errcode = '22023', message = 'Invalid order subtotal';
  end if;
  select * into coupon_row from public.store_coupons
  where id = p_coupon_id and store_id = p_store_id and is_active = true
  for update;
  if coupon_row.id is null then
    raise exception using errcode = '22023', message = 'That discount code is not available';
  end if;
  if coupon_row.starts_at is not null and coupon_row.starts_at > now() then
    raise exception using errcode = '22023', message = 'That discount code is not active yet';
  end if;
  if coupon_row.expires_at is not null and coupon_row.expires_at <= now() then
    raise exception using errcode = '22023', message = 'That discount code has expired';
  end if;
  if coupon_row.max_redemptions is not null and coupon_row.redemption_count >= coupon_row.max_redemptions then
    raise exception using errcode = '22023', message = 'That discount code has reached its redemption limit';
  end if;
  if p_subtotal_paise < coupon_row.minimum_subtotal_paise then
    raise exception using errcode = '22023', message = 'This order does not meet the discount minimum';
  end if;
  discount_value := case
    when coupon_row.discount_type = 'percentage' then floor(p_subtotal_paise::numeric * coupon_row.discount_value / 100)::int
    else coupon_row.discount_value
  end;
  return greatest(0, least(p_subtotal_paise, discount_value));
end;
$$;
revoke all on function public.calculate_coupon_discount(uuid, uuid, int) from public;

-- This wrapper deliberately calls the already-reviewed Phase 4 checkout RPC.
-- It never accepts a browser price, stock value or discount amount. The coupon
-- row is locked before its redemption count is advanced, and the order total
-- is changed only inside this security-definer transaction.
create or replace function public.create_guest_order_with_coupon(
  p_store_slug text,
  p_items jsonb,
  p_customer jsonb,
  p_idempotency_key text,
  p_coupon_code text default null
)
returns table (
  order_id uuid,
  public_reference text,
  confirmation_token text,
  status text,
  subtotal_paise int,
  total_paise int,
  discount_paise int,
  coupon_code text,
  fulfilment_type text,
  whatsapp_phone text,
  whatsapp_message text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  base record;
  order_row public.orders;
  coupon_row public.store_coupons;
  existing_id uuid;
  normalized_code text := nullif(upper(trim(coalesce(p_coupon_code, ''))), '');
  discount_value int := 0;
  message_value text;
begin
  if normalized_code is not null and (length(normalized_code) < 3 or length(normalized_code) > 40 or normalized_code !~ '^[A-Z0-9][A-Z0-9_-]*$') then
    raise exception using errcode = '22023', message = 'Enter a valid discount code';
  end if;

  -- Serialize the idempotency lookup with the base checkout RPC's store lock.
  -- Without this lock, two first attempts using the same key could both observe
  -- no order and a later request could replace the first request's coupon.
  perform 1 from public.stores s
  where lower(s.slug) = lower(trim(p_store_slug))
  for update;

  select o.id into existing_id
  from public.orders o join public.stores s on s.id = o.store_id
  where lower(s.slug) = lower(trim(p_store_slug)) and o.idempotency_key = trim(p_idempotency_key)
  limit 1;

  select * into base from public.create_guest_order(p_store_slug, p_items, p_customer, p_idempotency_key) limit 1;
  if base.order_id is null then
    raise exception using errcode = 'P0001', message = 'The order could not be created';
  end if;
  select * into order_row from public.orders where id = base.order_id for update;

  -- A retry must be byte-for-byte idempotent, including the coupon choice.
  if existing_id is not null then
    if normalized_code is distinct from order_row.coupon_code_snapshot then
      raise exception using errcode = '23505', message = 'This checkout key was already used with different details';
    end if;
    return query select order_row.id, order_row.public_reference, order_row.confirmation_token,
      order_row.status, order_row.subtotal_paise, order_row.total_paise,
      order_row.discount_paise, order_row.coupon_code_snapshot,
      order_row.fulfilment_type, order_row.seller_whatsapp_snapshot,
      order_row.whatsapp_message;
    return;
  end if;

  if normalized_code is not null then
    select * into coupon_row from public.store_coupons
    where store_id = order_row.store_id and lower(code) = lower(normalized_code)
    for update;
    if coupon_row.id is null then
      raise exception using errcode = '22023', message = 'That discount code is not available';
    end if;
    discount_value := public.calculate_coupon_discount(coupon_row.id, order_row.store_id, order_row.subtotal_paise);
    if discount_value <= 0 then
      raise exception using errcode = '22023', message = 'That discount code does not reduce this order';
    end if;
    perform set_config('beevo.allow_coupon_order_update', 'true', true);
    update public.orders
    set coupon_id = coupon_row.id,
        coupon_code_snapshot = coupon_row.code,
        discount_paise = discount_value,
        total_paise = order_row.subtotal_paise - discount_value
    where id = order_row.id;
    insert into public.coupon_redemptions(coupon_id, order_id, store_id, discount_paise)
    values (coupon_row.id, order_row.id, order_row.store_id, discount_value);
    update public.store_coupons set redemption_count = redemption_count + 1 where id = coupon_row.id;
    perform set_config('beevo.allow_coupon_order_update', 'true', true);
    message_value := public.build_order_whatsapp_message(order_row.id)
      || E'\n\nDiscount code: ' || coupon_row.code
      || E'\nDiscount: ₹' || to_char(discount_value / 100.0, 'FM9999999990.00');
    update public.orders set whatsapp_message = message_value where id = order_row.id;
    insert into public.order_events(order_id, event_type, payload)
    values (order_row.id, 'DISCOUNT_APPLIED', jsonb_build_object('code', coupon_row.code, 'discount_paise', discount_value));
  end if;

  select * into order_row from public.orders where id = base.order_id;
  return query select order_row.id, order_row.public_reference, order_row.confirmation_token,
    order_row.status, order_row.subtotal_paise, order_row.total_paise,
    order_row.discount_paise, order_row.coupon_code_snapshot,
    order_row.fulfilment_type, order_row.seller_whatsapp_snapshot,
    order_row.whatsapp_message;
exception
  when unique_violation then
    select * into order_row from public.orders
    where store_id = order_row.store_id and idempotency_key = trim(p_idempotency_key)
    limit 1;
    if order_row.id is not null then
      return query select order_row.id, order_row.public_reference, order_row.confirmation_token,
        order_row.status, order_row.subtotal_paise, order_row.total_paise,
        order_row.discount_paise, order_row.coupon_code_snapshot,
        order_row.fulfilment_type, order_row.seller_whatsapp_snapshot,
        order_row.whatsapp_message;
      return;
    end if;
    raise;
end;
$$;
revoke all on function public.create_guest_order_with_coupon(text, jsonb, jsonb, text, text) from public;
grant execute on function public.create_guest_order_with_coupon(text, jsonb, jsonb, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Explicit seller-reported payment ledger (not Razorpay, not customer proof)
-- ---------------------------------------------------------------------------

create table if not exists public.seller_payment_records (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  amount_paise int not null check (amount_paise > 0 and amount_paise <= 2000000000),
  method text not null check (method in ('cash', 'upi', 'bank_transfer', 'other')),
  note text,
  idempotency_key text,
  recorded_by uuid not null default auth.uid() references auth.users(id) on delete set null,
  recorded_at timestamptz not null default now(),
  constraint seller_payment_records_idempotency_check check (
    idempotency_key is null or idempotency_key ~ '^[A-Za-z0-9._:-]{16,128}$'
  )
);
alter table public.seller_payment_records add column if not exists idempotency_key text;
create unique index if not exists seller_payment_records_store_idempotency_unique
  on public.seller_payment_records(store_id, idempotency_key)
  where idempotency_key is not null;
create index if not exists seller_payment_records_store_order_idx on public.seller_payment_records(store_id, order_id, recorded_at desc);
alter table public.seller_payment_records enable row level security;
drop policy if exists seller_payment_records_member_select on public.seller_payment_records;
create policy seller_payment_records_member_select on public.seller_payment_records
for select to authenticated using (public.is_store_member(store_id));
drop policy if exists seller_payment_records_member_insert on public.seller_payment_records;
create policy seller_payment_records_member_insert on public.seller_payment_records
for insert to authenticated
with check (public.is_store_member(store_id) and recorded_by = (select auth.uid()));

create or replace function public.protect_seller_payment_store()
returns trigger
language plpgsql
as $$
begin
  if not exists (select 1 from public.orders o where o.id = new.order_id and o.store_id = new.store_id) then
    raise exception using errcode = '42501', message = 'Payment record does not belong to the order store';
  end if;
  if new.recorded_by is distinct from (select auth.uid()) and coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'Payment actor is invalid';
  end if;
  return new;
end;
$$;
drop trigger if exists seller_payment_records_store_guard on public.seller_payment_records;
create trigger seller_payment_records_store_guard before insert on public.seller_payment_records
for each row execute function public.protect_seller_payment_store();

-- ---------------------------------------------------------------------------
-- Store editor persistence and slug history
-- ---------------------------------------------------------------------------

alter table public.storefront_settings
  add column if not exists tagline text,
  add column if not exists show_announcement boolean not null default true;

create table if not exists public.store_slug_history (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  old_slug text not null,
  new_slug text not null,
  changed_by uuid not null references auth.users(id) on delete restrict,
  changed_at timestamptz not null default now()
);
create index if not exists store_slug_history_store_changed_idx on public.store_slug_history(store_id, changed_at desc);
alter table public.store_slug_history enable row level security;
drop policy if exists store_slug_history_member_select on public.store_slug_history;
create policy store_slug_history_member_select on public.store_slug_history
for select to authenticated using (public.is_store_member(store_id));

create or replace function public.prevent_untracked_store_slug_change()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and new.slug is distinct from old.slug
     and coalesce(current_setting('beevo.allow_store_slug_change', true), '') <> 'true' then
    raise exception using errcode = '42501', message = 'Use the store branding transition function';
  end if;
  return new;
end;
$$;
drop trigger if exists stores_prevent_untracked_slug_change on public.stores;
create trigger stores_prevent_untracked_slug_change before update on public.stores
for each row execute function public.prevent_untracked_store_slug_change();

create or replace function public.update_store_branding(
  p_store_id uuid,
  p_name text,
  p_business_name text,
  p_description text,
  p_tagline text,
  p_whatsapp_number text,
  p_contact_email text,
  p_contact_phone text,
  p_slug text,
  p_announcement text,
  p_show_announcement boolean
)
returns table (store_id uuid, name text, slug text, description text, tagline text, announcement text, show_announcement boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_id uuid := (select auth.uid());
  store_row public.stores;
  old_slug text;
  normalized_slug text := lower(trim(p_slug));
  settings_row public.storefront_settings;
begin
  if caller_id is null then raise exception using errcode = '42501', message = 'Authentication required'; end if;
  if not public.is_store_owner(p_store_id) then raise exception using errcode = '42501', message = 'Only the store owner can edit branding'; end if;
  if p_name is null or length(trim(p_name)) not between 2 and 120 then raise exception using errcode = '22023', message = 'Store name is required'; end if;
  if p_business_name is not null and length(trim(p_business_name)) > 120 then raise exception using errcode = '22023', message = 'Business name is too long'; end if;
  if p_description is not null and length(p_description) > 5000 then raise exception using errcode = '22023', message = 'Description is too long'; end if;
  if p_tagline is not null and length(p_tagline) > 180 then raise exception using errcode = '22023', message = 'Tagline is too long'; end if;
  if p_announcement is not null and length(p_announcement) > 240 then raise exception using errcode = '22023', message = 'Announcement is too long'; end if;
  if p_whatsapp_number is null or trim(p_whatsapp_number) !~ '^[+]91[6-9][0-9]{9}$' then raise exception using errcode = '22023', message = 'Enter a valid Indian WhatsApp number'; end if;
  if p_contact_email is not null and (length(trim(p_contact_email)) > 254 or trim(p_contact_email) !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then raise exception using errcode = '22023', message = 'Enter a valid contact email'; end if;
  if p_contact_phone is not null and length(trim(p_contact_phone)) not between 7 and 30 then raise exception using errcode = '22023', message = 'Contact phone is invalid'; end if;
  if not public.is_valid_store_slug(normalized_slug) then raise exception using errcode = '22023', message = 'Enter a valid store URL'; end if;
  select * into store_row from public.stores where id = p_store_id for update;
  old_slug := store_row.slug;
  if exists (select 1 from public.stores where lower(slug) = normalized_slug and id <> p_store_id) then
    raise exception using errcode = '23505', message = 'That store URL is already in use';
  end if;
  if old_slug <> normalized_slug then
    insert into public.store_slug_history(store_id, old_slug, new_slug, changed_by)
    values (p_store_id, old_slug, normalized_slug, caller_id);
  end if;
  perform set_config('beevo.allow_store_slug_change', 'true', true);
  update public.stores set
    name = trim(p_name), business_name = nullif(trim(p_business_name), ''),
    description = nullif(trim(p_description), ''), whatsapp_number = trim(p_whatsapp_number),
    contact_email = nullif(lower(trim(p_contact_email)), ''), contact_phone = nullif(trim(p_contact_phone), ''),
    slug = normalized_slug
  where id = p_store_id;
  insert into public.storefront_settings(store_id, announcement, tagline, show_announcement)
  values (p_store_id, nullif(trim(p_announcement), ''), nullif(trim(p_tagline), ''), coalesce(p_show_announcement, true))
  on conflict (store_id) do update set
    announcement = excluded.announcement,
    tagline = excluded.tagline,
    show_announcement = excluded.show_announcement;
  select s.name, s.slug, s.description, fs.tagline, fs.announcement, fs.show_announcement
  into name, slug, description, tagline, announcement, show_announcement
  from public.stores s join public.storefront_settings fs on fs.store_id = s.id
  where s.id = p_store_id;
  store_id := p_store_id;
  return next;
end;
$$;
revoke all on function public.update_store_branding(uuid, text, text, text, text, text, text, text, text, text, boolean) from public;
grant execute on function public.update_store_branding(uuid, text, text, text, text, text, text, text, text, text, boolean) to authenticated;

-- Keep historical slug changes visible only to the owning seller. Public
-- routing continues to use the current slug and never exposes ownership data.
notify pgrst, 'reload schema';
