-- BEEVO Phase 3 — products, categories, options, variants, inventory and media
-- Apply after 001_initial_schema.sql and 002_phase2_auth_onboarding_rls.sql.
-- Product changes are merchant-scoped, soft-deleted where history matters, and
-- all authoritative prices remain integer paise.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Product and category shape
-- ---------------------------------------------------------------------------

alter table public.products
  add column if not exists slug text,
  add column if not exists product_type text not null default 'physical',
  add column if not exists publication_status text not null default 'draft',
  add column if not exists base_price_paise int not null default 0,
  add column if not exists compare_at_price_paise int,
  add column if not exists sku text,
  add column if not exists inventory_tracking boolean not null default true,
  add column if not exists available boolean not null default true,
  add column if not exists archived_at timestamptz;

-- Backfill pre-Phase-3 rows without inventing seller-facing text.
update public.products
set product_type = case when is_digital then 'digital' else 'physical' end
where product_type = 'physical' and is_digital = true;

update public.products p
set base_price_paise = coalesce((
  select min(v.price_paise) from public.product_variants v where v.product_id = p.id
), 0)
where p.base_price_paise = 0;

update public.products
set slug = left(
  coalesce(nullif(trim(both '-' from regexp_replace(lower(name), '[^a-z0-9]+', '-', 'g')), ''), 'product'),
  68
) || '-' || substr(id::text, 1, 8)
where slug is null or trim(slug) = '';

alter table public.products alter column slug set not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'products_type_check' and conrelid = 'public.products'::regclass) then
    alter table public.products add constraint products_type_check
      check (product_type in ('physical', 'digital', 'hybrid'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_publication_status_check' and conrelid = 'public.products'::regclass) then
    alter table public.products add constraint products_publication_status_check
      check (publication_status in ('draft', 'published', 'archived'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_slug_format_check' and conrelid = 'public.products'::regclass) then
    alter table public.products add constraint products_slug_format_check
      check (length(slug) between 1 and 80 and slug = lower(slug) and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_price_check' and conrelid = 'public.products'::regclass) then
    alter table public.products add constraint products_price_check
      check (base_price_paise between 0 and 2000000000 and (compare_at_price_paise is null or compare_at_price_paise between base_price_paise and 2000000000));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_name_length_check' and conrelid = 'public.products'::regclass) then
    alter table public.products add constraint products_name_length_check check (length(trim(name)) between 2 and 160);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_description_length_check' and conrelid = 'public.products'::regclass) then
    alter table public.products add constraint products_description_length_check check (description is null or length(description) <= 5000);
  end if;
end $$;

create unique index if not exists products_store_slug_unique on public.products(store_id, lower(slug));

alter table public.categories
  add column if not exists slug text,
  add column if not exists publication_status text not null default 'published',
  add column if not exists archived_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

update public.categories
set slug = left(
  coalesce(nullif(trim(both '-' from regexp_replace(lower(name), '[^a-z0-9]+', '-', 'g')), ''), 'category'),
  68
) || '-' || substr(id::text, 1, 8)
where slug is null or trim(slug) = '';
alter table public.categories alter column slug set not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'categories_publication_status_check' and conrelid = 'public.categories'::regclass) then
    alter table public.categories add constraint categories_publication_status_check
      check (publication_status in ('draft', 'published', 'archived'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'categories_slug_format_check' and conrelid = 'public.categories'::regclass) then
    alter table public.categories add constraint categories_slug_format_check
      check (length(slug) between 1 and 80 and slug = lower(slug) and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'categories_name_length_check' and conrelid = 'public.categories'::regclass) then
    alter table public.categories add constraint categories_name_length_check check (length(trim(name)) between 1 and 120);
  end if;
end $$;
create unique index if not exists categories_store_slug_unique on public.categories(store_id, lower(slug));

-- Product media metadata. The object itself lives in a private Storage bucket.
alter table public.product_images
  add column if not exists storage_bucket text not null default 'product-media',
  add column if not exists original_filename text,
  add column if not exists mime_type text,
  add column if not exists file_size_bytes int,
  add column if not exists width int,
  add column if not exists height int,
  add column if not exists is_primary boolean not null default false,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'product_images_metadata_check' and conrelid = 'public.product_images'::regclass) then
    alter table public.product_images add constraint product_images_metadata_check
      check (
        storage_bucket = 'product-media'
        and (file_size_bytes is null or (file_size_bytes > 0 and file_size_bytes <= 6291456))
        and (width is null or width > 0)
        and (height is null or height > 0)
      );
  end if;
end $$;
create unique index if not exists product_images_storage_unique on public.product_images(storage_bucket, storage_path);
create unique index if not exists product_images_one_primary on public.product_images(product_id) where is_primary;

-- Variant structure and pricing.
alter table public.product_variants
  add column if not exists compare_at_price_paise int,
  add column if not exists available boolean not null default true,
  add column if not exists is_default boolean not null default false,
  add column if not exists image_id uuid references public.product_images(id) on delete set null,
  add column if not exists combination_key text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
alter table public.product_variants alter column combination_key set default 'default';

-- Existing Phase 2 variants have no option relationships. Preserve them and
-- give the first variant a default combination; other legacy rows stay intact.
with ranked as (
  select id, product_id, row_number() over (partition by product_id order by created_at nulls first, id) as row_number
  from public.product_variants
)
update public.product_variants v
set combination_key = case when ranked.row_number = 1 then 'default' else 'legacy-' || v.id::text end,
    is_default = (ranked.row_number = 1)
from ranked
where v.id = ranked.id and (v.combination_key is null or v.combination_key = '');

alter table public.product_variants alter column combination_key set not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'product_variants_price_check' and conrelid = 'public.product_variants'::regclass) then
    alter table public.product_variants add constraint product_variants_price_check
      check (price_paise between 0 and 2000000000 and (compare_at_price_paise is null or compare_at_price_paise between price_paise and 2000000000));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'product_variants_stock_bounds_check' and conrelid = 'public.product_variants'::regclass) then
    alter table public.product_variants add constraint product_variants_stock_bounds_check check (stock between 0 and 1000000000);
  end if;
end $$;
create unique index if not exists product_variants_combination_unique on public.product_variants(product_id, combination_key);
create unique index if not exists product_variants_one_default on public.product_variants(product_id) where is_default;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'products_sku_length_check' and conrelid = 'public.products'::regclass) then
    alter table public.products add constraint products_sku_length_check check (sku is null or length(trim(sku)) between 1 and 100);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'product_variants_sku_length_check' and conrelid = 'public.product_variants'::regclass) then
    alter table public.product_variants add constraint product_variants_sku_length_check check (sku is null or length(trim(sku)) between 1 and 100);
  end if;
end $$;

alter table public.product_options
  add column if not exists is_active boolean not null default true,
  add column if not exists archived_at timestamptz;
alter table public.product_option_values
  add column if not exists is_active boolean not null default true,
  add column if not exists archived_at timestamptz;
create unique index if not exists product_options_name_unique on public.product_options(product_id, lower(name)) where is_active;
create unique index if not exists product_option_values_name_unique on public.product_option_values(option_id, lower(value)) where is_active;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'product_options_name_length_check' and conrelid = 'public.product_options'::regclass) then
    alter table public.product_options add constraint product_options_name_length_check check (length(trim(name)) between 1 and 80);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'product_option_values_value_length_check' and conrelid = 'public.product_option_values'::regclass) then
    alter table public.product_option_values add constraint product_option_values_value_length_check check (length(trim(value)) between 1 and 80);
  end if;
end $$;

alter table public.product_attributes
  add column if not exists is_public boolean not null default true,
  add column if not exists updated_at timestamptz not null default now();
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'product_attributes_key_length_check' and conrelid = 'public.product_attributes'::regclass) then
    alter table public.product_attributes add constraint product_attributes_key_length_check check (length(trim(key)) between 1 and 80);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'product_attributes_value_length_check' and conrelid = 'public.product_attributes'::regclass) then
    alter table public.product_attributes add constraint product_attributes_value_length_check check (length(trim(value)) between 1 and 1000);
  end if;
end $$;

alter table public.digital_assets
  add column if not exists storage_bucket text not null default 'digital-assets',
  add column if not exists mime_type text,
  add column if not exists file_size_bytes int,
  add column if not exists is_active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'digital_assets_metadata_check' and conrelid = 'public.digital_assets'::regclass) then
    alter table public.digital_assets add constraint digital_assets_metadata_check
      check (storage_bucket = 'digital-assets' and (file_size_bytes is null or (file_size_bytes > 0 and file_size_bytes <= 52428800)));
  end if;
end $$;

-- Informational/customer-input fields are separate from purchase options and
-- therefore never participate in variant combination generation.
create table if not exists public.product_input_fields (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  field_type text not null default 'text' check (field_type in ('text', 'textarea', 'number', 'select')),
  options jsonb not null default '[]'::jsonb,
  is_required boolean not null default false,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists product_input_fields_name_unique on public.product_input_fields(product_id, lower(name)) where is_active;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'product_input_fields_name_length_check' and conrelid = 'public.product_input_fields'::regclass) then
    alter table public.product_input_fields add constraint product_input_fields_name_length_check check (length(trim(name)) between 1 and 80);
  end if;
end $$;

-- Every stock mutation gets an immutable audit row. Orders do not decrement
-- stock in this phase; Phase 4 decides when confirmed orders adjust it.
create table if not exists public.inventory_changes (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  delta int not null check (delta <> 0),
  stock_before int not null check (stock_before >= 0),
  stock_after int not null check (stock_after >= 0),
  reason text not null check (length(trim(reason)) between 1 and 160),
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists inventory_changes_variant_created on public.inventory_changes(variant_id, created_at desc);

-- Preserve historical order meaning when products/variants are edited later.
alter table public.order_items
  add column if not exists product_name_snapshot text,
  add column if not exists product_slug_snapshot text,
  add column if not exists product_type_snapshot text,
  add column if not exists variant_sku_snapshot text,
  add column if not exists option_values_snapshot jsonb not null default '{}'::jsonb;

do $$
declare old_price_constraint text;
begin
  if exists (select 1 from pg_constraint where conname = 'onboarding_drafts_product_type_check' and conrelid = 'public.onboarding_drafts'::regclass) then
    alter table public.onboarding_drafts drop constraint onboarding_drafts_product_type_check;
  end if;
  alter table public.onboarding_drafts add constraint onboarding_drafts_product_type_check
    check (product_type is null or product_type in ('physical', 'digital', 'hybrid'));

  if exists (select 1 from pg_constraint where conname = 'onboarding_drafts_product_price_bounds_check' and conrelid = 'public.onboarding_drafts'::regclass) then
    alter table public.onboarding_drafts drop constraint onboarding_drafts_product_price_bounds_check;
  end if;
  select conname into old_price_constraint
  from pg_constraint
  where conrelid = 'public.onboarding_drafts'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%product_price_paise%'
    and conname <> 'onboarding_drafts_product_price_bounds_check'
  limit 1;
  if old_price_constraint is not null then
    execute format('alter table public.onboarding_drafts drop constraint %I', old_price_constraint);
  end if;
  alter table public.onboarding_drafts add constraint onboarding_drafts_product_price_bounds_check
    check (product_price_paise is null or product_price_paise between 0 and 2000000000);
end $$;

-- ---------------------------------------------------------------------------
-- Helpers and integrity triggers
-- ---------------------------------------------------------------------------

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

create or replace function public.prevent_store_reassignment()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and new.store_id <> old.store_id then
    raise exception using errcode = '42501', message = 'Store ownership cannot be changed';
  end if;
  return new;
end;
$$;
drop trigger if exists products_prevent_store_reassignment on public.products;
create trigger products_prevent_store_reassignment before update on public.products
for each row execute function public.prevent_store_reassignment();
drop trigger if exists categories_prevent_store_reassignment on public.categories;
create trigger categories_prevent_store_reassignment before update on public.categories
for each row execute function public.prevent_store_reassignment();
drop trigger if exists input_fields_prevent_store_reassignment on public.product_input_fields;
create trigger input_fields_prevent_store_reassignment before update on public.product_input_fields
for each row execute function public.prevent_store_reassignment();

create or replace function public.prevent_product_id_reassignment()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and new.product_id <> old.product_id then
    raise exception using errcode = '42501', message = 'Product ownership cannot be changed';
  end if;
  return new;
end;
$$;
drop trigger if exists product_options_prevent_product_reassignment on public.product_options;
create trigger product_options_prevent_product_reassignment before update on public.product_options
for each row execute function public.prevent_product_id_reassignment();
drop trigger if exists product_attributes_prevent_product_reassignment on public.product_attributes;
create trigger product_attributes_prevent_product_reassignment before update on public.product_attributes
for each row execute function public.prevent_product_id_reassignment();
drop trigger if exists product_images_prevent_product_reassignment on public.product_images;
create trigger product_images_prevent_product_reassignment before update on public.product_images
for each row execute function public.prevent_product_id_reassignment();
drop trigger if exists digital_assets_prevent_product_reassignment on public.digital_assets;
create trigger digital_assets_prevent_product_reassignment before update on public.digital_assets
for each row execute function public.prevent_product_id_reassignment();
drop trigger if exists input_fields_prevent_product_reassignment on public.product_input_fields;
create trigger input_fields_prevent_product_reassignment before update on public.product_input_fields
for each row execute function public.prevent_product_id_reassignment();

create or replace function public.prevent_option_id_reassignment()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and new.option_id <> old.option_id then
    raise exception using errcode = '42501', message = 'Option ownership cannot be changed';
  end if;
  return new;
end;
$$;
drop trigger if exists option_values_prevent_option_reassignment on public.product_option_values;
create trigger option_values_prevent_option_reassignment before update on public.product_option_values
for each row execute function public.prevent_option_id_reassignment();

create or replace function public.prevent_variant_link_reassignment()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and (new.variant_id <> old.variant_id or new.option_value_id <> old.option_value_id) then
    raise exception using errcode = '42501', message = 'Variant option links cannot be changed';
  end if;
  return new;
end;
$$;
drop trigger if exists variant_option_values_prevent_reassignment on public.variant_option_values;
create trigger variant_option_values_prevent_reassignment before update on public.variant_option_values
for each row execute function public.prevent_variant_link_reassignment();

create or replace function public.protect_product_publication()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' and new.publication_status <> 'draft'
     and coalesce(current_setting('beevo.allow_product_publication', true), '') <> 'true' then
    raise exception using errcode = '42501', message = 'New products must start as drafts';
  end if;
  if tg_op = 'UPDATE' and (new.publication_status <> old.publication_status or new.is_active <> old.is_active)
     and coalesce(current_setting('beevo.allow_product_publication', true), '') <> 'true' then
    raise exception using errcode = '42501', message = 'Use the product publication function';
  end if;
  return new;
end;
$$;
drop trigger if exists products_protect_publication on public.products;
create trigger products_protect_publication before insert or update on public.products
for each row execute function public.protect_product_publication();

create or replace function public.protect_category_publication()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' and new.publication_status = 'archived'
     and coalesce(current_setting('beevo.allow_category_publication', true), '') <> 'true' then
    raise exception using errcode = '42501', message = 'New categories cannot start archived';
  end if;
  if tg_op = 'UPDATE' and new.publication_status <> old.publication_status
     and coalesce(current_setting('beevo.allow_category_publication', true), '') <> 'true' then
    raise exception using errcode = '42501', message = 'Use the category publication function';
  end if;
  return new;
end;
$$;
drop trigger if exists categories_protect_publication on public.categories;
create trigger categories_protect_publication before insert or update on public.categories
for each row execute function public.protect_category_publication();

create or replace function public.protect_variant_mutations()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' and new.stock <> 0
     and coalesce(current_setting('beevo.allow_inventory_adjustment', true), '') <> 'true' then
    raise exception using errcode = '42501', message = 'Use the inventory adjustment function';
  end if;
  if tg_op = 'UPDATE' and (
    new.stock <> old.stock
    or new.combination_key <> old.combination_key
    or new.is_default <> old.is_default
  ) and coalesce(current_setting('beevo.allow_variant_structure', true), '') <> 'true'
    and coalesce(current_setting('beevo.allow_inventory_adjustment', true), '') <> 'true' then
    raise exception using errcode = '42501', message = 'Use the variant or inventory function';
  end if;
  return new;
end;
$$;
drop trigger if exists variants_protect_mutations on public.product_variants;
create trigger variants_protect_mutations before insert or update on public.product_variants
for each row execute function public.protect_variant_mutations();

create or replace function public.sync_product_type_compatibility()
returns trigger
language plpgsql
as $$
begin
  if new.is_digital and new.product_type = 'physical' then new.product_type = 'digital'; end if;
  new.is_digital = new.product_type in ('digital', 'hybrid');
  return new;
end;
$$;
drop trigger if exists products_sync_type_compatibility on public.products;
create trigger products_sync_type_compatibility before insert or update on public.products
for each row execute function public.sync_product_type_compatibility();

create or replace function public.validate_product_references()
returns trigger
language plpgsql
as $$
declare category_store uuid;
begin
  if new.category_id is not null then
    select store_id into category_store from public.categories where id = new.category_id;
    if category_store is null or category_store <> new.store_id then
      raise exception using errcode = '22023', message = 'Category belongs to another store';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists products_validate_references on public.products;
create trigger products_validate_references before insert or update on public.products
for each row execute function public.validate_product_references();

create or replace function public.enforce_product_image_limit()
returns trigger
language plpgsql
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.product_id::text, 0));
  if (select count(*) from public.product_images where product_id = new.product_id) >= 20 then
    raise exception using errcode = '22023', message = 'A product can have up to 20 images';
  end if;
  return new;
end;
$$;
drop trigger if exists product_images_limit on public.product_images;
create trigger product_images_limit before insert on public.product_images
for each row execute function public.enforce_product_image_limit();

create or replace function public.validate_variant_references()
returns trigger
language plpgsql
as $$
declare image_product uuid;
begin
  if new.image_id is not null then
    select product_id into image_product from public.product_images where id = new.image_id;
    if image_product is null or image_product <> new.product_id then
      raise exception using errcode = '22023', message = 'Variant image belongs to another product';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists variants_validate_references on public.product_variants;
create trigger variants_validate_references before insert or update on public.product_variants
for each row execute function public.validate_variant_references();

create or replace function public.validate_variant_option_value()
returns trigger
language plpgsql
as $$
declare variant_product uuid; option_product uuid; option_count int;
begin
  select product_id into variant_product from public.product_variants where id = new.variant_id;
  select po.product_id into option_product
  from public.product_option_values pov join public.product_options po on po.id = pov.option_id
  where pov.id = new.option_value_id;
  if variant_product is null or option_product is null or variant_product <> option_product then
    raise exception using errcode = '22023', message = 'Option value belongs to another product';
  end if;
  select count(*) into option_count
  from public.variant_option_values vov
  join public.product_option_values pov on pov.id = vov.option_value_id
  where vov.variant_id = new.variant_id and pov.option_id = (
    select option_id from public.product_option_values where id = new.option_value_id
  ) and (tg_op = 'INSERT' or vov.option_value_id <> new.option_value_id);
  if option_count > 0 then
    raise exception using errcode = '23505', message = 'A variant can contain only one value per option';
  end if;
  return new;
end;
$$;
drop trigger if exists variant_option_values_validate on public.variant_option_values;
create trigger variant_option_values_validate before insert or update on public.variant_option_values
for each row execute function public.validate_variant_option_value();

create or replace function public.set_updated_at_phase3()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists products_set_updated_at_phase3 on public.products;
create trigger products_set_updated_at_phase3 before update on public.products for each row execute function public.set_updated_at_phase3();
drop trigger if exists categories_set_updated_at_phase3 on public.categories;
create trigger categories_set_updated_at_phase3 before update on public.categories for each row execute function public.set_updated_at_phase3();
drop trigger if exists product_images_set_updated_at_phase3 on public.product_images;
create trigger product_images_set_updated_at_phase3 before update on public.product_images for each row execute function public.set_updated_at_phase3();
drop trigger if exists variants_set_updated_at_phase3 on public.product_variants;
create trigger variants_set_updated_at_phase3 before update on public.product_variants for each row execute function public.set_updated_at_phase3();
drop trigger if exists attributes_set_updated_at_phase3 on public.product_attributes;
create trigger attributes_set_updated_at_phase3 before update on public.product_attributes for each row execute function public.set_updated_at_phase3();
drop trigger if exists input_fields_set_updated_at_phase3 on public.product_input_fields;
create trigger input_fields_set_updated_at_phase3 before update on public.product_input_fields for each row execute function public.set_updated_at_phase3();
drop trigger if exists digital_assets_set_updated_at_phase3 on public.digital_assets;
create trigger digital_assets_set_updated_at_phase3 before update on public.digital_assets for each row execute function public.set_updated_at_phase3();

-- The Phase 2 onboarding function is replaced after the Phase 3 columns exist.
-- This keeps existing onboarding callers working while preserving hybrid type,
-- store-scoped product slugs and the default no-options variant.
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
  first_product_slug text;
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

  if p_first_product is not null and jsonb_typeof(p_first_product) = 'object' then
    first_product_name := nullif(trim(p_first_product ->> 'name'), '');
    if first_product_name is not null then
      if length(first_product_name) not between 2 and 120 then
        raise exception using errcode = '22023', message = 'Invalid first product name';
      end if;
      first_product_description := nullif(trim(p_first_product ->> 'description'), '');
      if first_product_description is not null and length(first_product_description) > 1000 then
        raise exception using errcode = '22023', message = 'Invalid first product description';
      end if;
      first_product_type := coalesce(p_first_product ->> 'product_type', 'physical');
      first_product_price_paise := (p_first_product ->> 'price_paise')::int;
      if first_product_type not in ('physical', 'digital', 'hybrid') then
        raise exception using errcode = '22023', message = 'Invalid product type';
      end if;
      if first_product_price_paise is null or first_product_price_paise < 0 or first_product_price_paise > 2000000000 then
        raise exception using errcode = '22023', message = 'Invalid product price';
      end if;
      first_product_slug := left(
        coalesce(nullif(trim(both '-' from regexp_replace(lower(first_product_name), '[^a-z0-9]+', '-', 'g')), ''), 'product'),
        68
      ) || '-' || substr(gen_random_uuid()::text, 1, 8);

      insert into public.products (
        store_id, name, slug, description, product_type, is_digital,
        publication_status, is_active, base_price_paise, inventory_tracking
      ) values (
        new_store.id, first_product_name, first_product_slug, first_product_description,
        first_product_type, first_product_type in ('digital', 'hybrid'),
        'draft', false, first_product_price_paise, true
      ) returning id into new_product_id;

      insert into public.product_variants (
        product_id, combination_key, is_default, price_paise, stock, available, is_active
      ) values (new_product_id, 'default', true, first_product_price_paise, 0, true, true);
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

-- ---------------------------------------------------------------------------
-- Atomic RPCs
-- ---------------------------------------------------------------------------

create or replace function public.generate_product_variants(p_product_id uuid)
returns table (
  id uuid,
  product_id uuid,
  combination_key text,
  sku text,
  price_paise int,
  compare_at_price_paise int,
  stock int,
  available boolean,
  is_active boolean,
  is_default boolean,
  image_id uuid
)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_id uuid := (select auth.uid());
  product_store uuid;
  base_price int;
  option_id uuid;
  option_count int;
  combos jsonb := jsonb_build_array(jsonb_build_object('key', '', 'values', '[]'::jsonb));
  combo jsonb;
  variant_id uuid;
  generated_key text;
begin
  select store_id, base_price_paise into product_store, base_price from public.products where public.products.id = p_product_id for update;
  if product_store is null or not public.is_store_member(product_store) then
    raise exception using errcode = '42501', message = 'Product does not belong to your store';
  end if;

  select count(*) into option_count from public.product_options where product_options.product_id = p_product_id and is_active;
  if option_count = 0 then
    combos := jsonb_build_array(jsonb_build_object('key', 'default', 'values', '[]'::jsonb));
  else
    for option_id in
      select id from public.product_options where product_options.product_id = p_product_id and is_active order by sort_order, id
    loop
      select coalesce(jsonb_agg(jsonb_build_object(
        'key', case when c.item->>'key' = '' then option_id::text || '=' || pov.id::text else (c.item->>'key') || '|' || option_id::text || '=' || pov.id::text end,
        'values', (c.item->'values') || jsonb_build_array(pov.id::text)
      )), '[]'::jsonb)
      into combos
      from jsonb_array_elements(combos) as c(item)
      join public.product_option_values pov on pov.option_id = option_id and pov.is_active;
      if jsonb_array_length(combos) = 0 then
        raise exception using errcode = '22023', message = 'Each active product option needs at least one value';
      end if;
      if jsonb_array_length(combos) > 256 then
        raise exception using errcode = '22023', message = 'Those options would create too many variants';
      end if;
    end loop;
  end if;

  -- Keep old combinations for historical references, but make combinations
  -- that no longer belong to the active Cartesian product unavailable.
  perform set_config('beevo.allow_variant_structure', 'true', true);
  update public.product_variants pv
  set is_active = false, available = false, is_default = false
  where pv.product_id = p_product_id
    and not exists (
      select 1 from jsonb_array_elements(combos) c
      where c ->> 'key' = pv.combination_key
    );

  for combo in select value from jsonb_array_elements(combos)
  loop
    variant_id := null;
    generated_key := combo->>'key';
    insert into public.product_variants (
      product_id, combination_key, is_default, price_paise, stock, available, is_active
    ) values (
      p_product_id, generated_key, option_count = 0, base_price, 0, true, true
    ) on conflict (product_id, combination_key) do nothing returning product_variants.id into variant_id;

    if variant_id is null then
      select pv.id into variant_id from public.product_variants pv
      where pv.product_id = p_product_id and pv.combination_key = generated_key;
    end if;

    if option_count > 0 then
      insert into public.variant_option_values (variant_id, option_value_id)
      select variant_id, (trim(both '"' from value::text))::uuid
      from jsonb_array_elements(combo->'values')
      on conflict do nothing;
    end if;
  end loop;

  return query select pv.id, pv.product_id, pv.combination_key, pv.sku, pv.price_paise,
    pv.compare_at_price_paise, pv.stock, pv.available, pv.is_active, pv.is_default, pv.image_id
  from public.product_variants pv where pv.product_id = p_product_id order by pv.is_default desc, pv.created_at, pv.id;
end;
$$;
revoke all on function public.generate_product_variants(uuid) from public;
grant execute on function public.generate_product_variants(uuid) to authenticated;

-- Product creation is one transaction: a failed option, attribute or variant
-- insert must not leave a half-created catalogue record behind.
create or replace function public.create_product_graph(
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
  p_initial_stock int default 0
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_id uuid := (select auth.uid());
  target_store uuid;
  new_product_id uuid;
  new_option_id uuid;
  option_row jsonb;
  value_row jsonb;
  attribute_row jsonb;
  option_name text;
  option_value text;
  attribute_key text;
  attribute_value text;
  option_index int := 0;
  value_index int;
  attribute_index int := 0;
  active_option_count int;
  default_variant_id uuid;
begin
  if caller_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  select s.id into target_store
  from public.stores s
  join public.store_members sm on sm.store_id = s.id
  where sm.user_id = caller_id
  order by s.created_at, s.id
  limit 1;
  if target_store is null then
    raise exception using errcode = '42501', message = 'Store membership required';
  end if;
  if p_name is null or length(trim(p_name)) not between 2 and 160 then
    raise exception using errcode = '22023', message = 'Product name is required';
  end if;
  if p_product_type not in ('physical', 'digital', 'hybrid') then
    raise exception using errcode = '22023', message = 'Invalid product type';
  end if;
  if p_base_price_paise is null or p_base_price_paise < 0 or p_base_price_paise > 2000000000 then
    raise exception using errcode = '22023', message = 'Invalid base price';
  end if;
  if p_compare_at_price_paise is not null and (p_compare_at_price_paise < p_base_price_paise or p_compare_at_price_paise > 2000000000) then
    raise exception using errcode = '22023', message = 'Invalid compare-at price';
  end if;
  if p_initial_stock is null or p_initial_stock < 0 or p_initial_stock > 1000000000 then
    raise exception using errcode = '22023', message = 'Invalid opening stock';
  end if;
  if p_category_id is not null and not exists (
    select 1 from public.categories c
    where c.id = p_category_id and c.store_id = target_store and c.publication_status <> 'archived'
  ) then
    raise exception using errcode = '22023', message = 'Category belongs to another store or is archived';
  end if;
  if jsonb_typeof(coalesce(p_options, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_options, '[]'::jsonb)) > 5 then
    raise exception using errcode = '22023', message = 'Invalid product options';
  end if;
  if jsonb_typeof(coalesce(p_attributes, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_attributes, '[]'::jsonb)) > 30 then
    raise exception using errcode = '22023', message = 'Invalid product attributes';
  end if;

  insert into public.products (
    store_id, category_id, name, slug, description, product_type, is_digital,
    publication_status, is_active, base_price_paise, compare_at_price_paise,
    sku, inventory_tracking, available
  ) values (
    target_store, p_category_id, trim(p_name), lower(trim(p_slug)), nullif(trim(p_description), ''),
    p_product_type, p_product_type in ('digital', 'hybrid'), 'draft', false,
    p_base_price_paise, p_compare_at_price_paise, nullif(trim(p_sku), ''),
    coalesce(p_inventory_tracking, true), coalesce(p_available, true)
  ) returning id into new_product_id;

  for option_row in select value from jsonb_array_elements(coalesce(p_options, '[]'::jsonb)) loop
    option_name := nullif(trim(option_row ->> 'name'), '');
    if option_name is null or length(option_name) > 80 then
      raise exception using errcode = '22023', message = 'Invalid product option name';
    end if;
    if exists (select 1 from public.product_options where product_id = new_product_id and lower(name) = lower(option_name)) then
      raise exception using errcode = '23505', message = 'Duplicate product option name';
    end if;
    if jsonb_typeof(option_row -> 'values') <> 'array' or jsonb_array_length(option_row -> 'values') < 1 or jsonb_array_length(option_row -> 'values') > 30 then
      raise exception using errcode = '22023', message = 'Each product option needs 1 to 30 values';
    end if;
    insert into public.product_options(product_id, name, sort_order)
    values (new_product_id, option_name, option_index)
    returning id into new_option_id;
    value_index := 0;
    for value_row in select value from jsonb_array_elements(option_row -> 'values') loop
      option_value := nullif(trim(value_row #>> '{}'), '');
      if option_value is null or length(option_value) > 80 then
        raise exception using errcode = '22023', message = 'Invalid product option value';
      end if;
      if exists (select 1 from public.product_option_values where option_id = new_option_id and lower(value) = lower(option_value)) then
        raise exception using errcode = '23505', message = 'Duplicate product option value';
      end if;
      insert into public.product_option_values(option_id, value, sort_order)
      values (new_option_id, option_value, value_index);
      value_index := value_index + 1;
    end loop;
    option_index := option_index + 1;
  end loop;

  for attribute_row in select value from jsonb_array_elements(coalesce(p_attributes, '[]'::jsonb)) loop
    attribute_key := nullif(trim(attribute_row ->> 'key'), '');
    attribute_value := nullif(trim(attribute_row ->> 'value'), '');
    if attribute_key is null or length(attribute_key) > 80 or attribute_value is null or length(attribute_value) > 1000 then
      raise exception using errcode = '22023', message = 'Invalid product attribute';
    end if;
    if exists (select 1 from public.product_attributes where product_id = new_product_id and lower(key) = lower(attribute_key)) then
      raise exception using errcode = '23505', message = 'Duplicate product attribute name';
    end if;
    insert into public.product_attributes(product_id, key, value, is_public)
    values (new_product_id, attribute_key, attribute_value, coalesce((attribute_row ->> 'isPublic')::boolean, true));
    attribute_index := attribute_index + 1;
  end loop;

  perform public.generate_product_variants(new_product_id);
  select count(*) into active_option_count from public.product_options where product_id = new_product_id and is_active;
  if p_initial_stock > 0 then
    if active_option_count > 0 then
      raise exception using errcode = '22023', message = 'Opening stock is only supported before options are added';
    end if;
    select id into default_variant_id from public.product_variants
    where product_id = new_product_id and combination_key = 'default' and is_active;
    perform public.adjust_variant_inventory(default_variant_id, p_initial_stock, 'Opening stock');
  end if;
  return new_product_id;
end;
$$;
revoke all on function public.create_product_graph(text, text, text, text, uuid, int, int, text, boolean, boolean, jsonb, jsonb, int) from public;
grant execute on function public.create_product_graph(text, text, text, text, uuid, int, int, text, boolean, boolean, jsonb, jsonb, int) to authenticated;

create or replace function public.set_product_variant(
  p_variant_id uuid,
  p_sku text,
  p_price_paise int,
  p_compare_at_price_paise int,
  p_available boolean,
  p_is_active boolean,
  p_image_id uuid,
  p_option_value_ids uuid[] default '{}'
)
returns table (id uuid, product_id uuid, combination_key text, sku text, price_paise int, compare_at_price_paise int, stock int, available boolean, is_active boolean, is_default boolean, image_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_id uuid := (select auth.uid());
  target_product uuid;
  target_store uuid;
  option_count int;
  selected_count int := coalesce(array_length(p_option_value_ids, 1), 0);
  selected_option_count int;
  combo_key text := 'default';
  image_product uuid;
  v_option_value uuid;
begin
  select pv.product_id, p.store_id into target_product, target_store
  from public.product_variants pv join public.products p on p.id = pv.product_id
  where pv.id = p_variant_id;
  if target_product is null or not public.is_store_member(target_store) then
    raise exception using errcode = '42501', message = 'Variant does not belong to your store';
  end if;
  if p_price_paise is null or p_price_paise < 0 or (p_compare_at_price_paise is not null and p_compare_at_price_paise < p_price_paise) then
    raise exception using errcode = '22023', message = 'Invalid variant price';
  end if;
  select count(*) into option_count from public.product_options where product_options.product_id = target_product and is_active;
  if option_count = 0 and selected_count <> 0 then
    raise exception using errcode = '22023', message = 'A product without options uses a default variant';
  end if;
  if option_count > 0 then
    if selected_count <> option_count then
      raise exception using errcode = '22023', message = 'Choose one value for every active option';
    end if;
    select count(distinct pov.option_id) into selected_option_count
    from public.product_option_values pov
    join public.product_options po on po.id = pov.option_id
    where pov.id = any(p_option_value_ids) and po.product_id = target_product and pov.is_active and po.is_active;
    if selected_option_count <> option_count or exists (
      select 1 from unnest(p_option_value_ids) x where not exists (
        select 1 from public.product_option_values pov join public.product_options po on po.id = pov.option_id
        where pov.id = x and pov.is_active and po.is_active and po.product_id = target_product
      )
    ) then
      raise exception using errcode = '22023', message = 'Invalid option value combination';
    end if;
    select string_agg(po.id::text || '=' || pov.id::text, '|' order by po.sort_order, po.id)
    into combo_key
    from public.product_option_values pov join public.product_options po on po.id = pov.option_id
    where pov.id = any(p_option_value_ids);
  end if;
  if p_image_id is not null then
    select product_id into image_product from public.product_images where id = p_image_id;
    if image_product is null or image_product <> target_product then
      raise exception using errcode = '22023', message = 'Variant image belongs to another product';
    end if;
  end if;

  perform set_config('beevo.allow_variant_structure', 'true', true);
  update public.product_variants
  set combination_key = combo_key, is_default = (option_count = 0), sku = nullif(trim(p_sku), ''),
      price_paise = p_price_paise, compare_at_price_paise = p_compare_at_price_paise,
      available = p_available, is_active = p_is_active, image_id = p_image_id
  where product_variants.id = p_variant_id;

  delete from public.variant_option_values where variant_id = p_variant_id;
  if option_count > 0 then
    insert into public.variant_option_values(variant_id, option_value_id)
    select p_variant_id, x from unnest(p_option_value_ids) x;
  end if;

  return query select pv.id, pv.product_id, pv.combination_key, pv.sku, pv.price_paise,
    pv.compare_at_price_paise, pv.stock, pv.available, pv.is_active, pv.is_default, pv.image_id
  from public.product_variants pv where pv.id = p_variant_id;
end;
$$;
revoke all on function public.set_product_variant(uuid, text, int, int, boolean, boolean, uuid, uuid[]) from public;
grant execute on function public.set_product_variant(uuid, text, int, int, boolean, boolean, uuid, uuid[]) to authenticated;

create or replace function public.adjust_variant_inventory(
  p_variant_id uuid,
  p_delta int,
  p_reason text
)
returns table (variant_id uuid, product_id uuid, stock_before int, stock_after int, available boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_id uuid := (select auth.uid());
  target_product uuid;
  target_store uuid;
  before_stock int;
  after_stock int;
  tracking boolean;
  current_available boolean;
begin
  if p_delta is null or p_delta = 0 or p_delta > 1000000000 or p_delta < -1000000000 then
    raise exception using errcode = '22023', message = 'Inventory adjustment must be a non-zero safe integer';
  end if;
  if p_reason is null or length(trim(p_reason)) not between 1 and 160 then
    raise exception using errcode = '22023', message = 'Inventory reason is required';
  end if;
  select pv.product_id, p.store_id, p.inventory_tracking, pv.available, pv.stock
  into target_product, target_store, tracking, current_available, before_stock
  from public.product_variants pv join public.products p on p.id = pv.product_id
  where pv.id = p_variant_id for update;
  if target_product is null or not public.is_store_member(target_store) then
    raise exception using errcode = '42501', message = 'Variant does not belong to your store';
  end if;
  after_stock := before_stock + p_delta;
  if after_stock < 0 then raise exception using errcode = '22023', message = 'Inventory cannot become negative'; end if;
  if after_stock > 1000000000 then raise exception using errcode = '22023', message = 'Inventory exceeds the allowed maximum'; end if;
  perform set_config('beevo.allow_inventory_adjustment', 'true', true);
  update public.product_variants set stock = after_stock where id = p_variant_id;
  insert into public.inventory_changes(store_id, product_id, variant_id, delta, stock_before, stock_after, reason, actor_id)
  values (target_store, target_product, p_variant_id, p_delta, before_stock, after_stock, trim(p_reason), caller_id);
  return query select p_variant_id, target_product, before_stock, after_stock, current_available;
end;
$$;
revoke all on function public.adjust_variant_inventory(uuid, int, text) from public;
grant execute on function public.adjust_variant_inventory(uuid, int, text) to authenticated;

create or replace function public.set_product_publication(p_product_id uuid, p_status text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  target_store uuid;
  active_options int;
  valid_variant boolean;
begin
  select store_id into target_store from public.products where id = p_product_id for update;
  if target_store is null or not public.is_store_member(target_store) then
    raise exception using errcode = '42501', message = 'Product does not belong to your store';
  end if;
  if p_status not in ('draft', 'published', 'archived') then
    raise exception using errcode = '22023', message = 'Invalid product publication status';
  end if;
  if p_status = 'published' then
    select count(*) into active_options from public.product_options where product_id = p_product_id and is_active;
    if active_options = 0 then
        select exists (
          select 1 from public.product_variants v
          join public.products p on p.id = v.product_id
          where v.product_id = p_product_id and v.combination_key = 'default' and v.is_active and v.available
            and (p.inventory_tracking = false or v.stock > 0)
        ) into valid_variant;
    else
      select exists (
        select 1 from public.product_variants v
        join public.products p on p.id = v.product_id
        where v.product_id = p_product_id and v.is_active and v.available
          and (p.inventory_tracking = false or v.stock > 0)
          and (select count(*) from public.variant_option_values x where x.variant_id = v.id) = active_options
          and (select count(distinct pov.option_id) from public.variant_option_values x join public.product_option_values pov on pov.id = x.option_value_id where x.variant_id = v.id and pov.is_active) = active_options
      ) into valid_variant;
    end if;
    if not valid_variant then raise exception using errcode = '22023', message = 'Add a valid variant before publishing'; end if;
  end if;
  perform set_config('beevo.allow_product_publication', 'true', true);
  update public.products set publication_status = p_status, is_active = (p_status <> 'archived'), archived_at = case when p_status = 'archived' then now() else null end where id = p_product_id;
  return p_status;
end;
$$;
revoke all on function public.set_product_publication(uuid, text) from public;
grant execute on function public.set_product_publication(uuid, text) to authenticated;

create or replace function public.reorder_categories(p_store_id uuid, p_category_ids uuid[])
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  expected_count int;
  supplied_count int := coalesce(array_length(p_category_ids, 1), 0);
  category_id uuid;
  position int := 0;
begin
  if not public.is_store_member(p_store_id) then
    raise exception using errcode = '42501', message = 'Store membership required';
  end if;
  select count(*) into expected_count from public.categories where store_id = p_store_id and publication_status <> 'archived';
  if supplied_count <> expected_count or (select count(distinct item.value) from unnest(coalesce(p_category_ids, '{}'::uuid[])) as item(value)) <> expected_count or exists (
    select 1 from unnest(coalesce(p_category_ids, '{}'::uuid[])) as item(value)
    where not exists (select 1 from public.categories where id = item.value and store_id = p_store_id and publication_status <> 'archived')
  ) then
    raise exception using errcode = '22023', message = 'Category order must contain each active category exactly once';
  end if;
  foreach category_id in array coalesce(p_category_ids, '{}'::uuid[]) loop
    update public.categories set sort_order = position where id = category_id and store_id = p_store_id;
    position := position + 1;
  end loop;
  return true;
end;
$$;
revoke all on function public.reorder_categories(uuid, uuid[]) from public;
grant execute on function public.reorder_categories(uuid, uuid[]) to authenticated;

create or replace function public.set_category_publication(p_category_id uuid, p_status text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare target_store uuid;
begin
  select store_id into target_store from public.categories where id = p_category_id for update;
  if target_store is null or not public.is_store_member(target_store) then
    raise exception using errcode = '42501', message = 'Category does not belong to your store';
  end if;
  if p_status not in ('draft', 'published', 'archived') then
    raise exception using errcode = '22023', message = 'Invalid category publication status';
  end if;
  perform set_config('beevo.allow_category_publication', 'true', true);
  update public.categories
  set publication_status = p_status,
      archived_at = case when p_status = 'archived' then now() else null end
  where id = p_category_id;
  return p_status;
end;
$$;
revoke all on function public.set_category_publication(uuid, text) from public;
grant execute on function public.set_category_publication(uuid, text) to authenticated;

create or replace function public.archive_category(p_category_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare target_store uuid;
begin
  select store_id into target_store from public.categories where id = p_category_id for update;
  if target_store is null or not public.is_store_member(target_store) then raise exception using errcode = '42501', message = 'Category does not belong to your store'; end if;
  perform set_config('beevo.allow_category_publication', 'true', true);
  update public.categories set publication_status = 'archived', archived_at = now() where id = p_category_id;
  return true;
end;
$$;
revoke all on function public.archive_category(uuid) from public;
grant execute on function public.archive_category(uuid) to authenticated;

create or replace function public.archive_product_option(p_option_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare target_product uuid; target_store uuid;
begin
  select po.product_id, p.store_id into target_product, target_store
  from public.product_options po join public.products p on p.id = po.product_id where po.id = p_option_id for update;
  if target_product is null or not public.is_store_member(target_store) then raise exception using errcode = '42501', message = 'Option does not belong to your store'; end if;
  update public.product_options set is_active = false, archived_at = now() where id = p_option_id;
  update public.product_option_values set is_active = false, archived_at = now() where option_id = p_option_id;
  update public.product_variants v set is_active = false, available = false
  where v.product_id = target_product and exists (
    select 1 from public.variant_option_values x join public.product_option_values pov on pov.id = x.option_value_id
    where x.variant_id = v.id and pov.option_id = p_option_id
  );
  -- If this was the last active option, restore the optionless default
  -- combination so the seller can publish the product again. Set the trigger
  -- bypass before regeneration because that function updates stale variants.
  perform set_config('beevo.allow_variant_structure', 'true', true);
  perform public.generate_product_variants(target_product);
  if not exists (select 1 from public.product_options where product_id = target_product and is_active) then
    update public.product_variants
    set is_active = (combination_key = 'default'),
        available = case when combination_key = 'default' then true else available end,
        is_default = (combination_key = 'default')
    where product_id = target_product;
  end if;
  return true;
end;
$$;
revoke all on function public.archive_product_option(uuid) from public;
grant execute on function public.archive_product_option(uuid) to authenticated;

create or replace function public.replace_product_attributes(p_product_id uuid, p_attributes jsonb)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  target_store uuid;
  attribute_row jsonb;
  attribute_key text;
  attribute_value text;
  attribute_count int := 0;
begin
  select store_id into target_store from public.products where id = p_product_id for update;
  if target_store is null or not public.is_store_member(target_store) then
    raise exception using errcode = '42501', message = 'Product does not belong to your store';
  end if;
  if jsonb_typeof(coalesce(p_attributes, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_attributes, '[]'::jsonb)) > 30 then
    raise exception using errcode = '22023', message = 'Invalid product attributes';
  end if;
  delete from public.product_attributes where product_id = p_product_id;
  for attribute_row in select value from jsonb_array_elements(coalesce(p_attributes, '[]'::jsonb)) loop
    attribute_key := nullif(trim(attribute_row ->> 'key'), '');
    attribute_value := nullif(trim(attribute_row ->> 'value'), '');
    if attribute_key is null or length(attribute_key) > 80 or attribute_value is null or length(attribute_value) > 1000 then
      raise exception using errcode = '22023', message = 'Invalid product attribute';
    end if;
    if exists (select 1 from public.product_attributes where product_id = p_product_id and lower(key) = lower(attribute_key)) then
      raise exception using errcode = '23505', message = 'Duplicate product attribute name';
    end if;
    insert into public.product_attributes(product_id, key, value, is_public)
    values (p_product_id, attribute_key, attribute_value, coalesce((attribute_row ->> 'isPublic')::boolean, true));
    attribute_count := attribute_count + 1;
  end loop;
  return true;
end;
$$;
revoke all on function public.replace_product_attributes(uuid, jsonb) from public;
grant execute on function public.replace_product_attributes(uuid, jsonb) to authenticated;

create or replace function public.set_product_primary_image(p_product_id uuid, p_image_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare target_store uuid;
begin
  select store_id into target_store from public.products where id = p_product_id for update;
  if target_store is null or not public.is_store_member(target_store) then
    raise exception using errcode = '42501', message = 'Product does not belong to your store';
  end if;
  if p_image_id is not null and not exists (select 1 from public.product_images where id = p_image_id and product_id = p_product_id) then
    raise exception using errcode = '22023', message = 'Image does not belong to this product';
  end if;
  update public.product_images set is_primary = false where product_id = p_product_id;
  if p_image_id is not null then
    update public.product_images set is_primary = true where id = p_image_id and product_id = p_product_id;
  end if;
  return p_image_id;
end;
$$;
revoke all on function public.set_product_primary_image(uuid, uuid) from public;
grant execute on function public.set_product_primary_image(uuid, uuid) to authenticated;

create or replace function public.reorder_product_images(p_product_id uuid, p_image_ids uuid[])
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  target_store uuid;
  expected_count int;
  supplied_count int := coalesce(array_length(p_image_ids, 1), 0);
  image_id uuid;
  position int := 0;
begin
  select store_id into target_store from public.products where id = p_product_id for update;
  if target_store is null or not public.is_store_member(target_store) then
    raise exception using errcode = '42501', message = 'Product does not belong to your store';
  end if;
  select count(*) into expected_count from public.product_images where product_id = p_product_id;
  if supplied_count <> expected_count or (select count(distinct item.value) from unnest(coalesce(p_image_ids, '{}'::uuid[])) as item(value)) <> expected_count or exists (
    select 1 from unnest(coalesce(p_image_ids, '{}'::uuid[])) as item(value)
    where not exists (select 1 from public.product_images where id = item.value and product_id = p_product_id)
  ) then
    raise exception using errcode = '22023', message = 'Image order must contain each product image exactly once';
  end if;
  foreach image_id in array coalesce(p_image_ids, '{}'::uuid[]) loop
    update public.product_images set sort_order = position where id = image_id and product_id = p_product_id;
    position := position + 1;
  end loop;
  return true;
end;
$$;
revoke all on function public.reorder_product_images(uuid, uuid[]) from public;
grant execute on function public.reorder_product_images(uuid, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS updates and new policies
-- ---------------------------------------------------------------------------

alter table public.product_input_fields enable row level security;
alter table public.inventory_changes enable row level security;

-- Replace broad Phase 2 catalogue policies so destructive changes go through
-- the Phase 3 archive/RPC paths and public reads use publication state.
drop policy if exists categories_member_all on public.categories;
drop policy if exists categories_public_select on public.categories;
drop policy if exists products_member_all on public.products;
drop policy if exists products_public_select on public.products;
drop policy if exists product_options_member_all on public.product_options;
drop policy if exists product_options_public_select on public.product_options;
drop policy if exists product_option_values_member_all on public.product_option_values;
drop policy if exists product_option_values_public_select on public.product_option_values;
drop policy if exists product_variants_member_all on public.product_variants;
drop policy if exists product_variants_public_select on public.product_variants;
drop policy if exists variant_option_values_member_all on public.variant_option_values;
drop policy if exists variant_option_values_public_select on public.variant_option_values;
  drop policy if exists product_attributes_member_all on public.product_attributes;
  drop policy if exists product_attributes_public_select on public.product_attributes;
  drop policy if exists product_images_member_all on public.product_images;
  drop policy if exists product_images_public_select on public.product_images;
  drop policy if exists digital_assets_member_all on public.digital_assets;

-- Keep this migration safe to re-apply in a disposable project while policies
-- are being reviewed. The Phase 3 definitions below replace these names.
drop policy if exists categories_member_select on public.categories;
drop policy if exists categories_member_insert on public.categories;
drop policy if exists categories_member_update on public.categories;
drop policy if exists categories_public_select_phase3 on public.categories;
drop policy if exists products_member_select on public.products;
drop policy if exists products_member_update on public.products;
drop policy if exists products_public_select_phase3 on public.products;
drop policy if exists product_options_member_select on public.product_options;
drop policy if exists product_options_member_insert on public.product_options;
drop policy if exists product_options_member_update on public.product_options;
drop policy if exists product_options_public_select_phase3 on public.product_options;
drop policy if exists product_option_values_member_select on public.product_option_values;
drop policy if exists product_option_values_member_insert on public.product_option_values;
drop policy if exists product_option_values_member_update on public.product_option_values;
drop policy if exists product_option_values_public_select_phase3 on public.product_option_values;
drop policy if exists product_variants_member_select on public.product_variants;
drop policy if exists product_variants_public_select_phase3 on public.product_variants;
drop policy if exists variant_option_values_member_select on public.variant_option_values;
drop policy if exists variant_option_values_public_select_phase3 on public.variant_option_values;
drop policy if exists product_attributes_member_all_phase3 on public.product_attributes;
drop policy if exists product_attributes_public_select_phase3 on public.product_attributes;
drop policy if exists product_input_fields_member_all on public.product_input_fields;
drop policy if exists product_input_fields_public_select on public.product_input_fields;
drop policy if exists inventory_changes_member_select on public.inventory_changes;
drop policy if exists digital_assets_member_select on public.digital_assets;
drop policy if exists digital_assets_member_insert on public.digital_assets;
drop policy if exists digital_assets_member_update on public.digital_assets;
drop policy if exists digital_assets_member_delete on public.digital_assets;
drop policy if exists product_images_member_select on public.product_images;
drop policy if exists product_images_member_insert on public.product_images;
drop policy if exists product_images_member_update on public.product_images;
drop policy if exists product_images_member_delete on public.product_images;
drop policy if exists product_images_public_select_phase3 on public.product_images;

create policy categories_member_select on public.categories for select to authenticated using (public.is_store_member(store_id));
create policy categories_member_insert on public.categories for insert to authenticated with check (public.is_store_member(store_id));
create policy categories_member_update on public.categories for update to authenticated using (public.is_store_member(store_id)) with check (public.is_store_member(store_id));
create policy categories_public_select_phase3 on public.categories for select to anon, authenticated using (publication_status = 'published' and public.is_public_store(store_id));

create policy products_member_select on public.products for select to authenticated using (public.is_store_member(store_id));
-- Product rows are created only by create_product_graph() so the product,
-- options, attributes and opening variant are one transaction.
create policy products_member_update on public.products for update to authenticated using (public.is_store_member(store_id)) with check (public.is_store_member(store_id));
create policy products_public_select_phase3 on public.products for select to anon, authenticated using (public.is_public_product(id));

create policy product_options_member_select on public.product_options for select to authenticated using (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)));
create policy product_options_member_insert on public.product_options for insert to authenticated with check (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)));
create policy product_options_member_update on public.product_options for update to authenticated using (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id))) with check (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)));
create policy product_options_public_select_phase3 on public.product_options for select to anon, authenticated using (is_active and exists (select 1 from public.products p where p.id = product_id and public.is_public_product(p.id)));

create policy product_option_values_member_select on public.product_option_values for select to authenticated using (exists (select 1 from public.product_options po join public.products p on p.id = po.product_id where po.id = option_id and public.is_store_member(p.store_id)));
create policy product_option_values_member_insert on public.product_option_values for insert to authenticated with check (exists (select 1 from public.product_options po join public.products p on p.id = po.product_id where po.id = option_id and public.is_store_member(p.store_id)));
create policy product_option_values_member_update on public.product_option_values for update to authenticated using (exists (select 1 from public.product_options po join public.products p on p.id = po.product_id where po.id = option_id and public.is_store_member(p.store_id))) with check (exists (select 1 from public.product_options po join public.products p on p.id = po.product_id where po.id = option_id and public.is_store_member(p.store_id)));
create policy product_option_values_public_select_phase3 on public.product_option_values for select to anon, authenticated using (is_active and exists (select 1 from public.product_options po where po.id = option_id and po.is_active and exists (select 1 from public.products p where p.id = po.product_id and public.is_public_product(p.id))));

create policy product_variants_member_select on public.product_variants for select to authenticated using (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)));
-- No direct member INSERT/UPDATE/DELETE policy: variant structure, price and
-- stock changes go through the authenticated RPCs above.
drop policy if exists product_variants_member_update on public.product_variants;
create policy product_variants_public_select_phase3 on public.product_variants for select to anon, authenticated using (
  is_active and available and exists (
    select 1 from public.products p
    where p.id = product_id
      and public.is_public_product(p.id)
      and (p.inventory_tracking = false or stock > 0)
  )
);

create policy variant_option_values_member_select on public.variant_option_values for select to authenticated using (exists (select 1 from public.product_variants v join public.products p on p.id = v.product_id where v.id = variant_id and public.is_store_member(p.store_id)));
create policy variant_option_values_public_select_phase3 on public.variant_option_values for select to anon, authenticated using (exists (select 1 from public.product_variants v where v.id = variant_id and exists (select 1 from public.products p where p.id = v.product_id and public.is_public_product(p.id))));

create policy product_attributes_member_all_phase3 on public.product_attributes for all to authenticated using (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id))) with check (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)));
create policy product_attributes_public_select_phase3 on public.product_attributes for select to anon, authenticated using (is_public and exists (select 1 from public.products p where p.id = product_id and public.is_public_product(p.id)));

create policy product_input_fields_member_all on public.product_input_fields for all to authenticated
using (public.is_store_member(product_input_fields.store_id) and exists (select 1 from public.products p where p.id = product_input_fields.product_id and p.store_id = product_input_fields.store_id))
with check (public.is_store_member(product_input_fields.store_id) and exists (select 1 from public.products p where p.id = product_input_fields.product_id and p.store_id = product_input_fields.store_id));
create policy product_input_fields_public_select on public.product_input_fields for select to anon, authenticated using (
  is_active and exists (select 1 from public.products p where p.id = product_id and p.store_id = product_input_fields.store_id and public.is_public_product(p.id))
);

create policy inventory_changes_member_select on public.inventory_changes for select to authenticated using (public.is_store_member(store_id));
create policy digital_assets_member_select on public.digital_assets for select to authenticated using (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)));
create policy digital_assets_member_insert on public.digital_assets for insert to authenticated with check (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)));
create policy digital_assets_member_update on public.digital_assets for update to authenticated using (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id))) with check (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)));
create policy digital_assets_member_delete on public.digital_assets for delete to authenticated using (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)));

-- Product images stay private; members can manage only images attached to a
-- product in their store. Digital assets have no public policy by design.
create policy product_images_member_select on public.product_images for select to authenticated using (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)));
create policy product_images_member_insert on public.product_images for insert to authenticated with check (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)));
create policy product_images_member_update on public.product_images for update to authenticated using (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id))) with check (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)));
create policy product_images_member_delete on public.product_images for delete to authenticated using (exists (select 1 from public.products p where p.id = product_id and public.is_store_member(p.store_id)));
create policy product_images_public_select_phase3 on public.product_images for select to anon, authenticated using (false);

-- ---------------------------------------------------------------------------
-- Private media buckets and ownership policies
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public) values ('product-media', 'product-media', false)
on conflict (id) do update set name = excluded.name, public = false;
insert into storage.buckets (id, name, public) values ('digital-assets', 'digital-assets', false)
on conflict (id) do update set name = excluded.name, public = false;

drop policy if exists product_media_insert_member on storage.objects;
create policy product_media_insert_member on storage.objects for insert to authenticated with check (
  bucket_id = 'product-media' and (storage.foldername(name))[1] = any (select s.id::text from public.stores s where public.is_store_member(s.id))
);
drop policy if exists product_media_select_member on storage.objects;
create policy product_media_select_member on storage.objects for select to authenticated using (
  bucket_id = 'product-media' and (storage.foldername(name))[1] = any (select s.id::text from public.stores s where public.is_store_member(s.id))
);
drop policy if exists product_media_update_member on storage.objects;
create policy product_media_update_member on storage.objects for update to authenticated using (
  bucket_id = 'product-media' and (storage.foldername(name))[1] = any (select s.id::text from public.stores s where public.is_store_member(s.id))
) with check (
  bucket_id = 'product-media' and (storage.foldername(name))[1] = any (select s.id::text from public.stores s where public.is_store_member(s.id))
);
drop policy if exists product_media_delete_member on storage.objects;
create policy product_media_delete_member on storage.objects for delete to authenticated using (
  bucket_id = 'product-media' and (storage.foldername(name))[1] = any (select s.id::text from public.stores s where public.is_store_member(s.id))
);

drop policy if exists digital_assets_insert_member on storage.objects;
create policy digital_assets_insert_member on storage.objects for insert to authenticated with check (
  bucket_id = 'digital-assets' and (storage.foldername(name))[1] = any (select s.id::text from public.stores s where public.is_store_member(s.id))
);
drop policy if exists digital_assets_select_member on storage.objects;
create policy digital_assets_select_member on storage.objects for select to authenticated using (
  bucket_id = 'digital-assets' and (storage.foldername(name))[1] = any (select s.id::text from public.stores s where public.is_store_member(s.id))
);
drop policy if exists digital_assets_update_member on storage.objects;
create policy digital_assets_update_member on storage.objects for update to authenticated using (
  bucket_id = 'digital-assets' and (storage.foldername(name))[1] = any (select s.id::text from public.stores s where public.is_store_member(s.id))
) with check (
  bucket_id = 'digital-assets' and (storage.foldername(name))[1] = any (select s.id::text from public.stores s where public.is_store_member(s.id))
);
drop policy if exists digital_assets_delete_member on storage.objects;
create policy digital_assets_delete_member on storage.objects for delete to authenticated using (
  bucket_id = 'digital-assets' and (storage.foldername(name))[1] = any (select s.id::text from public.stores s where public.is_store_member(s.id))
);

comment on table public.inventory_changes is 'Immutable stock adjustment history. Phase 4 order confirmation, not carts or WhatsApp opens, may decrement stock.';
comment on table public.product_input_fields is 'Customer-provided informational fields; never part of product option/variant combinations.';
comment on column public.order_items.product_name_snapshot is 'Required for Phase 4 order creation so later product edits do not change historical orders.';
