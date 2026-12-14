-- BEEVO onboarding integrity repair
-- Apply only after 001_initial_schema.sql through 007_public_product_image_delivery.sql.
-- This migration is additive and safe to re-run. It repairs the onboarding
-- boundary without resetting or deleting seller/store data.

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
  product_type text,
  product_name text,
  product_description text,
  product_price_paise int,
  selected_plan_id text references public.subscription_plans(id),
  current_step smallint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Repair the Phase 2 columns used by onboarding completion and logo upload as
-- well. Adding columns preserves existing seller/store values.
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
  add column if not exists selected_plan_id text,
  add column if not exists lifecycle_status text not null default 'setup_incomplete',
  add column if not exists onboarding_completed_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.stores'::regclass and conname = 'stores_one_per_owner'
  ) then
    alter table public.stores add constraint stores_one_per_owner unique (owner_id);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.stores'::regclass and conname = 'stores_slug_format_check'
  ) then
    alter table public.stores add constraint stores_slug_format_check
      check (length(slug) between 3 and 60 and slug = lower(slug) and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
  end if;
end $$;
create unique index if not exists stores_slug_lower_idx on public.stores(lower(slug));

-- A partially applied 002 must become structurally complete before the API is
-- allowed to read it. Adding columns preserves any existing draft values.
alter table public.onboarding_drafts
  add column if not exists business_name text,
  add column if not exists business_category text,
  add column if not exists contact_person text,
  add column if not exists store_name text,
  add column if not exists slug text,
  add column if not exists store_description text,
  add column if not exists whatsapp_number text,
  add column if not exists business_contact_email text,
  add column if not exists business_contact_phone text,
  add column if not exists product_type text,
  add column if not exists product_name text,
  add column if not exists product_description text,
  add column if not exists product_price_paise int,
  add column if not exists selected_plan_id text,
  add column if not exists current_step smallint,
  add column if not exists created_at timestamptz,
  add column if not exists updated_at timestamptz;

-- Defaults and NOT NULL are safe after the table has been created by the
-- canonical migration. Existing null timestamps/steps are backfilled, never
-- deleted; a duplicate user_id or an invalid existing value stops the repair.
update public.onboarding_drafts
set current_step = 1
where current_step is null;
update public.onboarding_drafts
set created_at = now()
where created_at is null;
update public.onboarding_drafts
set updated_at = now()
where updated_at is null;

alter table public.onboarding_drafts
  alter column current_step set default 1,
  alter column current_step set not null,
  alter column created_at set default now(),
  alter column created_at set not null,
  alter column updated_at set default now(),
  alter column updated_at set not null;

-- If an incomplete table has no primary key, add the intended owner key. Do
-- not guess how to merge duplicate rows: PostgreSQL must stop and surface that
-- data-quality issue for a human review instead of silently losing progress.
do $$
begin
  if exists (
    select 1 from public.onboarding_drafts where user_id is null
  ) then
    raise exception using
      errcode = '23502',
      message = 'onboarding_drafts contains a row without user_id; no automatic repair was performed';
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.onboarding_drafts'::regclass and contype = 'p'
  ) then
    alter table public.onboarding_drafts add constraint onboarding_drafts_pkey primary key (user_id);
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint c
    join pg_attribute child on child.attrelid = c.conrelid and child.attnum = any(c.conkey)
    join pg_attribute parent on parent.attrelid = c.confrelid and parent.attnum = any(c.confkey)
    where c.conrelid = 'public.onboarding_drafts'::regclass
      and c.contype = 'f'
      and c.confrelid = 'auth.users'::regclass
      and child.attname = 'user_id'
      and parent.attname = 'id'
  ) then
    alter table public.onboarding_drafts
      add constraint onboarding_drafts_user_id_fkey
      foreign key (user_id) references auth.users(id) on delete cascade;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint c
    join pg_attribute child on child.attrelid = c.conrelid and child.attnum = any(c.conkey)
    join pg_attribute parent on parent.attrelid = c.confrelid and parent.attnum = any(c.confkey)
    where c.conrelid = 'public.stores'::regclass
      and c.contype = 'f'
      and c.confrelid = 'public.subscription_plans'::regclass
      and child.attname = 'selected_plan_id'
      and parent.attname = 'id'
  ) then
    alter table public.stores
      add constraint stores_selected_plan_id_fkey
      foreign key (selected_plan_id) references public.subscription_plans(id);
  end if;
  if not exists (
    select 1
    from pg_constraint c
    join pg_attribute child on child.attrelid = c.conrelid and child.attnum = any(c.conkey)
    join pg_attribute parent on parent.attrelid = c.confrelid and parent.attnum = any(c.confkey)
    where c.conrelid = 'public.onboarding_drafts'::regclass
      and c.contype = 'f'
      and c.confrelid = 'public.subscription_plans'::regclass
      and child.attname = 'selected_plan_id'
      and parent.attname = 'id'
  ) then
    alter table public.onboarding_drafts
      add constraint onboarding_drafts_selected_plan_id_fkey
      foreign key (selected_plan_id) references public.subscription_plans(id);
  end if;
end $$;

-- Reassert the data-boundary checks if an incomplete table omitted them.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.onboarding_drafts'::regclass
      and conname = 'onboarding_drafts_product_type_check'
  ) then
    alter table public.onboarding_drafts add constraint onboarding_drafts_product_type_check
      check (product_type is null or product_type in ('physical', 'digital', 'hybrid'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.onboarding_drafts'::regclass
      and conname = 'onboarding_drafts_product_price_bounds_check'
  ) then
    alter table public.onboarding_drafts add constraint onboarding_drafts_product_price_bounds_check
      check (product_price_paise is null or product_price_paise between 0 and 2000000000);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.onboarding_drafts'::regclass
      and conname = 'onboarding_drafts_current_step_check'
  ) then
    alter table public.onboarding_drafts add constraint onboarding_drafts_current_step_check
      check (current_step between 1 and 5);
  end if;
end $$;

create or replace function public.set_onboarding_draft_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists onboarding_drafts_set_updated_at on public.onboarding_drafts;
create trigger onboarding_drafts_set_updated_at
before update on public.onboarding_drafts
for each row execute function public.set_onboarding_draft_updated_at();

alter table public.onboarding_drafts enable row level security;

drop policy if exists onboarding_drafts_select_own on public.onboarding_drafts;
create policy onboarding_drafts_select_own on public.onboarding_drafts
for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists onboarding_drafts_insert_own on public.onboarding_drafts;
create policy onboarding_drafts_insert_own on public.onboarding_drafts
for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists onboarding_drafts_update_own on public.onboarding_drafts;
create policy onboarding_drafts_update_own on public.onboarding_drafts
for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists onboarding_drafts_delete_own on public.onboarding_drafts;
create policy onboarding_drafts_delete_own on public.onboarding_drafts
for delete to authenticated using (user_id = (select auth.uid()));

-- RLS is not a substitute for SQL privileges. These are the narrow grants
-- required by the authenticated onboarding routes; anonymous/public roles get
-- no access to draft rows. The profile/store grants support the same flow's
-- owner-scoped contact update and existing-store check.
grant usage on schema public to authenticated;
revoke all privileges on table public.onboarding_drafts from public, anon;
grant select, insert, update, delete on table public.onboarding_drafts to authenticated;
grant select on table public.stores to authenticated;
grant select, update on table public.profiles to authenticated;

-- A seller must be able to check a globally unique slug without receiving any
-- other seller's store row. This SECURITY DEFINER boolean exposes no tenant
-- data; the final store-creation RPC still enforces the unique index.
create or replace function public.is_store_slug_available(candidate text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_valid_store_slug(candidate)
    and not exists (select 1 from public.stores where lower(slug) = lower(candidate));
$$;
revoke all on function public.is_store_slug_available(text) from public;
grant execute on function public.is_store_slug_available(text) to authenticated;

grant execute on function public.create_store_for_current_user(text, text, text, text, text, text, text, text, text, text, jsonb) to authenticated;

-- PostgREST must see the repaired table, policies and function signature before
-- the next request. This is a schema-cache notification, not a data reset.
notify pgrst, 'reload schema';

comment on table public.onboarding_drafts is
'Private resumable onboarding state. One row per auth user; owner-only RLS and explicit authenticated table privileges are required.';
