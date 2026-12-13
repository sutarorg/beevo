-- BEEVO Phase 4 — public checkout, immutable orders and seller confirmation
-- Apply after 001_initial_schema.sql, 002_phase2_auth_onboarding_rls.sql and
-- 003_phase3_product_management.sql.
--
-- Guest checkout creates an order snapshot but never reserves or decrements
-- stock. Only an authenticated store member can confirm an order; that RPC
-- locks variants, decrements tracked inventory and writes inventory history in
-- the same transaction.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Order/customer shape and historical compatibility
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

-- Phase 1 used lower-case names and "fulfilled". Preserve existing records,
-- then make the Phase 4 lifecycle explicit and immutable through RPCs.
update public.orders set status = case status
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

update public.orders
set public_reference = 'LEGACY-' || upper(substr(replace(id::text, '-', ''), 1, 12))
where public_reference is null or trim(public_reference) = '';

update public.orders o
set subtotal_paise = o.total_paise
where o.subtotal_paise = 0 and o.total_paise <> 0;

-- Old rows do not have a public confirmation token. They stay seller-visible,
-- but cannot be exposed through the token-protected public confirmation RPC.
update public.orders o
set fulfilment_type = 'physical'
where o.fulfilment_type is null or o.fulfilment_type not in ('physical', 'digital', 'mixed');

update public.orders o
set seller_name_snapshot = s.name,
    seller_whatsapp_snapshot = s.whatsapp_number
from public.stores s
where o.store_id = s.id and (o.seller_name_snapshot is null or o.seller_whatsapp_snapshot is null);

alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders drop constraint if exists orders_fulfilment_type_check;
alter table public.orders add constraint orders_phase4_status_check
  check (status in ('NEW', 'CONFIRMED', 'PROCESSING', 'COMPLETED', 'CANCELLED'));
alter table public.orders add constraint orders_phase4_fulfilment_type_check
  check (fulfilment_type in ('physical', 'digital', 'mixed'));
alter table public.orders add constraint orders_phase4_amount_check
  check (subtotal_paise between 0 and 2000000000 and total_paise between 0 and 2000000000);
alter table public.orders add constraint orders_phase4_reference_check
  check (length(public_reference) between 8 and 80);

create unique index if not exists orders_store_public_reference_unique
  on public.orders(store_id, public_reference);
create unique index if not exists orders_store_idempotency_unique
  on public.orders(store_id, idempotency_key)
  where idempotency_key is not null;
create index if not exists orders_store_status_created
  on public.orders(store_id, status, created_at desc);
create index if not exists orders_store_customer_phone
  on public.orders(store_id, customer_phone_snapshot);

alter table public.order_items
  add column if not exists line_total_paise int,
  add column if not exists custom_inputs_snapshot jsonb not null default '{}'::jsonb;

update public.order_items
set line_total_paise = quantity * unit_price_paise
where line_total_paise is null;
alter table public.order_items alter column line_total_paise set not null;

alter table public.order_items add constraint order_items_phase4_amount_check
  check (unit_price_paise between 0 and 2000000000 and line_total_paise between 0 and 2000000000);

alter table public.order_events
  add column if not exists actor_id uuid references auth.users(id) on delete set null;
create index if not exists order_events_order_created on public.order_events(order_id, created_at, id);

alter table public.inventory_changes
  add column if not exists order_id uuid references public.orders(id) on delete set null;
create index if not exists inventory_changes_order on public.inventory_changes(order_id, created_at desc);

-- The stock history and snapshots are audit data. Product edits must never
-- rewrite them, and direct client inserts/updates are removed below.
create or replace function public.protect_phase4_order_item_snapshots()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' and (
    new.product_name_snapshot is null or new.product_slug_snapshot is null
    or new.product_type_snapshot is null or new.unit_price_paise is null
    or new.line_total_paise is null or new.option_values_snapshot is null
    or jsonb_typeof(new.option_values_snapshot) <> 'array'
    or new.custom_inputs_snapshot is null or jsonb_typeof(new.custom_inputs_snapshot) <> 'object'
  ) then
    raise exception using errcode = '22023', message = 'Order item snapshots are required';
  end if;
  if tg_op = 'UPDATE' and (
    new.id <> old.id
    or new.order_id <> old.order_id
    or new.product_id is distinct from old.product_id
    or new.variant_id is distinct from old.variant_id
    or new.quantity <> old.quantity
    or new.unit_price_paise <> old.unit_price_paise
    or new.line_total_paise <> old.line_total_paise
    or new.product_name_snapshot is distinct from old.product_name_snapshot
    or new.product_slug_snapshot is distinct from old.product_slug_snapshot
    or new.product_type_snapshot is distinct from old.product_type_snapshot
    or new.variant_sku_snapshot is distinct from old.variant_sku_snapshot
    or new.option_values_snapshot is distinct from old.option_values_snapshot
    or new.custom_inputs_snapshot is distinct from old.custom_inputs_snapshot
  ) then
    raise exception using errcode = '42501', message = 'Order item snapshots are immutable';
  end if;
  return new;
end;
$$;
drop trigger if exists order_items_phase4_immutable on public.order_items;
create trigger order_items_phase4_immutable
before insert or update on public.order_items
for each row execute function public.protect_phase4_order_item_snapshots();

create or replace function public.protect_phase4_order_events()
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
drop trigger if exists order_events_phase4_immutable on public.order_events;
create trigger order_events_phase4_immutable
before update or delete on public.order_events
for each row execute function public.protect_phase4_order_events();

create or replace function public.protect_phase4_inventory_history()
returns trigger
language plpgsql
as $$
begin
  if tg_op <> 'INSERT' then
    raise exception using errcode = '42501', message = 'Inventory history is immutable';
  end if;
  return new;
end;
$$;
drop trigger if exists inventory_changes_phase4_immutable on public.inventory_changes;
create trigger inventory_changes_phase4_immutable
before update or delete on public.inventory_changes
for each row execute function public.protect_phase4_inventory_history();

create or replace function public.set_phase4_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists customers_phase4_updated_at on public.customers;
create trigger customers_phase4_updated_at before update on public.customers
for each row execute function public.set_phase4_updated_at();
drop trigger if exists orders_phase4_updated_at on public.orders;
create trigger orders_phase4_updated_at before update on public.orders
for each row execute function public.set_phase4_updated_at();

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
    or new.currency is distinct from old.currency
    or new.created_at is distinct from old.created_at
    or (new.whatsapp_message is distinct from old.whatsapp_message and old.whatsapp_message is not null)
  ) then
    raise exception using errcode = '42501', message = 'Order snapshots are immutable';
  end if;
  return new;
end;
$$;
drop trigger if exists orders_phase4_snapshot_immutable on public.orders;
create trigger orders_phase4_snapshot_immutable
before insert or update on public.orders
for each row execute function public.protect_phase4_order_snapshots();

-- Phase 3's public helper predates the archived_at column being used as a
-- second soft-delete guard. Keep both the RPC readers and direct public RLS
-- reads from exposing a product that has been archived by a seller update.
create or replace function public.is_public_product(target_product_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.products p
    where p.id = target_product_id
      and p.publication_status = 'published'
      and p.is_active = true
      and p.archived_at is null
      and p.available = true
      and public.is_public_store(p.store_id)
      and exists (
        select 1 from public.product_variants v
        where v.product_id = p.id
          and v.is_active = true
          and v.available = true
          and (p.inventory_tracking = false or v.stock > 0)
      )
  );
$$;
revoke all on function public.is_public_product(uuid) from public;
grant execute on function public.is_public_product(uuid) to anon, authenticated;

drop policy if exists categories_public_select_phase3 on public.categories;
create policy categories_public_select_phase4 on public.categories
for select to anon, authenticated
using (publication_status = 'published' and archived_at is null and public.is_public_store(store_id));

-- A state-only public result distinguishes routing outcomes without returning
-- seller profiles, subscription details or suspension reasons.
create or replace function public.get_public_store_state(p_store_slug text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when s.id is null then 'not_found'
    when s.lifecycle_status = 'suspended' then 'suspended'
    when s.lifecycle_status = 'paused' then 'paused'
    when s.lifecycle_status = 'unpublished' then 'unpublished'
    when s.lifecycle_status = 'setup_incomplete' then 'setup_incomplete'
    when s.lifecycle_status = 'subscription_expired' then 'subscription_expired'
    when s.lifecycle_status = 'published' and not s.is_published then 'unpublished'
    when s.lifecycle_status = 'published' and s.is_published and exists (
      select 1 from public.store_subscriptions ss
      where ss.store_id = s.id and ss.status = 'active' and ss.current_period_end > now()
    ) then 'published'
    else 'subscription_expired'
  end
  from (select 1) anchor
  left join (select * from public.stores where lower(slug) = lower(trim(p_store_slug)) limit 1) s on true;
$$;
revoke all on function public.get_public_store_state(text) from public;
grant execute on function public.get_public_store_state(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Public analytics: allow-listed, non-PII and rate-limited
-- ---------------------------------------------------------------------------

create table if not exists public.analytics_rate_limits (
  store_id uuid not null references public.stores(id) on delete cascade,
  visitor_key text not null,
  bucket_date date not null default current_date,
  event_count int not null default 0 check (event_count between 0 and 200),
  updated_at timestamptz not null default now(),
  primary key (store_id, visitor_key, bucket_date)
);
alter table public.analytics_rate_limits enable row level security;
create index if not exists analytics_events_store_type_created
  on public.analytics_events(store_id, event_type, created_at desc);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'analytics_event_type_phase4_check' and conrelid = 'public.analytics_events'::regclass) then
    alter table public.analytics_events add constraint analytics_event_type_phase4_check
      check (event_type in ('store_view', 'product_view', 'add_to_cart', 'checkout_started', 'order_created', 'whatsapp_opened'));
  end if;
end $$;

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

  -- Only small, non-identifying catalogue context is retained. Names,
  -- addresses, numbers, emails and arbitrary JSON never reach analytics.
  if p_metadata ? 'product_slug' and jsonb_typeof(p_metadata -> 'product_slug') = 'string'
     and length(p_metadata ->> 'product_slug') between 1 and 80
     and (p_metadata ->> 'product_slug') ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    safe_metadata := jsonb_build_object('product_slug', p_metadata ->> 'product_slug');
  end if;

  insert into public.analytics_rate_limits as rate_limit(store_id, visitor_key, bucket_date, event_count)
  values (target_store, p_visitor_key, current_date, 1)
  on conflict (store_id, visitor_key, bucket_date) do update
    set event_count = least(rate_limit.event_count + 1, 101),
        updated_at = now()
  returning event_count into current_count;

  if current_count > 100 then
    return false;
  end if;

  insert into public.analytics_events(store_id, event_type, payload)
  values (target_store, p_event_type, safe_metadata);
  return true;
end;
$$;
revoke all on function public.record_public_analytics_event(text, text, text, jsonb) from public;
grant execute on function public.record_public_analytics_event(text, text, text, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Shared order helpers
-- ---------------------------------------------------------------------------

create or replace function public.build_order_whatsapp_message(p_order_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  order_row public.orders;
  store_name text;
  item_lines text;
  message text;
begin
  select * into order_row from public.orders where id = p_order_id;
  if order_row.id is null then return null; end if;
  store_name := coalesce(order_row.seller_name_snapshot, (select name from public.stores where id = order_row.store_id));
  select string_agg(
    format('%s × %s%s — ₹%s', oi.quantity, oi.product_name_snapshot,
      case
        when oi.variant_sku_snapshot is not null and oi.variant_sku_snapshot <> '' then format(' (%s)', oi.variant_sku_snapshot)
        when jsonb_typeof(oi.option_values_snapshot) = 'array' and jsonb_array_length(oi.option_values_snapshot) > 0 then
          ' (' || (select string_agg(coalesce(option_item.item ->> 'value', ''), ', ') from jsonb_array_elements(oi.option_values_snapshot) as option_item(item)) || ')'
        else ''
      end,
      to_char(oi.line_total_paise / 100.0, 'FM9999999990.00')), E'\n'
    order by oi.id
  ) into item_lines
  from public.order_items oi where oi.order_id = p_order_id;

  message := format(
    'Hello, I would like to place an order with %s.%s\n\nOrder reference: %s\n%s\n\nTotal: ₹%s\n\nPlease confirm availability and next steps. Opening WhatsApp does not confirm this order.',
    coalesce(store_name, 'this store'),
    case when order_row.customer_name_snapshot is null then '' else format(' My name is %s.', order_row.customer_name_snapshot) end,
    order_row.public_reference,
    coalesce(item_lines, 'Items unavailable'),
    to_char(order_row.total_paise / 100.0, 'FM9999999990.00')
  );
  return message;
end;
$$;

-- Do not grant the helper directly. It is called by the controlled RPCs.
revoke all on function public.build_order_whatsapp_message(uuid) from public;

-- ---------------------------------------------------------------------------
-- Guest order creation: one atomic server/database operation
-- ---------------------------------------------------------------------------

create or replace function public.create_guest_order(
  p_store_slug text,
  p_items jsonb,
  p_customer jsonb,
  p_idempotency_key text
)
returns table (
  order_id uuid,
  public_reference text,
  confirmation_token text,
  status text,
  subtotal_paise int,
  total_paise int,
  fulfilment_type text,
  whatsapp_phone text,
  whatsapp_message text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  store_row public.stores;
  existing_order public.orders;
  order_row public.orders;
  item_row jsonb;
  quantity_value int;
  product_id_value uuid;
  variant_id_value uuid;
  selected_ids uuid[];
  selected_count int;
  selected_option_count int;
  option_count int;
  expected_variant_options int;
  product_type_value text;
  product_slug_value text;
  product_name_value text;
  variant_sku_value text;
  price_value int;
  product_available boolean;
  product_active boolean;
  variant_available boolean;
  variant_active boolean;
  product_publication text;
  option_snapshot jsonb;
  custom_inputs jsonb;
  customer_name_value text;
  customer_phone_value text;
  customer_email_value text;
  customer_notes_value text;
  delivery_address_value jsonb;
  has_digital boolean := false;
  has_physical boolean := false;
  computed_fulfilment text;
  subtotal_value bigint := 0;
  line_total_value bigint;
  quantity_by_variant jsonb := '{}'::jsonb;
  variant_key text;
  locked_variant record;
  field_row record;
  supplied_value text;
  public_reference_value text;
  confirmation_token_value text;
  fingerprint_value text;
  customer_id_value uuid;
  message_value text;
begin
  if p_store_slug is null or length(trim(p_store_slug)) not between 1 and 80 then
    raise exception using errcode = '22023', message = 'Invalid store URL';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 50 then
    raise exception using errcode = '22023', message = 'Add at least one item and no more than 50 items';
  end if;
  if p_customer is null or jsonb_typeof(p_customer) <> 'object' then
    raise exception using errcode = '22023', message = 'Customer details are required';
  end if;
  if p_idempotency_key is null or length(trim(p_idempotency_key)) not between 16 and 128 or p_idempotency_key !~ '^[A-Za-z0-9._:-]+$' then
    raise exception using errcode = '22023', message = 'Invalid checkout request key';
  end if;

  select * into store_row from public.stores where lower(slug) = lower(trim(p_store_slug)) for update;
  if store_row.id is null or not public.is_public_store(store_row.id) then
    raise exception using errcode = '42501', message = 'This store is not available for orders';
  end if;

  fingerprint_value := encode(digest(convert_to(p_items::text || '|' || p_customer::text, 'UTF8'), 'sha256'), 'hex');
  select * into existing_order
  from public.orders
  where store_id = store_row.id and idempotency_key = trim(p_idempotency_key)
  limit 1;
  if existing_order.id is not null then
    if existing_order.request_fingerprint is distinct from fingerprint_value then
      raise exception using errcode = '23505', message = 'This checkout key was already used for different details';
    end if;
    return query select existing_order.id, existing_order.public_reference,
      existing_order.confirmation_token, existing_order.status,
      existing_order.subtotal_paise, existing_order.total_paise,
      existing_order.fulfilment_type, existing_order.seller_whatsapp_snapshot,
      existing_order.whatsapp_message;
    return;
  end if;

  customer_name_value := nullif(trim(p_customer ->> 'name'), '');
  if customer_name_value is null or length(customer_name_value) not between 2 and 120 then
    raise exception using errcode = '22023', message = 'Enter your name';
  end if;
  customer_phone_value := regexp_replace(coalesce(p_customer ->> 'whatsappNumber', ''), '[^0-9+]', '', 'g');
  if left(customer_phone_value, 1) = '0' and length(customer_phone_value) = 11 then
    customer_phone_value := '+91' || right(customer_phone_value, 10);
  elsif left(customer_phone_value, 2) = '91' and length(customer_phone_value) = 12 then
    customer_phone_value := '+' || customer_phone_value;
  elsif length(customer_phone_value) = 10 and customer_phone_value ~ '^[6-9][0-9]{9}$' then
    customer_phone_value := '+91' || customer_phone_value;
  end if;
  if customer_phone_value !~ '^\+91[6-9][0-9]{9}$' then
    raise exception using errcode = '22023', message = 'Enter a valid Indian WhatsApp number';
  end if;
  customer_email_value := nullif(lower(trim(p_customer ->> 'email')), '');
  if customer_email_value is not null and (length(customer_email_value) > 254 or customer_email_value !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then
    raise exception using errcode = '22023', message = 'Enter a valid email address';
  end if;
  customer_notes_value := nullif(trim(p_customer ->> 'notes'), '');
  if customer_notes_value is not null and length(customer_notes_value) > 1000 then
    raise exception using errcode = '22023', message = 'Notes are too long';
  end if;
  delivery_address_value := nullif(p_customer -> 'deliveryAddress', 'null'::jsonb);
  if delivery_address_value is not null and jsonb_typeof(delivery_address_value) <> 'object' then
    raise exception using errcode = '22023', message = 'Enter a valid delivery address';
  end if;

  -- Validate the catalogue references and purchase options before any insert.
  -- The same checks are repeated after deterministic row locks below so prices
  -- and inventory are read immediately before the snapshots are written.
  for item_row in select value from jsonb_array_elements(p_items)
  loop
    if jsonb_typeof(item_row) <> 'object' then
      raise exception using errcode = '22023', message = 'Invalid cart item';
    end if;
    begin
      product_id_value := (item_row ->> 'productId')::uuid;
      variant_id_value := (item_row ->> 'variantId')::uuid;
      quantity_value := (item_row ->> 'quantity')::int;
    exception when invalid_text_representation then
      raise exception using errcode = '22023', message = 'Invalid product, variant or quantity';
    end;
    if quantity_value is null or quantity_value < 1 or quantity_value > 1000 then
      raise exception using errcode = '22023', message = 'Quantity must be between 1 and 1000';
    end if;
    select p.product_type, p.slug, p.name, p.publication_status, p.available,
      p.is_active, v.price_paise, v.available, v.sku, v.is_active
    into product_type_value, product_slug_value, product_name_value,
      product_publication, product_available, product_active, price_value,
      variant_available, variant_sku_value, variant_active
    from public.products p join public.product_variants v on v.product_id = p.id
    where p.id = product_id_value and v.id = variant_id_value and p.store_id = store_row.id and p.archived_at is null;
    if product_name_value is null or product_publication <> 'published' or not product_active or not product_available or not variant_available or not variant_active then
      raise exception using errcode = '22023', message = 'One of the selected products is no longer available';
    end if;

    if item_row ? 'optionValueIds' and jsonb_typeof(item_row -> 'optionValueIds') <> 'array' then
      raise exception using errcode = '22023', message = 'Invalid product options';
    end if;
    selected_ids := coalesce((select array_agg(value::uuid order by value::text) from jsonb_array_elements_text(coalesce(item_row -> 'optionValueIds', '[]'::jsonb))), '{}'::uuid[]);
    selected_count := coalesce(array_length(selected_ids, 1), 0);
    select count(*) into option_count from public.product_options where product_id = product_id_value and is_active;
    select count(distinct po.id) into expected_variant_options
      from public.variant_option_values vov
      join public.product_option_values pov on pov.id = vov.option_value_id
      join public.product_options po on po.id = pov.option_id
      where vov.variant_id = variant_id_value and pov.is_active and po.is_active and po.product_id = product_id_value;
    select count(distinct po.id) into selected_option_count
      from unnest(selected_ids) as selected(value_id)
      join public.product_option_values pov on pov.id = selected.value_id
      join public.product_options po on po.id = pov.option_id
      where pov.is_active and po.is_active and po.product_id = product_id_value;
    if selected_count <> option_count or expected_variant_options <> option_count
      or selected_option_count <> selected_count or exists (
        select 1 from unnest(selected_ids) as selected(selected_id)
        where not exists (
          select 1
          from public.variant_option_values x
          join public.product_option_values pov on pov.id = x.option_value_id
          join public.product_options po on po.id = pov.option_id
          where x.variant_id = variant_id_value
            and x.option_value_id = selected.selected_id
            and pov.is_active and po.is_active and po.product_id = product_id_value
        )
      ) then
      raise exception using errcode = '22023', message = 'Choose a valid option combination';
    end if;
    if selected_count <> (select count(distinct selected.value_id) from unnest(selected_ids) as selected(value_id)) then
      raise exception using errcode = '22023', message = 'Duplicate product options are not valid';
    end if;

    custom_inputs := coalesce(item_row -> 'customInputs', '{}'::jsonb);
    if jsonb_typeof(custom_inputs) <> 'object' then
      raise exception using errcode = '22023', message = 'Invalid custom product inputs';
    end if;
    if exists (
      select 1 from jsonb_object_keys(custom_inputs) as supplied(supplied_key)
      where not exists (
        select 1 from public.product_input_fields f
        where f.product_id = product_id_value and f.is_active and f.name = supplied.supplied_key
      )
    ) then
      raise exception using errcode = '22023', message = 'One of the custom product inputs is not valid';
    end if;
    for field_row in select * from public.product_input_fields where product_id = product_id_value and is_active order by sort_order, id
    loop
      if field_row.is_required and not (custom_inputs ? field_row.name) then
        raise exception using errcode = '22023', message = format('%s is required', field_row.name);
      end if;
      if custom_inputs ? field_row.name then
        if jsonb_typeof(custom_inputs -> field_row.name) <> 'string' then
          raise exception using errcode = '22023', message = format('Enter a valid value for %s', field_row.name);
        end if;
        supplied_value := nullif(trim(custom_inputs ->> field_row.name), '');
        if supplied_value is null then
          if field_row.is_required then
            raise exception using errcode = '22023', message = format('Enter a valid value for %s', field_row.name);
          end if;
          custom_inputs := custom_inputs - field_row.name;
        else
          if length(supplied_value) > 1000 then
            raise exception using errcode = '22023', message = format('Enter a valid value for %s', field_row.name);
          end if;
          if field_row.field_type = 'number' and supplied_value !~ '^[0-9]+(?:\.[0-9]+)?$' then
            raise exception using errcode = '22023', message = format('Enter a number for %s', field_row.name);
          end if;
          if field_row.field_type = 'select' and not exists (
            select 1 from jsonb_array_elements_text(field_row.options) as option(option_value) where option.option_value = supplied_value
          ) then
            raise exception using errcode = '22023', message = format('Choose a valid value for %s', field_row.name);
          end if;
          custom_inputs := jsonb_set(custom_inputs, array[field_row.name], to_jsonb(supplied_value), true);
        end if;
      end if;
    end loop;

    quantity_by_variant := jsonb_set(
      quantity_by_variant,
      array[variant_id_value::text],
      to_jsonb(coalesce((quantity_by_variant ->> variant_id_value::text)::int, 0) + quantity_value),
      true
    );
    if product_type_value in ('physical', 'hybrid') then has_physical := true; end if;
    if product_type_value = 'digital' then has_digital := true; end if;
  end loop;

  if has_physical then
    if delivery_address_value is null
      or length(trim(coalesce(delivery_address_value ->> 'line1', ''))) not between 3 and 200
      or length(trim(coalesce(delivery_address_value ->> 'line2', ''))) > 200
      or length(trim(coalesce(delivery_address_value ->> 'city', ''))) not between 2 and 80
      or length(trim(coalesce(delivery_address_value ->> 'state', ''))) not between 2 and 80
      or length(trim(coalesce(delivery_address_value ->> 'landmark', ''))) > 120
      or coalesce(delivery_address_value ->> 'postalCode', '') !~ '^[0-9]{6}$' then
      raise exception using errcode = '22023', message = 'A complete delivery address is required for physical products';
    end if;
    if exists (
      select 1 from jsonb_object_keys(delivery_address_value) as address(key)
      where address.key not in ('line1', 'line2', 'city', 'state', 'postalCode', 'landmark')
    ) then
      raise exception using errcode = '22023', message = 'Delivery address contains an unsupported field';
    end if;
    delivery_address_value := jsonb_strip_nulls(jsonb_build_object(
      'line1', trim(delivery_address_value ->> 'line1'),
      'line2', nullif(trim(delivery_address_value ->> 'line2'), ''),
      'city', trim(delivery_address_value ->> 'city'),
      'state', trim(delivery_address_value ->> 'state'),
      'postalCode', delivery_address_value ->> 'postalCode',
      'landmark', nullif(trim(delivery_address_value ->> 'landmark'), '')
    ));
  elsif delivery_address_value is not null then
    raise exception using errcode = '22023', message = 'Digital-only orders do not need a delivery address';
  end if;
  computed_fulfilment := case when has_physical and has_digital then 'mixed' when has_physical then 'physical' else 'digital' end;

  -- Lock every selected variant in UUID order. No stock is changed here.
  for variant_key in select key from jsonb_each(quantity_by_variant) order by key
  loop
    select v.id, v.stock, v.available, p.inventory_tracking into locked_variant
    from public.product_variants v join public.products p on p.id = v.product_id
    where v.id = variant_key::uuid and p.store_id = store_row.id
    for update of p, v;
    if not found then
      raise exception using errcode = '22023', message = 'One of the selected variants is no longer available';
    end if;
    if locked_variant.inventory_tracking and locked_variant.stock < (quantity_by_variant ->> variant_key)::int then
      raise exception using errcode = '22023', message = 'One of the selected products has insufficient inventory';
    end if;
  end loop;

  -- Re-read prices, sellability and snapshots while the variant locks are held.
  for item_row in select value from jsonb_array_elements(p_items)
  loop
    product_id_value := (item_row ->> 'productId')::uuid;
    variant_id_value := (item_row ->> 'variantId')::uuid;
    quantity_value := (item_row ->> 'quantity')::int;
    select p.product_type, p.slug, p.name, p.publication_status, p.available,
      p.is_active, v.price_paise, v.available, v.is_active, v.sku
    into product_type_value, product_slug_value, product_name_value,
      product_publication, product_available, product_active, price_value,
      variant_available, variant_active, variant_sku_value
    from public.products p join public.product_variants v on v.product_id = p.id
    where p.id = product_id_value and v.id = variant_id_value and p.store_id = store_row.id and p.archived_at is null;
    if product_publication <> 'published' or not product_active or not product_available or not variant_available or not variant_active then
      raise exception using errcode = '22023', message = 'One of the selected products is no longer available';
    end if;
    line_total_value := price_value::bigint * quantity_value::bigint;
    subtotal_value := subtotal_value + line_total_value;
    if subtotal_value > 2000000000 then
      raise exception using errcode = '22023', message = 'Order total is above the allowed maximum';
    end if;
  end loop;

  select id into customer_id_value from public.customers
  where store_id = store_row.id and phone = customer_phone_value
  order by created_at asc limit 1 for update;
  if customer_id_value is null then
    insert into public.customers(store_id, name, phone, email, notes, address, delivery_address)
    values (store_row.id, customer_name_value, customer_phone_value, customer_email_value,
      customer_notes_value, case when delivery_address_value is null then null else delivery_address_value::text end,
      delivery_address_value)
    returning id into customer_id_value;
  else
    update public.customers set name = customer_name_value, email = customer_email_value,
      notes = customer_notes_value, address = case when delivery_address_value is null then address else delivery_address_value::text end,
      delivery_address = coalesce(delivery_address_value, delivery_address)
    where id = customer_id_value;
  end if;

  public_reference_value := 'BV-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  confirmation_token_value := encode(gen_random_bytes(24), 'hex');
  insert into public.orders(
    store_id, customer_id, status, total_paise, subtotal_paise, currency,
    public_reference, idempotency_key, request_fingerprint,
    confirmation_token, confirmation_token_hash,
    seller_name_snapshot, seller_whatsapp_snapshot,
    customer_name_snapshot, customer_phone_snapshot, customer_email_snapshot,
    customer_notes_snapshot, delivery_address_snapshot, fulfilment_type
  ) values (
    store_row.id, customer_id_value, 'NEW', subtotal_value::int, subtotal_value::int, 'INR',
    public_reference_value, trim(p_idempotency_key), fingerprint_value,
    confirmation_token_value, digest(confirmation_token_value, 'sha256'),
    store_row.name, store_row.whatsapp_number,
    customer_name_value, customer_phone_value, customer_email_value,
    customer_notes_value, delivery_address_value, computed_fulfilment
  ) returning * into order_row;

  for item_row in select value from jsonb_array_elements(p_items)
  loop
    product_id_value := (item_row ->> 'productId')::uuid;
    variant_id_value := (item_row ->> 'variantId')::uuid;
    quantity_value := (item_row ->> 'quantity')::int;
    selected_ids := coalesce((select array_agg(value::uuid order by value::text) from jsonb_array_elements_text(coalesce(item_row -> 'optionValueIds', '[]'::jsonb))), '{}');
    custom_inputs := coalesce(item_row -> 'customInputs', '{}'::jsonb);
    select p.product_type, p.slug, p.name, v.price_paise, v.sku into product_type_value, product_slug_value, product_name_value, price_value, variant_sku_value
    from public.products p join public.product_variants v on v.product_id = p.id
    where p.id = product_id_value and v.id = variant_id_value and p.store_id = store_row.id and p.archived_at is null;
    select coalesce(jsonb_agg(jsonb_build_object('name', po.name, 'value', pov.value) order by po.sort_order, po.id), '[]'::jsonb)
      into option_snapshot
    from public.variant_option_values vov
      join public.product_option_values pov on pov.id = vov.option_value_id
      join public.product_options po on po.id = pov.option_id
    where vov.variant_id = variant_id_value and pov.id = any(selected_ids);
    line_total_value := price_value::bigint * quantity_value::bigint;
    insert into public.order_items(
      order_id, product_id, variant_id, quantity, unit_price_paise, line_total_paise,
      product_name_snapshot, product_slug_snapshot, product_type_snapshot,
      variant_sku_snapshot, option_values_snapshot, custom_inputs_snapshot
    ) values (
      order_row.id, product_id_value, variant_id_value, quantity_value, price_value,
      line_total_value::int, product_name_value, product_slug_value, product_type_value,
      variant_sku_value, coalesce(option_snapshot, '[]'::jsonb), custom_inputs
    );
  end loop;

  message_value := public.build_order_whatsapp_message(order_row.id);
  update public.orders set whatsapp_message = message_value where id = order_row.id;
  insert into public.order_events(order_id, event_type, payload)
  values (order_row.id, 'ORDER_CREATED', jsonb_build_object('status', 'NEW', 'source', 'guest_checkout'));
  insert into public.analytics_events(store_id, event_type, payload)
  values (store_row.id, 'order_created', jsonb_build_object('fulfilment_type', computed_fulfilment));

  return query select order_row.id, order_row.public_reference, confirmation_token_value,
    'NEW', subtotal_value::int, subtotal_value::int, computed_fulfilment,
    order_row.seller_whatsapp_snapshot, message_value;
exception
  when unique_violation then
    -- A concurrent request with the same key is retried by the route using the
    -- stored idempotent result; other unique conflicts remain safe failures.
    select * into existing_order from public.orders
    where store_id = store_row.id and idempotency_key = trim(p_idempotency_key)
    order by created_at desc limit 1;
    if existing_order.id is not null and existing_order.request_fingerprint = fingerprint_value then
      return query select existing_order.id, existing_order.public_reference,
        existing_order.confirmation_token, existing_order.status,
        existing_order.subtotal_paise, existing_order.total_paise,
        existing_order.fulfilment_type, existing_order.seller_whatsapp_snapshot,
        existing_order.whatsapp_message;
      return;
    end if;
    raise;
end;
$$;
revoke all on function public.create_guest_order(text, jsonb, jsonb, text) from public;
grant execute on function public.create_guest_order(text, jsonb, jsonb, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Safe public confirmation: opaque token required, no customer PII returned
-- ---------------------------------------------------------------------------

create or replace function public.get_public_order_confirmation(
  p_store_slug text,
  p_public_reference text,
  p_confirmation_token text
)
returns table (
  store_name text,
  public_reference text,
  status text,
  subtotal_paise int,
  total_paise int,
  fulfilment_type text,
  currency text,
  created_at timestamptz,
  whatsapp_phone text,
  whatsapp_message text,
  items jsonb
)
language sql
security definer
set search_path = public
as $$
  -- The token authorises a historical snapshot even after a seller pauses the
  -- catalogue; it does not make any current catalogue row public.
  select coalesce(o.seller_name_snapshot, s.name), o.public_reference, o.status, o.subtotal_paise, o.total_paise,
    o.fulfilment_type, o.currency, o.created_at, coalesce(o.seller_whatsapp_snapshot, s.whatsapp_number),
    o.whatsapp_message,
    coalesce((select jsonb_agg(jsonb_build_object(
      'productName', oi.product_name_snapshot,
      'variantSku', oi.variant_sku_snapshot,
      'optionValues', oi.option_values_snapshot,
      'quantity', oi.quantity,
      'unitPricePaise', oi.unit_price_paise,
      'lineTotalPaise', oi.line_total_paise
    ) order by oi.id) from public.order_items oi where oi.order_id = o.id), '[]'::jsonb)
  from public.orders o join public.stores s on s.id = o.store_id
  where lower(s.slug) = lower(trim(p_store_slug))
    and o.public_reference = trim(p_public_reference)
    and o.confirmation_token_hash = digest(p_confirmation_token, 'sha256');
$$;
revoke all on function public.get_public_order_confirmation(text, text, text) from public;
grant execute on function public.get_public_order_confirmation(text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Seller-only confirmation and lifecycle transitions
-- ---------------------------------------------------------------------------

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

  -- The order and each tracked variant are locked in a stable order. If any
  -- line cannot be fulfilled, the whole transaction rolls back with no stock
  -- decrement and no partial event.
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
    from public.product_variants v join public.products p on p.id = v.product_id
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
        order_row.store_id, (select product_id from public.product_variants where id = variant_row.id),
        variant_row.id, p_order_id, -item_row.quantity, variant_row.stock,
        after_stock, 'Seller confirmed order ' || order_row.public_reference, caller_id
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

create or replace function public.transition_order_status(p_order_id uuid, p_next_status text)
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

  -- A cancellation after confirmation returns tracked stock atomically. A new
  -- order has not consumed stock, so NEW -> CANCELLED creates no adjustment.
  if p_next_status = 'CANCELLED' and order_row.status in ('CONFIRMED', 'PROCESSING') then
    -- Reverse only the negative inventory history created by this order. The
    -- product's current inventory_tracking flag may have changed since the
    -- seller confirmed it, and must not make a real decrement disappear.
    for variant_id_value in
      select distinct ic.variant_id
      from public.inventory_changes ic
      where ic.order_id = p_order_id and ic.delta < 0
      order by ic.variant_id
    loop
      select v.id, v.stock, v.product_id
      into variant_row
      from public.product_variants v join public.products p on p.id = v.product_id
      where v.id = variant_id_value and p.store_id = order_row.store_id
      for update of v;
      if not found then
        raise exception using errcode = '22023', message = 'A confirmed variant is no longer available for stock restoration';
      end if;
      select coalesce(sum(-ic.delta), 0)::int into restore_quantity
      from public.inventory_changes ic
      where ic.order_id = p_order_id and ic.variant_id = variant_id_value and ic.delta < 0;
      if restore_quantity <= 0 then
        continue;
      end if;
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
        'Seller cancelled order ' || order_row.public_reference, caller_id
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

-- ---------------------------------------------------------------------------
-- RLS: seller reads only; all order writes use the RPCs above
-- ---------------------------------------------------------------------------

-- Phase 2 granted broad member CRUD. Replace it so a browser cannot forge an
-- order, event, customer snapshot or inventory history row.
drop policy if exists customers_member_all on public.customers;
drop policy if exists orders_member_all on public.orders;
drop policy if exists order_items_member_all on public.order_items;
drop policy if exists order_events_member_all on public.order_events;
create policy customers_member_select_phase4 on public.customers
for select to authenticated using (public.is_store_member(store_id));
create policy orders_member_select_phase4 on public.orders
for select to authenticated using (public.is_store_member(store_id));
create policy order_items_member_select_phase4 on public.order_items
for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id and public.is_store_member(o.store_id)));
create policy order_events_member_select_phase4 on public.order_events
for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id and public.is_store_member(o.store_id)));

-- No anonymous policies exist for customer/order/order-item/event tables.
comment on table public.orders is 'Seller-customer orders. Guest creation and seller transitions are controlled by Phase 4 RPCs; separate from BEEVO subscription payments.';
comment on column public.orders.confirmation_token is 'Private retry token; never selected by seller/public client routes except the creation RPC response.';
comment on column public.orders.seller_whatsapp_snapshot is 'Seller contact snapshot used to build the truthful customer-controlled handoff after later catalogue/store edits.';
comment on column public.order_items.option_values_snapshot is 'Immutable customer-visible option snapshot.';
comment on table public.analytics_rate_limits is 'Private abuse-control counters for allow-listed non-PII public funnel events.';
