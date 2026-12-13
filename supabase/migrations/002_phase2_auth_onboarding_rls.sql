-- BEEVO Phase 2 — authentication, onboarding, ownership and RLS
-- Apply after 001_initial_schema.sql in Supabase.
-- This migration is intentionally additive: existing Phase 1 tables and data remain.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Profile, store lifecycle and onboarding state
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists updated_at timestamptz not null default now();

alter table public.stores
  add column if not exists business_name text,
  add column if not exists business_category text,
  add column if not exists contact_person text,
  add column if not exists contact_email text,
  add column if not exists contact_phone text,
  add column if not exists description text,
  add column if not exists logo_path text,
  add column if not exists selected_plan_id text references public.subscription_plans(id),
  add column if not exists lifecycle_status text not null default 'setup_incomplete',
  add column if not exists onboarding_completed_at timestamptz;

-- V1 is one store per authenticated seller. This is a database guarantee,
-- not only a UI rule. The lower-case slug index closes case-folding races.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stores_one_per_owner'
      and conrelid = 'public.stores'::regclass
  ) then
    alter table public.stores add constraint stores_one_per_owner unique (owner_id);
  end if;
end $$;
create unique index if not exists stores_slug_lower_idx on public.stores(lower(slug));

-- Validate existing and future slugs at the database boundary as well as in
-- the application. Reserved-route checks live in is_valid_store_slug below.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stores_slug_format_check'
      and conrelid = 'public.stores'::regclass
  ) then
    alter table public.stores add constraint stores_slug_format_check
      check (
        length(slug) between 3 and 60
        and slug = lower(slug)
        and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
      );
  end if;
end $$;

-- Drafts are tied to auth.users rather than a store so a seller can close a
-- tab, verify later, sign in again, and resume before a store exists.
create table if not exists public.onboarding_drafts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  business_name text,
  business_category text,
  contact_person text,
  store_name text,
  slug text,
  store_description text,
  whatsapp_number text,
  business_contact_email text,
  business_contact_phone text,
  product_type text check (product_type is null or product_type in ('physical','digital','hybrid')),
  product_name text,
  product_description text,
  product_price_paise int check (product_price_paise is null or product_price_paise between 0 and 2000000000),
  selected_plan_id text references public.subscription_plans(id),
  current_step smallint not null default 1 check (current_step between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Helpers: SECURITY DEFINER functions have a fixed search_path and never
-- accept a caller-provided user id. They are used by RLS and RPCs.
-- ---------------------------------------------------------------------------

create or replace function public.is_store_member(target_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.store_members
    where store_id = target_store_id and user_id = (select auth.uid())
  );
$$;

create or replace function public.is_store_owner(target_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.stores
    where id = target_store_id and owner_id = (select auth.uid())
  );
$$;

-- A published flag alone is not enough: an expired subscription must stop
-- public reads even before the Phase 3 expiry job writes its lifecycle state.
create or replace function public.is_public_store(target_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.stores s
    where s.id = target_store_id
      and s.lifecycle_status = 'published'
      and s.is_published = true
      and exists (
        select 1 from public.store_subscriptions ss
        where ss.store_id = s.id and ss.status = 'active' and ss.current_period_end > now()
      )
  );
$$;

revoke all on function public.is_store_member(uuid) from public;
revoke all on function public.is_store_owner(uuid) from public;
revoke all on function public.is_public_store(uuid) from public;
grant execute on function public.is_store_member(uuid) to authenticated;
grant execute on function public.is_store_owner(uuid) to authenticated;
grant execute on function public.is_public_store(uuid) to anon, authenticated;

create or replace function public.is_valid_store_slug(candidate text)
returns boolean
language sql
immutable
as $$
  select candidate is not null
    and length(candidate) between 3 and 60
    and candidate = lower(candidate)
    and candidate ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    and candidate not in (
      'about', 'acceptable-use', 'api', 'auth', 'blog', 'contact',
      'dashboard', 'features', 'forgot-password', 'how-it-works',
      'login', 'onboarding', 'pricing', 'privacy', 'refund-policy',
      'reset-password', 'robots.txt', 's', 'signup', 'store', 'terms',
      'use-cases', 'verify-email'
    );
$$;

-- Keep timestamps server-controlled.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists stores_set_updated_at on public.stores;
create trigger stores_set_updated_at
before update on public.stores
for each row execute function public.set_updated_at();

drop trigger if exists onboarding_drafts_set_updated_at on public.onboarding_drafts;
create trigger onboarding_drafts_set_updated_at
before update on public.onboarding_drafts
for each row execute function public.set_updated_at();

-- Seller updates may edit profile contact fields, but cannot forge the Auth
-- identity/email or change lifecycle directly through a table update.
create or replace function public.protect_profile_identity()
returns trigger
language plpgsql
as $$
begin
  if new.id <> old.id or new.email <> old.email then
    raise exception using errcode = '42501', message = 'Auth identity fields are managed by Supabase Auth';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_identity on public.profiles;
create trigger profiles_protect_identity
before update on public.profiles
for each row execute function public.protect_profile_identity();

create or replace function public.protect_store_lifecycle()
returns trigger
language plpgsql
as $$
begin
  if (new.lifecycle_status <> old.lifecycle_status or new.is_published <> old.is_published)
     and coalesce(current_setting('beevo.allow_lifecycle_transition', true), '') <> 'true' then
    raise exception using errcode = '42501', message = 'Use the lifecycle transition function';
  end if;
  return new;
end;
$$;

drop trigger if exists stores_protect_lifecycle on public.stores;
create trigger stores_protect_lifecycle
before update on public.stores
for each row execute function public.protect_store_lifecycle();

-- A profile is created exactly once by the Auth insert trigger. The upsert
-- makes this safe if an interrupted deployment replays the trigger.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, whatsapp_number)
  values (
    new.id,
    coalesce(new.email, ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'whatsapp_number'), '')
  )
  on conflict (id) do update set
    email = excluded.email,
    full_name = coalesce(public.profiles.full_name, excluded.full_name),
    whatsapp_number = coalesce(public.profiles.whatsapp_number, excluded.whatsapp_number);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Atomic store creation. The caller is always auth.uid(); p_owner_id does
-- not exist by design. The unique owner index handles concurrent requests.
-- ---------------------------------------------------------------------------

create or replace function public.create_store_for_current_user(
  p_business_name text,
  p_business_category text,
  p_contact_person text,
  p_store_name text,
  p_slug text,
  p_description text,
  p_whatsapp_number text,
  p_contact_email text,
  p_contact_phone text,
  p_selected_plan_id text,
  p_first_product jsonb default null
)
returns table (store_id uuid, store_slug text, lifecycle_status text)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_id uuid := (select auth.uid());
  new_store public.stores;
  new_product_id uuid;
  first_product_name text;
  first_product_description text;
  first_product_type text;
  first_product_price_paise int;
begin
  if caller_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  if not public.is_valid_store_slug(p_slug) then
    raise exception using errcode = '22023', message = 'Invalid or reserved store slug';
  end if;

  if p_business_name is null or length(trim(p_business_name)) not between 2 and 120 then
    raise exception using errcode = '22023', message = 'Business name is required';
  end if;
  if p_store_name is null or length(trim(p_store_name)) not between 2 and 120 then
    raise exception using errcode = '22023', message = 'Store name is required';
  end if;
  if p_contact_person is null or length(trim(p_contact_person)) not between 2 and 120 then
    raise exception using errcode = '22023', message = 'Contact person is required';
  end if;
  if p_whatsapp_number is null or length(trim(p_whatsapp_number)) < 10 then
    raise exception using errcode = '22023', message = 'WhatsApp number is required';
  end if;
  if not exists (select 1 from public.subscription_plans where id = p_selected_plan_id) then
    raise exception using errcode = '22023', message = 'Select a valid BEEVO plan';
  end if;
  if exists (select 1 from public.stores where owner_id = caller_id) then
    raise exception using errcode = '23505', message = 'This account already owns a store';
  end if;

  insert into public.stores (
    owner_id, business_name, business_category, contact_person,
    contact_email, contact_phone, name, slug, description,
    whatsapp_number, selected_plan_id, lifecycle_status, is_published,
    onboarding_completed_at
  ) values (
    caller_id, trim(p_business_name), nullif(trim(p_business_category), ''),
    trim(p_contact_person), nullif(trim(p_contact_email), ''),
    nullif(trim(p_contact_phone), ''), trim(p_store_name), lower(trim(p_slug)),
    nullif(trim(p_description), ''), trim(p_whatsapp_number), p_selected_plan_id,
    'unpublished', false, now()
  ) returning * into new_store;

  insert into public.store_members (store_id, user_id, role)
  values (new_store.id, caller_id, 'owner');

  insert into public.storefront_settings (store_id, currency)
  values (new_store.id, 'INR');

  -- A first product is optional. Prices remain integer paise at the database
  -- boundary; the server converts the seller's rupee input before this call.
  if p_first_product is not null and jsonb_typeof(p_first_product) = 'object' then
    first_product_name := nullif(trim(p_first_product ->> 'name'), '');
    if first_product_name is not null then
      first_product_description := nullif(trim(p_first_product ->> 'description'), '');
      first_product_type := coalesce(p_first_product ->> 'product_type', 'physical');
      first_product_price_paise := (p_first_product ->> 'price_paise')::int;
      if first_product_type not in ('physical', 'digital', 'hybrid') then
        raise exception using errcode = '22023', message = 'Invalid product type';
      end if;
      if first_product_price_paise is null or first_product_price_paise < 0 or first_product_price_paise > 2000000000 then
        raise exception using errcode = '22023', message = 'Invalid product price';
      end if;

      insert into public.products (store_id, name, description, is_digital)
      values (new_store.id, first_product_name, first_product_description, first_product_type = 'digital')
      returning id into new_product_id;

      insert into public.product_variants (product_id, price_paise, stock)
      values (new_product_id, first_product_price_paise, 0);
    end if;
  end if;

  return query select new_store.id, new_store.slug, new_store.lifecycle_status;
exception
  when unique_violation then
    raise exception using errcode = '23505', message = 'Store name or ownership is already in use';
end;
$$;

revoke all on function public.create_store_for_current_user(text, text, text, text, text, text, text, text, text, text, jsonb) from public;
grant execute on function public.create_store_for_current_user(text, text, text, text, text, text, text, text, text, text, jsonb) to authenticated;

-- Lifecycle changes are explicit and server-side. Publishing additionally
-- requires a currently active subscription; Phase 3 will activate it only
-- after verified Razorpay payment.
create or replace function public.transition_store_lifecycle(
  p_store_id uuid,
  p_next_status text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  current_status text;
  has_active_subscription boolean;
begin
  if not public.is_store_owner(p_store_id) then
    raise exception using errcode = '42501', message = 'Only the store owner can change lifecycle';
  end if;
  select lifecycle_status into current_status from public.stores where id = p_store_id for update;
  if p_next_status not in ('setup_incomplete', 'unpublished', 'published', 'paused', 'subscription_expired', 'suspended') then
    raise exception using errcode = '22023', message = 'Invalid lifecycle status';
  end if;
  if current_status = 'suspended' and p_next_status <> 'suspended' then
    raise exception using errcode = '42501', message = 'Suspended stores require support review';
  end if;
  if current_status = 'setup_incomplete' and p_next_status not in ('setup_incomplete', 'unpublished') then
    raise exception using errcode = '42501', message = 'Finish setup before changing lifecycle';
  end if;
  if current_status = 'unpublished' and p_next_status not in ('unpublished', 'published', 'paused', 'suspended') then
    raise exception using errcode = '42501', message = 'Invalid lifecycle transition';
  end if;
  if current_status = 'published' and p_next_status not in ('published', 'unpublished', 'paused', 'subscription_expired', 'suspended') then
    raise exception using errcode = '42501', message = 'Invalid lifecycle transition';
  end if;
  if current_status = 'paused' and p_next_status not in ('paused', 'published', 'unpublished', 'suspended') then
    raise exception using errcode = '42501', message = 'Invalid lifecycle transition';
  end if;
  if current_status = 'subscription_expired' and p_next_status not in ('subscription_expired', 'unpublished', 'published', 'suspended') then
    raise exception using errcode = '42501', message = 'Invalid lifecycle transition';
  end if;
  if p_next_status = 'published' then
    select exists (
      select 1 from public.store_subscriptions ss
      where ss.store_id = p_store_id and ss.status = 'active'
        and ss.current_period_end > now()
    ) into has_active_subscription;
    if not has_active_subscription then
      raise exception using errcode = '42501', message = 'A verified active subscription is required to publish';
    end if;
  end if;
  perform set_config('beevo.allow_lifecycle_transition', 'true', true);
  update public.stores
  set lifecycle_status = p_next_status,
      is_published = (p_next_status = 'published')
  where id = p_store_id;
  return p_next_status;
end;
$$;

revoke all on function public.transition_store_lifecycle(uuid, text) from public;
grant execute on function public.transition_store_lifecycle(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.onboarding_drafts enable row level security;

-- Existing policy names are dropped to make this migration safely repeatable.
do $$
declare
  policy_record record;
begin
  for policy_record in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'profiles', 'stores', 'store_members', 'storefront_settings',
        'categories', 'products', 'product_images', 'product_options',
        'product_option_values', 'product_variants', 'variant_option_values',
        'product_attributes', 'digital_assets', 'customers', 'orders',
        'order_items', 'order_events', 'subscription_plans',
        'store_subscriptions', 'subscription_payments', 'payment_webhook_events',
        'analytics_events', 'email_outbox', 'contact_submissions', 'audit_logs',
        'onboarding_drafts'
      )
  loop
    execute format('drop policy if exists %I on %I.%I', policy_record.policyname, policy_record.schemaname, policy_record.tablename);
  end loop;
end $$;

-- Profile: a seller can read and edit only their own profile. Inserts happen
-- through the Auth trigger, not from an arbitrary client request.
create policy profiles_select_own on public.profiles
for select to authenticated using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles
for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- Store rows are visible to members and to anonymous/public visitors only when
-- explicitly published. The public policy exposes no unpublished tenant.
create policy stores_select_member on public.stores
for select to authenticated using (public.is_store_member(id));
create policy stores_select_published on public.stores
for select to anon, authenticated using (public.is_public_store(id));
create policy stores_update_owner on public.stores
for update to authenticated
using (public.is_store_owner(id))
with check (public.is_store_owner(id));

create policy store_members_select_self on public.store_members
for select to authenticated using (user_id = (select auth.uid()));

create policy storefront_settings_select_member on public.storefront_settings
for select to authenticated using (public.is_store_member(store_id));
create policy storefront_settings_select_published on public.storefront_settings
for select to anon, authenticated using (public.is_public_store(store_id));
create policy storefront_settings_update_member on public.storefront_settings
for update to authenticated
using (public.is_store_member(store_id)) with check (public.is_store_member(store_id));

-- Onboarding drafts are private to the authenticated owner.
create policy onboarding_drafts_select_own on public.onboarding_drafts
for select to authenticated using (user_id = (select auth.uid()));
create policy onboarding_drafts_insert_own on public.onboarding_drafts
for insert to authenticated
with check (user_id = (select auth.uid()));
create policy onboarding_drafts_update_own on public.onboarding_drafts
for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
create policy onboarding_drafts_delete_own on public.onboarding_drafts
for delete to authenticated using (user_id = (select auth.uid()));

-- Catalogue tables: members manage their store; public users see only active
-- catalogue data belonging to a published store.
create policy categories_member_all on public.categories
for all to authenticated
using (public.is_store_member(store_id)) with check (public.is_store_member(store_id));
create policy categories_public_select on public.categories
for select to anon, authenticated using (public.is_public_store(store_id));

create policy products_member_all on public.products
for all to authenticated
using (public.is_store_member(store_id)) with check (public.is_store_member(store_id));
create policy products_public_select on public.products
for select to anon, authenticated using (
  is_active and public.is_public_store(store_id)
);

create policy product_images_member_all on public.product_images
for all to authenticated
using (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)))
with check (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)));
create policy product_images_public_select on public.product_images
for select to anon, authenticated using (
  exists (
    select 1 from public.products p join public.stores s on s.id = p.store_id
    where p.id = product_id and p.is_active and public.is_public_store(s.id)
  )
);

create policy product_options_member_all on public.product_options
for all to authenticated
using (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)))
with check (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)));
create policy product_options_public_select on public.product_options
for select to anon, authenticated using (
  exists (
    select 1 from public.products p join public.stores s on s.id = p.store_id
    where p.id = product_id and p.is_active and public.is_public_store(s.id)
  )
);

create policy product_option_values_member_all on public.product_option_values
for all to authenticated
using (exists (
  select 1 from public.product_options po join public.products p on p.id = po.product_id
  where po.id = option_id and public.is_store_member(p.store_id)
))
with check (exists (
  select 1 from public.product_options po join public.products p on p.id = po.product_id
  where po.id = option_id and public.is_store_member(p.store_id)
));
create policy product_option_values_public_select on public.product_option_values
for select to anon, authenticated using (
  exists (
    select 1 from public.product_options po
    join public.products p on p.id = po.product_id
    join public.stores s on s.id = p.store_id
    where po.id = option_id and p.is_active and public.is_public_store(s.id)
  )
);

create policy product_variants_member_all on public.product_variants
for all to authenticated
using (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)))
with check (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)));
create policy product_variants_public_select on public.product_variants
for select to anon, authenticated using (
  is_active and exists (
    select 1 from public.products p join public.stores s on s.id = p.store_id
    where p.id = product_id and p.is_active and public.is_public_store(s.id)
  )
);

create policy variant_option_values_member_all on public.variant_option_values
for all to authenticated
using (exists (
  select 1 from public.product_variants v join public.products p on p.id = v.product_id
  where v.id = variant_id and public.is_store_member(p.store_id)
))
with check (exists (
  select 1 from public.product_variants v join public.products p on p.id = v.product_id
  where v.id = variant_id and public.is_store_member(p.store_id)
));
create policy variant_option_values_public_select on public.variant_option_values
for select to anon, authenticated using (exists (
  select 1 from public.product_variants v
  join public.products p on p.id = v.product_id
  join public.stores s on s.id = p.store_id
  where v.id = variant_id and v.is_active and p.is_active and public.is_public_store(s.id)
));

create policy product_attributes_member_all on public.product_attributes
for all to authenticated
using (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)))
with check (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)));
create policy product_attributes_public_select on public.product_attributes
for select to anon, authenticated using (exists (
  select 1 from public.products p join public.stores s on s.id = p.store_id
  where p.id = product_id and p.is_active and public.is_public_store(s.id)
));

-- Digital assets remain private; only the merchant member can manage them.
create policy digital_assets_member_all on public.digital_assets
for all to authenticated
using (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)))
with check (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)));

-- Customer and order data is never public. Sellers can access only rows in
-- their own store. Public order creation is a later, separately hardened phase.
create policy customers_member_all on public.customers
for all to authenticated
using (public.is_store_member(store_id)) with check (public.is_store_member(store_id));
create policy orders_member_all on public.orders
for all to authenticated
using (public.is_store_member(store_id)) with check (public.is_store_member(store_id));
create policy order_items_member_all on public.order_items
for all to authenticated
using (exists (select 1 from public.orders o where o.id = order_id and public.is_store_member(o.store_id)))
with check (exists (select 1 from public.orders o where o.id = order_id and public.is_store_member(o.store_id)));
create policy order_events_member_all on public.order_events
for all to authenticated
using (exists (select 1 from public.orders o where o.id = order_id and public.is_store_member(o.store_id)))
with check (exists (select 1 from public.orders o where o.id = order_id and public.is_store_member(o.store_id)));

-- Plans are public product configuration. Subscription rows and payments are
-- private to the merchant; webhook/outbox/audit writes remain server-only.
create policy subscription_plans_public_select on public.subscription_plans
for select to anon, authenticated using (true);
create policy store_subscriptions_member_select on public.store_subscriptions
for select to authenticated using (public.is_store_member(store_id));
create policy subscription_payments_member_select on public.subscription_payments
for select to authenticated using (exists (
  select 1 from public.store_subscriptions ss where ss.id = subscription_id and public.is_store_member(ss.store_id)
));
create policy analytics_events_member_select on public.analytics_events
for select to authenticated using (store_id is not null and public.is_store_member(store_id));
create policy audit_logs_member_select on public.audit_logs
for select to authenticated using (actor_id = (select auth.uid()));

-- No policies on payment_webhook_events, email_outbox or contact_submissions:
-- RLS intentionally denies client access, including authenticated sellers.

-- ---------------------------------------------------------------------------
-- Private logo storage. Files are scoped by the first path segment (store id)
-- and cannot be uploaded for another seller's store.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('store-assets', 'store-assets', false)
on conflict (id) do nothing;

drop policy if exists store_assets_insert_member on storage.objects;
create policy store_assets_insert_member on storage.objects
for insert to authenticated
with check (
  bucket_id = 'store-assets'
  and (storage.foldername(name))[1] = any (
    select s.id::text from public.stores s where public.is_store_member(s.id)
  )
);
drop policy if exists store_assets_select_member on storage.objects;
create policy store_assets_select_member on storage.objects
for select to authenticated
using (
  bucket_id = 'store-assets'
  and (storage.foldername(name))[1] = any (
    select s.id::text from public.stores s where public.is_store_member(s.id)
  )
);
drop policy if exists store_assets_update_member on storage.objects;
create policy store_assets_update_member on storage.objects
for update to authenticated
using (
  bucket_id = 'store-assets'
  and (storage.foldername(name))[1] = any (
    select s.id::text from public.stores s where public.is_store_member(s.id)
  )
)
with check (
  bucket_id = 'store-assets'
  and (storage.foldername(name))[1] = any (
    select s.id::text from public.stores s where public.is_store_member(s.id)
  )
);
drop policy if exists store_assets_delete_member on storage.objects;
create policy store_assets_delete_member on storage.objects
for delete to authenticated
using (
  bucket_id = 'store-assets'
  and (storage.foldername(name))[1] = any (
    select s.id::text from public.stores s where public.is_store_member(s.id)
  )
);

-- Document the intended lifecycle transition graph in the database comment.
comment on column public.stores.lifecycle_status is
'V1 lifecycle: setup_incomplete -> unpublished -> published; published -> paused or subscription_expired; paused -> published only with active subscription; suspended requires support review. Public reads/orders require published plus active subscription.';
comment on table public.onboarding_drafts is
'Private resumable onboarding state. It is deleted or marked complete after atomic store creation; it never grants store access.';
