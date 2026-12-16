-- BEEVO seller workspace schema and privilege repair
-- Apply after 016_dashboard_seller_read_privileges.sql.
--
-- Some deployments have the Phase 4/10 schema objects but not the matching
-- authenticated table privileges. Others were created from an earlier
-- baseline and are missing the additive columns and seller workspace tables.
-- This migration is deliberately idempotent so both shapes converge without
-- changing the authenticated store-membership RLS boundary.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Phase 4 order/customer fields needed by seller order reads
-- ---------------------------------------------------------------------------

alter table public.customers
  add column if not exists email text,
  add column if not exists notes text,
  add column if not exists delivery_address jsonb,
  add column if not exists updated_at timestamptz not null default now();

alter table public.orders
  add column if not exists public_reference text,
  add column if not exists idempotency_key text,
  add column if not exists request_fingerprint text,
  add column if not exists confirmation_token text,
  add column if not exists confirmation_token_hash bytea,
  add column if not exists seller_name_snapshot text,
  add column if not exists seller_whatsapp_snapshot text,
  add column if not exists customer_name_snapshot text,
  add column if not exists customer_phone_snapshot text,
  add column if not exists customer_email_snapshot text,
  add column if not exists customer_notes_snapshot text,
  add column if not exists delivery_address_snapshot jsonb,
  add column if not exists fulfilment_type text not null default 'physical',
  add column if not exists subtotal_paise int not null default 0,
  add column if not exists currency text not null default 'INR',
  add column if not exists confirmed_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

-- Phase 1 used lower-case order statuses. Normalize old rows before replacing
-- that constraint so the seller API can use its explicit lifecycle contract.
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders drop constraint if exists orders_phase4_status_check;
update public.orders
set status = case status
  when 'new' then 'NEW'
  when 'confirmed' then 'CONFIRMED'
  when 'fulfilled' then 'COMPLETED'
  when 'cancelled' then 'CANCELLED'
  when 'NEW' then 'NEW'
  when 'CONFIRMED' then 'CONFIRMED'
  when 'PROCESSING' then 'PROCESSING'
  when 'COMPLETED' then 'COMPLETED'
  when 'CANCELLED' then 'CANCELLED'
  else 'NEW'
end;
alter table public.orders add constraint orders_phase4_status_check
  check (status in ('NEW', 'CONFIRMED', 'PROCESSING', 'COMPLETED', 'CANCELLED'));

update public.orders
set public_reference = 'LEGACY-' || upper(substr(replace(id::text, '-', ''), 1, 12))
where public_reference is null or trim(public_reference) = '';
update public.orders
set subtotal_paise = total_paise
where subtotal_paise = 0 and total_paise <> 0;
update public.orders o
set seller_name_snapshot = s.name,
    seller_whatsapp_snapshot = s.whatsapp_number
from public.stores s
where o.store_id = s.id
  and (o.seller_name_snapshot is null or o.seller_whatsapp_snapshot is null);
update public.orders o
set customer_name_snapshot = c.name,
    customer_phone_snapshot = c.phone,
    customer_email_snapshot = c.email,
    customer_notes_snapshot = c.notes,
    delivery_address_snapshot = c.delivery_address
from public.customers c
where o.customer_id = c.id
  and (o.customer_name_snapshot is null or o.customer_phone_snapshot is null);

alter table public.orders drop constraint if exists orders_fulfilment_type_check;
alter table public.orders drop constraint if exists orders_phase4_fulfilment_type_check;
alter table public.orders add constraint orders_phase4_fulfilment_type_check
  check (fulfilment_type in ('physical', 'digital', 'mixed'));
alter table public.orders drop constraint if exists orders_phase4_amount_check;
alter table public.orders add constraint orders_phase4_amount_check
  check (subtotal_paise between 0 and 2000000000 and total_paise between 0 and 2000000000);
create unique index if not exists orders_store_public_reference_unique
  on public.orders(store_id, public_reference);
create index if not exists orders_store_status_created
  on public.orders(store_id, status, created_at desc);

alter table public.order_items
  add column if not exists line_total_paise int,
  add column if not exists custom_inputs_snapshot jsonb not null default '{}'::jsonb;
update public.order_items
set line_total_paise = quantity * unit_price_paise
where line_total_paise is null;
alter table public.order_items alter column line_total_paise set not null;
alter table public.order_events
  add column if not exists actor_id uuid references auth.users(id) on delete set null;
alter table public.inventory_changes
  add column if not exists order_id uuid references public.orders(id) on delete set null;
create index if not exists order_events_order_created
  on public.order_events(order_id, created_at, id);
create index if not exists inventory_changes_order
  on public.inventory_changes(order_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Seller discounts and seller-recorded customer payment ledger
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
create unique index if not exists store_coupons_store_code_unique
  on public.store_coupons(store_id, lower(code));
create index if not exists store_coupons_store_active_idx
  on public.store_coupons(store_id, is_active, expires_at);

alter table public.orders
  add column if not exists coupon_id uuid references public.store_coupons(id) on delete set null,
  add column if not exists coupon_code_snapshot text,
  add column if not exists discount_paise int not null default 0;
alter table public.orders drop constraint if exists orders_phase10_discount_check;
alter table public.orders add constraint orders_phase10_discount_check
  check (discount_paise between 0 and subtotal_paise and total_paise = subtotal_paise - discount_paise);

create table if not exists public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.store_coupons(id) on delete restrict,
  order_id uuid not null references public.orders(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  discount_paise int not null check (discount_paise > 0),
  created_at timestamptz not null default now(),
  unique (coupon_id, order_id)
);
create index if not exists coupon_redemptions_store_created_idx
  on public.coupon_redemptions(store_id, created_at desc);

create or replace function public.set_seller_workspace_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists store_coupons_seller_workspace_updated_at on public.store_coupons;
create trigger store_coupons_seller_workspace_updated_at
before update on public.store_coupons
for each row execute function public.set_seller_workspace_updated_at();
drop trigger if exists customers_seller_workspace_updated_at on public.customers;
create trigger customers_seller_workspace_updated_at
before update on public.customers
for each row execute function public.set_seller_workspace_updated_at();
drop trigger if exists orders_seller_workspace_updated_at on public.orders;
create trigger orders_seller_workspace_updated_at
before update on public.orders
for each row execute function public.set_seller_workspace_updated_at();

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
create unique index if not exists seller_payment_records_store_idempotency_unique
  on public.seller_payment_records(store_id, idempotency_key)
  where idempotency_key is not null;
create index if not exists seller_payment_records_store_order_idx
  on public.seller_payment_records(store_id, order_id, recorded_at desc);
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
  if not exists (
    select 1 from public.orders o
    where o.id = new.order_id and o.store_id = new.store_id
  ) then
    raise exception using errcode = '42501', message = 'Payment record does not belong to the order store';
  end if;
  if new.recorded_by is distinct from (select auth.uid())
     and coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'Payment actor is invalid';
  end if;
  return new;
end;
$$;
drop trigger if exists seller_payment_records_store_guard on public.seller_payment_records;
create trigger seller_payment_records_store_guard
before insert on public.seller_payment_records
for each row execute function public.protect_seller_payment_store();

-- ---------------------------------------------------------------------------
-- Store editor persistence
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
create index if not exists store_slug_history_store_changed_idx
  on public.store_slug_history(store_id, changed_at desc);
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
create trigger stores_prevent_untracked_slug_change
before update on public.stores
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
returns table (
  store_id uuid,
  name text,
  slug text,
  description text,
  tagline text,
  announcement text,
  show_announcement boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_id uuid := (select auth.uid());
  store_row public.stores;
  old_slug text;
  normalized_slug text := lower(trim(p_slug));
begin
  if caller_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  if not public.is_store_owner(p_store_id) then
    raise exception using errcode = '42501', message = 'Only the store owner can edit branding';
  end if;
  if p_name is null or length(trim(p_name)) not between 2 and 120 then
    raise exception using errcode = '22023', message = 'Store name is required';
  end if;
  if p_business_name is not null and length(trim(p_business_name)) > 120 then
    raise exception using errcode = '22023', message = 'Business name is too long';
  end if;
  if p_description is not null and length(p_description) > 5000 then
    raise exception using errcode = '22023', message = 'Description is too long';
  end if;
  if p_tagline is not null and length(p_tagline) > 180 then
    raise exception using errcode = '22023', message = 'Tagline is too long';
  end if;
  if p_announcement is not null and length(p_announcement) > 240 then
    raise exception using errcode = '22023', message = 'Announcement is too long';
  end if;
  if p_whatsapp_number is null or trim(p_whatsapp_number) !~ '^[+]91[6-9][0-9]{9}$' then
    raise exception using errcode = '22023', message = 'Enter a valid Indian WhatsApp number';
  end if;
  if p_contact_email is not null and (length(trim(p_contact_email)) > 254 or trim(p_contact_email) !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then
    raise exception using errcode = '22023', message = 'Enter a valid contact email';
  end if;
  if p_contact_phone is not null and length(trim(p_contact_phone)) not between 7 and 30 then
    raise exception using errcode = '22023', message = 'Contact phone is invalid';
  end if;
  if not public.is_valid_store_slug(normalized_slug) then
    raise exception using errcode = '22023', message = 'Enter a valid store URL';
  end if;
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
  update public.stores
  set name = trim(p_name),
      business_name = nullif(trim(p_business_name), ''),
      description = nullif(trim(p_description), ''),
      whatsapp_number = trim(p_whatsapp_number),
      contact_email = nullif(lower(trim(p_contact_email)), ''),
      contact_phone = nullif(trim(p_contact_phone), ''),
      slug = normalized_slug
  where id = p_store_id;
  insert into public.storefront_settings(store_id, announcement, tagline, show_announcement)
  values (p_store_id, nullif(trim(p_announcement), ''), nullif(trim(p_tagline), ''), coalesce(p_show_announcement, true))
  on conflict (store_id) do update set
    announcement = excluded.announcement,
    tagline = excluded.tagline,
    show_announcement = excluded.show_announcement;
  return query
  select p_store_id, s.name, s.slug, s.description,
         fs.tagline, fs.announcement, fs.show_announcement
  from public.stores s
  join public.storefront_settings fs on fs.store_id = s.id
  where s.id = p_store_id;
end;
$$;
revoke all on function public.update_store_branding(uuid, text, text, text, text, text, text, text, text, text, boolean) from public;
grant execute on function public.update_store_branding(uuid, text, text, text, text, text, text, text, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Seller order lifecycle RPC and read-only order RLS
-- ---------------------------------------------------------------------------

create or replace function public.protect_seller_order_events()
returns trigger
language plpgsql
as $$
begin
  if tg_op <> 'INSERT' then
    raise exception using errcode = '42501', message = 'Order events are immutable';
  end if;
  return new;
end;
$$;
drop trigger if exists order_events_seller_workspace_immutable on public.order_events;
create trigger order_events_seller_workspace_immutable
before update or delete on public.order_events
for each row execute function public.protect_seller_order_events();

create or replace function public.confirm_order(p_order_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  order_row public.orders;
  item_row record;
  variant_row record;
  caller_id uuid := (select auth.uid());
  after_stock int;
begin
  select * into order_row from public.orders where id = p_order_id for update;
  if order_row.id is null or not public.is_store_member(order_row.store_id) then
    raise exception using errcode = '42501', message = 'Order does not belong to your store';
  end if;
  if order_row.status = 'CONFIRMED' then return 'CONFIRMED'; end if;
  if order_row.status <> 'NEW' then
    raise exception using errcode = '42501', message = 'Only new orders can be confirmed';
  end if;

  for item_row in
    select oi.* from public.order_items oi
    where oi.order_id = p_order_id
    order by oi.variant_id nulls last, oi.id
  loop
    if item_row.variant_id is null then
      raise exception using errcode = '22023', message = 'A historical variant is no longer available';
    end if;
    select v.id, v.stock, p.inventory_tracking, p.store_id
    into variant_row
    from public.product_variants v
    join public.products p on p.id = v.product_id
    where v.id = item_row.variant_id and p.store_id = order_row.store_id
    for update of v;
    if not found then
      raise exception using errcode = '22023', message = 'A selected variant is no longer available';
    end if;
    if variant_row.inventory_tracking then
      after_stock := variant_row.stock - item_row.quantity;
      if after_stock < 0 then
        raise exception using errcode = '22023', message = 'Inventory is no longer sufficient for this order';
      end if;
      perform set_config('beevo.allow_inventory_adjustment', 'true', true);
      update public.product_variants set stock = after_stock where id = variant_row.id;
      insert into public.inventory_changes(
        store_id, product_id, variant_id, order_id, delta, stock_before,
        stock_after, reason, actor_id
      ) values (
        order_row.store_id,
        (select product_id from public.product_variants where id = variant_row.id),
        variant_row.id,
        p_order_id,
        -item_row.quantity,
        variant_row.stock,
        after_stock,
        'Seller confirmed order ' || coalesce(order_row.public_reference, order_row.id::text),
        caller_id
      );
    end if;
  end loop;

  update public.orders set status = 'CONFIRMED', confirmed_at = now() where id = p_order_id;
  insert into public.order_events(order_id, event_type, payload, actor_id)
  values (p_order_id, 'STATUS_CHANGED', jsonb_build_object('from', 'NEW', 'to', 'CONFIRMED'), caller_id);
  return 'CONFIRMED';
end;
$$;
revoke all on function public.confirm_order(uuid) from public;
grant execute on function public.confirm_order(uuid) to authenticated;

create or replace function public.transition_order_status(
  p_order_id uuid,
  p_next_status text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  order_row public.orders;
  variant_row record;
  caller_id uuid := (select auth.uid());
  after_stock int;
  restore_quantity int;
  variant_id_value uuid;
begin
  if p_next_status not in ('NEW', 'CONFIRMED', 'PROCESSING', 'COMPLETED', 'CANCELLED') then
    raise exception using errcode = '22023', message = 'Invalid order status';
  end if;
  if p_next_status = 'CONFIRMED' then
    return public.confirm_order(p_order_id);
  end if;

  select * into order_row from public.orders where id = p_order_id for update;
  if order_row.id is null or not public.is_store_member(order_row.store_id) then
    raise exception using errcode = '42501', message = 'Order does not belong to your store';
  end if;
  if p_next_status = order_row.status then return order_row.status; end if;
  if not (
    (order_row.status = 'NEW' and p_next_status = 'CANCELLED')
    or (order_row.status = 'CONFIRMED' and p_next_status in ('PROCESSING', 'CANCELLED'))
    or (order_row.status = 'PROCESSING' and p_next_status = 'COMPLETED')
  ) then
    raise exception using errcode = '42501', message = 'That order status transition is not allowed';
  end if;

  if p_next_status = 'CANCELLED' and order_row.status in ('CONFIRMED', 'PROCESSING') then
    for variant_id_value in
      select distinct ic.variant_id
      from public.inventory_changes ic
      where ic.order_id = p_order_id and ic.delta < 0
      order by ic.variant_id
    loop
      select v.id, v.stock, v.product_id
      into variant_row
      from public.product_variants v
      join public.products p on p.id = v.product_id
      where v.id = variant_id_value and p.store_id = order_row.store_id
      for update of v;
      if not found then
        raise exception using errcode = '22023', message = 'A confirmed variant is no longer available for stock restoration';
      end if;
      select coalesce(sum(-ic.delta), 0)::int into restore_quantity
      from public.inventory_changes ic
      where ic.order_id = p_order_id and ic.variant_id = variant_id_value and ic.delta < 0;
      if restore_quantity <= 0 then continue; end if;
      after_stock := variant_row.stock + restore_quantity;
      if after_stock > 1000000000 then
        raise exception using errcode = '22023', message = 'Inventory would exceed its safe maximum';
      end if;
      perform set_config('beevo.allow_inventory_adjustment', 'true', true);
      update public.product_variants set stock = after_stock where id = variant_row.id;
      insert into public.inventory_changes(
        store_id, product_id, variant_id, order_id, delta, stock_before,
        stock_after, reason, actor_id
      ) values (
        order_row.store_id, variant_row.product_id, variant_row.id, p_order_id,
        restore_quantity, variant_row.stock, after_stock,
        'Seller cancelled order ' || coalesce(order_row.public_reference, order_row.id::text), caller_id
      );
    end loop;
  end if;

  update public.orders set status = p_next_status where id = p_order_id;
  insert into public.order_events(order_id, event_type, payload, actor_id)
  values (p_order_id, 'STATUS_CHANGED', jsonb_build_object('from', order_row.status, 'to', p_next_status), caller_id);
  return p_next_status;
end;
$$;
revoke all on function public.transition_order_status(uuid, text) from public;
grant execute on function public.transition_order_status(uuid, text) to authenticated;

-- Replace the old broad policies. Seller clients can read their tenant rows;
-- all order/customer/event writes stay in controlled server-side RPCs.
drop policy if exists customers_member_all on public.customers;
drop policy if exists orders_member_all on public.orders;
drop policy if exists order_items_member_all on public.order_items;
drop policy if exists order_events_member_all on public.order_events;
drop policy if exists customers_member_select_phase4 on public.customers;
drop policy if exists orders_member_select_phase4 on public.orders;
drop policy if exists order_items_member_select_phase4 on public.order_items;
drop policy if exists order_events_member_select_phase4 on public.order_events;
create policy customers_member_select_phase4 on public.customers
for select to authenticated using (public.is_store_member(store_id));
create policy orders_member_select_phase4 on public.orders
for select to authenticated using (public.is_store_member(store_id));
create policy order_items_member_select_phase4 on public.order_items
for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_id and public.is_store_member(o.store_id))
);
create policy order_events_member_select_phase4 on public.order_events
for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_id and public.is_store_member(o.store_id))
);

-- ---------------------------------------------------------------------------
-- Authenticated privileges. RLS remains the tenant boundary.
-- ---------------------------------------------------------------------------

grant usage on schema public to authenticated;
grant select on table
  public.orders,
  public.order_items,
  public.products,
  public.analytics_events,
  public.stores,
  public.categories,
  public.customers,
  public.order_events,
  public.product_options,
  public.product_option_values,
  public.product_variants,
  public.variant_option_values,
  public.product_attributes,
  public.product_input_fields,
  public.product_images,
  public.digital_assets,
  public.inventory_changes,
  public.storefront_settings,
  public.store_slug_history,
  public.store_coupons,
  public.coupon_redemptions,
  public.seller_payment_records
  to authenticated;
grant insert, update on table
  public.categories,
  public.products,
  public.product_options,
  public.product_option_values,
  public.product_attributes,
  public.product_input_fields,
  public.product_images,
  public.digital_assets,
  public.store_coupons
  to authenticated;
grant delete on table public.product_images to authenticated;
grant insert on table public.seller_payment_records to authenticated;
grant update on table public.storefront_settings to authenticated;

grant execute on function public.transition_order_status(uuid, text) to authenticated;

notify pgrst, 'reload schema';
