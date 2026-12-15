-- BEEVO Product Studio and seller profile hardening
-- Apply after 011_dashboard_aggregate_contracts.sql. Additive only.
-- Media remains private; public storefront delivery repeats the eligibility
-- check before reading an object. Money stays in integer paise.

-- ---------------------------------------------------------------------------
-- Private seller avatars
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists avatar_storage_bucket text not null default 'profile-assets',
  add column if not exists avatar_storage_path text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_avatar_storage_bucket_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles add constraint profiles_avatar_storage_bucket_check
      check (avatar_storage_bucket in ('profile-assets', 'r2-media'));
  end if;
end $$;

grant select, update on table public.profiles to authenticated;

insert into storage.buckets (id, name, public)
values ('profile-assets', 'profile-assets', false)
on conflict (id) do update set public = false;

drop policy if exists profile_avatar_insert on storage.objects;
create policy profile_avatar_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'profile-assets'
  and split_part(name, '/', 1) = (select auth.uid())::text
  and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
  and case
    when metadata->>'size' ~ '^[0-9]+$' then (metadata->>'size')::bigint between 1 and 4194304
    else false
  end
);
drop policy if exists profile_avatar_select on storage.objects;
create policy profile_avatar_select on storage.objects
for select to authenticated
using (
  bucket_id = 'profile-assets'
  and split_part(name, '/', 1) = (select auth.uid())::text
);
drop policy if exists profile_avatar_update on storage.objects;
create policy profile_avatar_update on storage.objects
for update to authenticated
using (bucket_id = 'profile-assets' and split_part(name, '/', 1) = (select auth.uid())::text)
with check (
  bucket_id = 'profile-assets'
  and split_part(name, '/', 1) = (select auth.uid())::text
  and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
  and case
    when metadata->>'size' ~ '^[0-9]+$' then (metadata->>'size')::bigint between 1 and 4194304
    else false
  end
);
drop policy if exists profile_avatar_delete on storage.objects;
create policy profile_avatar_delete on storage.objects
for delete to authenticated
using (bucket_id = 'profile-assets' and split_part(name, '/', 1) = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Product Studio fields and mixed image/video storefront media
-- ---------------------------------------------------------------------------

alter table public.products
  add column if not exists storefront_template text not null default 'standard',
  add column if not exists cta_action text not null default 'add_to_cart',
  add column if not exists size_chart jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'products_storefront_template_check'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products add constraint products_storefront_template_check
      check (storefront_template in ('standard', 'gallery', 'minimal'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'products_cta_action_check'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products add constraint products_cta_action_check
      check (cta_action in ('add_to_cart', 'whatsapp'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'products_size_chart_check'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products add constraint products_size_chart_check
      check (
        size_chart is null
        or (
          jsonb_typeof(size_chart) = 'array'
          and jsonb_array_length(size_chart) <= 50
          and octet_length(size_chart::text) <= 100000
        )
      );
  end if;
end $$;

-- Keep product graph creation atomic when Product Studio fields are supplied.
-- The original Phase 3 RPC remains backward-compatible; this wrapper calls it
-- inside the same transaction and rolls the graph back if the studio update or
-- database constraints fail.
create or replace function public.create_product_graph_with_studio(
  p_name text,
  p_slug text,
  p_description text,
  p_product_type text,
  p_category_id uuid,
  p_base_price_paise int,
  p_compare_at_price_paise int,
  p_sku text,
  p_inventory_tracking boolean,
  p_available boolean,
  p_options jsonb default '[]'::jsonb,
  p_attributes jsonb default '[]'::jsonb,
  p_initial_stock int default 0,
  p_storefront_template text default 'standard',
  p_cta_action text default 'add_to_cart',
  p_size_chart jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  created_product_id uuid;
begin
  if p_storefront_template not in ('standard', 'gallery', 'minimal') then
    raise exception using errcode = '22023', message = 'Invalid storefront template';
  end if;
  if p_cta_action not in ('add_to_cart', 'whatsapp') then
    raise exception using errcode = '22023', message = 'Invalid product CTA';
  end if;
  created_product_id := public.create_product_graph(
    p_name, p_slug, p_description, p_product_type, p_category_id,
    p_base_price_paise, p_compare_at_price_paise, p_sku,
    p_inventory_tracking, p_available, p_options, p_attributes, p_initial_stock
  );
  update public.products
  set storefront_template = p_storefront_template,
      cta_action = p_cta_action,
      size_chart = p_size_chart
  where id = created_product_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'Created product could not be updated';
  end if;
  return created_product_id;
end;
$$;
revoke all on function public.create_product_graph_with_studio(text, text, text, text, uuid, int, int, text, boolean, boolean, jsonb, jsonb, int, text, text, jsonb) from public;
grant execute on function public.create_product_graph_with_studio(text, text, text, text, uuid, int, int, text, boolean, boolean, jsonb, jsonb, int, text, text, jsonb) to authenticated;

-- Existing product_images metadata is retained as the media table for backward
-- compatibility. media_type distinguishes public gallery images from videos;
-- old image rows remain valid and keep their primary/reorder behavior.
alter table public.product_images
  add column if not exists media_type text not null default 'image',
  add column if not exists alt_text text;

do $$
begin
  if exists (
    select 1 from pg_constraint
    where conname = 'product_images_metadata_check'
      and conrelid = 'public.product_images'::regclass
  ) then
    alter table public.product_images drop constraint product_images_metadata_check;
  end if;
  if exists (
    select 1 from pg_constraint
    where conname = 'product_media_metadata_check'
      and conrelid = 'public.product_images'::regclass
  ) then
    alter table public.product_images drop constraint product_media_metadata_check;
  end if;
  alter table public.product_images add constraint product_media_metadata_check
    check (
      storage_bucket in ('product-media', 'r2-media')
      and media_type in ('image', 'video')
      and (
        (
          media_type = 'image'
          and (mime_type is null or mime_type in ('image/jpeg', 'image/png', 'image/webp'))
          and (file_size_bytes is null or (file_size_bytes > 0 and file_size_bytes <= 6291456))
        )
        or (
          media_type = 'video'
          and mime_type in ('video/mp4', 'video/quicktime', 'video/webm')
          and (file_size_bytes is null or (file_size_bytes > 0 and file_size_bytes <= 524288000))
        )
      )
      and (width is null or width > 0)
      and (height is null or height > 0)
    );
end $$;
create index if not exists product_media_product_order_idx
  on public.product_images(product_id, sort_order, created_at);

-- Replace the metadata-only public contract with an image/video contract. It
-- still exposes no bucket, path or seller filename. PostgreSQL does not allow
-- CREATE OR REPLACE to change a table-returning function's row type, so drop
-- the previous 007 signature before recreating the additive contract.
drop function if exists public.get_public_product_images(uuid[]);
create function public.get_public_product_images(target_product_ids uuid[])
returns table (
  id uuid,
  product_id uuid,
  sort_order integer,
  is_primary boolean,
  media_type text,
  mime_type text,
  width integer,
  height integer,
  alt_text text
)
language sql
stable
security definer
set search_path = public
as $$
  select image.id, image.product_id, image.sort_order, image.is_primary,
    image.media_type, image.mime_type, image.width, image.height, image.alt_text
  from public.product_images image
  where image.product_id = any(coalesce(target_product_ids, '{}'::uuid[]))
    and public.is_public_product(image.product_id)
  order by image.product_id, image.sort_order, image.created_at, image.id;
$$;
revoke all on function public.get_public_product_images(uuid[]) from public;
grant execute on function public.get_public_product_images(uuid[]) to anon, authenticated;

comment on table public.product_images is
'Private Product Studio media metadata. media_type is image or video; storage paths never cross the public RPC boundary.';
comment on column public.products.cta_action is
'Allowlisted storefront CTA action. Arbitrary seller HTML, URLs and JavaScript are not supported.';

notify pgrst, 'reload schema';
