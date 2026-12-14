-- BEEVO Phase 7 — eligible public product-image metadata
-- Product-media objects remain in the private product-media bucket. This
-- SECURITY DEFINER function exposes only the metadata needed to render an
-- eligible storefront; the server image route performs the private Storage
-- download after re-checking publication eligibility.

create or replace function public.get_public_product_images(target_product_ids uuid[])
returns table (
  id uuid,
  product_id uuid,
  sort_order integer,
  is_primary boolean,
  mime_type text,
  width integer,
  height integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    image.id,
    image.product_id,
    image.sort_order,
    image.is_primary,
    image.mime_type,
    image.width,
    image.height
  from public.product_images image
  where image.product_id = any(coalesce(target_product_ids, '{}'::uuid[]))
    and public.is_public_product(image.product_id)
  order by image.product_id, image.sort_order, image.created_at, image.id;
$$;

revoke all on function public.get_public_product_images(uuid[]) from public;
grant execute on function public.get_public_product_images(uuid[]) to anon, authenticated;

comment on function public.get_public_product_images(uuid[]) is
'Public product-image metadata only. Private Storage paths and seller originals never cross this RPC boundary; the server delivery route re-checks eligibility before downloading.';
