-- BEEVO Phase 9 — logo persistence, R2 media metadata and pre-subscription slugs
-- Apply after 008_onboarding_integrity_repair.sql.
-- This migration is additive and does not delete, reset or expose seller data.

-- The logo route must be able to update only the authenticated owner's row.
-- 008 granted stores SELECT for onboarding but omitted UPDATE, which caused the
-- final-step "We could not save that logo" failure in deployments using the
-- normal authenticated Supabase client.
grant select, update on table public.stores to authenticated;

-- Track the backend for logo objects so old Supabase Storage logos remain
-- readable while new objects can move to Cloudflare R2.
alter table public.stores
  add column if not exists logo_storage_bucket text not null default 'store-assets';

update public.stores
set logo_storage_bucket = 'store-assets'
where logo_storage_bucket is null or trim(logo_storage_bucket) = '';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.stores'::regclass
      and conname = 'stores_logo_storage_bucket_check'
  ) then
    alter table public.stores add constraint stores_logo_storage_bucket_check
      check (logo_storage_bucket in ('store-assets', 'r2-media'));
  end if;
end $$;

-- Existing product metadata remains valid. New R2 objects use one logical
-- bucket value while the physical bucket name stays in server-only env vars.
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.product_images'::regclass
      and conname = 'product_images_metadata_check'
  ) then
    alter table public.product_images drop constraint product_images_metadata_check;
  end if;
  alter table public.product_images add constraint product_images_metadata_check
    check (
      storage_bucket in ('product-media', 'r2-media')
      and (file_size_bytes is null or (file_size_bytes > 0 and file_size_bytes <= 6291456))
      and (width is null or width > 0)
      and (height is null or height > 0)
    );
exception
  when duplicate_object then null;
end $$;

do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.digital_assets'::regclass
      and conname = 'digital_assets_metadata_check'
  ) then
    alter table public.digital_assets drop constraint digital_assets_metadata_check;
  end if;
  alter table public.digital_assets add constraint digital_assets_metadata_check
    check (
      storage_bucket in ('digital-assets', 'r2-media')
      and (file_size_bytes is null or (file_size_bytes > 0 and file_size_bytes <= 524288000))
    );
exception
  when duplicate_object then null;
end $$;

-- A seller may keep using the same URL while their store has not obtained an
-- active paid subscription. This is owner-scoped: another seller still sees a
-- slug occupied by an existing store, so the unique store index is never
-- weakened and two stores can never be created with the same URL.
create or replace function public.is_store_slug_available(candidate text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_valid_store_slug(candidate)
    and not exists (
      select 1
      from public.stores s
      where lower(s.slug) = lower(candidate)
        and not (
          s.owner_id = (select auth.uid())
          and not exists (
            select 1
            from public.store_subscriptions ss
            where ss.store_id = s.id
              and ss.status = 'active'
              and ss.current_period_end > now()
          )
        )
    );
$$;
revoke all on function public.is_store_slug_available(text) from public;
grant execute on function public.is_store_slug_available(text) to authenticated;

comment on function public.is_store_slug_available(text) is
'Returns true for a valid unused slug, or for the current seller''s pre-subscription store slug. A paid active subscription makes the slug occupied.';

notify pgrst, 'reload schema';
