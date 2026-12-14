# BEEVO Phase 7 — eligible public product-image delivery

Migration `007_public_product_image_delivery.sql` follows 001–006. It is source-reviewed and included in the release candidate, but it has not been applied to a live Supabase project in this sandbox.

## RPC boundary

`public.get_public_product_images(target_product_ids uuid[])` is `STABLE`, `SECURITY DEFINER` and uses `SET search_path = public`. It returns only:

- image ID and parent product ID;
- sort order and primary flag;
- validated MIME type and dimensions.

It filters through `public.is_public_product(product_id)`, which includes product publication/availability, eligible store lifecycle/subscription and at least one sellable variant. The function does **not** return `storage_path`, `storage_bucket`, original filename or digital-asset fields. `EXECUTE` is granted to `anon` and `authenticated`; all other function privileges are revoked.

## Server delivery boundary

`app/api/storefront/images/[imageId]/route.ts` uses the server-only service-role client because the source object is intentionally invisible to anonymous RLS. It independently:

1. reads the image metadata and requires `product-media`;
2. reads the parent product and requires the generated `{store_id}/products/{product_id}/` path prefix;
3. calls `is_public_product` again;
4. downloads from the private bucket and streams only an allowed image MIME type.

Missing, ineligible, malformed and unavailable images use generic responses. The route emits a bounded request ID and redacted operational logs; it does not redirect to a signed URL or expose the private object path. Digital assets remain seller-only.

## Required live checks

In an isolated project, apply 007 after 006 and verify function grants, private bucket flags, anonymous direct Storage denial, eligible image success, draft/expired/unavailable/cross-tenant image denial, deleted-object behavior, cache headers and service-role key placement. Source review and local fail-closed HTTP behavior are not a live RLS/Storage result.
