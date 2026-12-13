-- BEEVO Phase 6 — final database hardening
-- Apply after 001_initial_schema.sql through 005_phase5_platform_business_systems.sql.
-- These guards close cross-table consistency paths that are not expressible as
-- ordinary single-column foreign keys. They do not change the public order,
-- payment or media model.

-- A product category must belong to the same store as the product. The API and
-- product-creation RPC already validate this; the trigger protects direct
-- authenticated table updates and future server code as well.
create or replace function public.protect_product_category_store()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  category_store_id uuid;
begin
  if new.category_id is null then
    return new;
  end if;
  select c.store_id into category_store_id
  from public.categories c
  where c.id = new.category_id;
  if category_store_id is null or category_store_id <> new.store_id then
    raise exception using errcode = '23514', message = 'Product category must belong to the product store';
  end if;
  return new;
end;
$$;
drop trigger if exists products_category_store_guard on public.products;
create trigger products_category_store_guard
before insert or update of store_id, category_id on public.products
for each row execute function public.protect_product_category_store();

-- The denormalized store_id on customer-input fields and inventory history is
-- retained for tenant indexes/policies, but may not disagree with its parent
-- product/variant.
create or replace function public.protect_input_field_store_consistency()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  product_store_id uuid;
begin
  select p.store_id into product_store_id
  from public.products p
  where p.id = new.product_id;
  if product_store_id is null or product_store_id <> new.store_id then
    raise exception using errcode = '23514', message = 'Input field must belong to the product store';
  end if;
  return new;
end;
$$;
drop trigger if exists product_input_fields_store_guard on public.product_input_fields;
create trigger product_input_fields_store_guard
before insert or update of store_id, product_id on public.product_input_fields
for each row execute function public.protect_input_field_store_consistency();

create or replace function public.protect_inventory_store_consistency()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  product_store_id uuid;
  variant_product_id uuid;
begin
  select p.store_id into product_store_id
  from public.products p
  where p.id = new.product_id;
  select v.product_id into variant_product_id
  from public.product_variants v
  where v.id = new.variant_id;
  if product_store_id is null or product_store_id <> new.store_id
     or variant_product_id is null or variant_product_id <> new.product_id then
    raise exception using errcode = '23514', message = 'Inventory history parent rows must share a store';
  end if;
  return new;
end;
$$;
drop trigger if exists inventory_changes_store_guard on public.inventory_changes;
create trigger inventory_changes_store_guard
before insert or update on public.inventory_changes
for each row execute function public.protect_inventory_store_consistency();

-- The plan catalogue is a fixed product decision, not an editable merchant
-- table. The Phase 5 check constraint validates row values; this trigger also
-- prevents deleting a fixed term or inserting a free/trial term later.
create or replace function public.protect_fixed_plan_catalog()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = '42501', message = 'BEEVO subscription plans are fixed';
  end if;
  if (new.id, new.name, new.months, new.price_paise) not in (
    ('monthly', '1 Month', 1, 29900),
    ('quarterly', '3 Months', 3, 79900),
    ('annual', '12 Months', 12, 249900)
  ) then
    raise exception using errcode = '23514', message = 'Only the fixed BEEVO subscription plans are allowed';
  end if;
  return new;
end;
$$;
drop trigger if exists subscription_plans_fixed_catalog_guard on public.subscription_plans;
create trigger subscription_plans_fixed_catalog_guard
before insert or update or delete on public.subscription_plans
for each row execute function public.protect_fixed_plan_catalog();

comment on trigger products_category_store_guard on public.products is
'Phase 6 tenant-integrity guard: a product category must share the product store.';
comment on trigger product_input_fields_store_guard on public.product_input_fields is
'Phase 6 tenant-integrity guard: denormalized store_id must match the product.';
comment on trigger inventory_changes_store_guard on public.inventory_changes is
'Phase 6 audit-integrity guard: inventory history must match product, variant and store.';
comment on trigger subscription_plans_fixed_catalog_guard on public.subscription_plans is
'Phase 6 fixed catalogue guard: only monthly, quarterly and annual paid terms exist.';
