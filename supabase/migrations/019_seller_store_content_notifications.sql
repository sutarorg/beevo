-- BEEVO seller store content and account notification preferences.
-- Additive only. Existing storefront, subscription and seller-payment contracts
-- remain unchanged; all writes still derive identity and store scope server-side.

alter table public.storefront_settings
  add column if not exists shipping_policy text,
  add column if not exists return_policy text,
  add column if not exists terms_policy text;

create or replace function public.update_store_content(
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
  p_show_announcement boolean,
  p_shipping_policy text,
  p_return_policy text,
  p_terms_policy text
)
returns table (
  store_id uuid,
  name text,
  slug text,
  description text,
  business_name text,
  tagline text,
  announcement text,
  show_announcement boolean,
  shipping_policy text,
  return_policy text,
  terms_policy text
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
    raise exception using errcode = '42501', message = 'Only the store owner can edit store content';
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
  if p_shipping_policy is not null and length(p_shipping_policy) > 5000 then
    raise exception using errcode = '22023', message = 'Shipping policy is too long';
  end if;
  if p_return_policy is not null and length(p_return_policy) > 5000 then
    raise exception using errcode = '22023', message = 'Return policy is too long';
  end if;
  if p_terms_policy is not null and length(p_terms_policy) > 5000 then
    raise exception using errcode = '22023', message = 'Terms policy is too long';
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
  if store_row.id is null then
    raise exception using errcode = 'P0002', message = 'Store not found';
  end if;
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

  insert into public.storefront_settings(store_id, announcement, tagline, show_announcement, shipping_policy, return_policy, terms_policy)
  values (p_store_id, nullif(trim(p_announcement), ''), nullif(trim(p_tagline), ''), coalesce(p_show_announcement, true), nullif(trim(p_shipping_policy), ''), nullif(trim(p_return_policy), ''), nullif(trim(p_terms_policy), ''))
  on conflict (store_id) do update set
    announcement = excluded.announcement,
    tagline = excluded.tagline,
    show_announcement = excluded.show_announcement,
    shipping_policy = excluded.shipping_policy,
    return_policy = excluded.return_policy,
    terms_policy = excluded.terms_policy;

  return query
  select s.id, s.name, s.slug, s.description, s.business_name,
         fs.tagline, fs.announcement, fs.show_announcement,
         fs.shipping_policy, fs.return_policy, fs.terms_policy
  from public.stores s
  join public.storefront_settings fs on fs.store_id = s.id
  where s.id = p_store_id;
end;
$$;
revoke all on function public.update_store_content(uuid, text, text, text, text, text, text, text, text, text, boolean, text, text, text) from public;
grant execute on function public.update_store_content(uuid, text, text, text, text, text, text, text, text, text, boolean, text, text, text) to authenticated;

grant select on table public.storefront_settings to authenticated;

create table if not exists public.seller_notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  order_updates boolean not null default true,
  low_stock boolean not null default true,
  marketing boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.seller_notification_preferences enable row level security;
drop policy if exists seller_notification_preferences_select_own on public.seller_notification_preferences;
create policy seller_notification_preferences_select_own on public.seller_notification_preferences
for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists seller_notification_preferences_insert_own on public.seller_notification_preferences;
create policy seller_notification_preferences_insert_own on public.seller_notification_preferences
for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists seller_notification_preferences_update_own on public.seller_notification_preferences;
create policy seller_notification_preferences_update_own on public.seller_notification_preferences
for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.set_seller_notification_preferences_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists seller_notification_preferences_updated_at on public.seller_notification_preferences;
create trigger seller_notification_preferences_updated_at
before update on public.seller_notification_preferences
for each row execute function public.set_seller_notification_preferences_updated_at();

grant select, insert, update on table public.seller_notification_preferences to authenticated;
notify pgrst, 'reload schema';
