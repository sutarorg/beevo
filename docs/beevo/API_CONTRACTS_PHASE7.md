# BEEVO Phase 7 API contract — public product images

## `GET /api/storefront/images/{imageId}/`

This is a same-origin browser image endpoint, not a public Supabase Storage URL.

### Success

- `200 OK`
- `Content-Type`: `image/jpeg`, `image/png` or `image/webp` from validated metadata
- `Content-Disposition: inline`
- short cache policy suitable for an eligible catalogue image
- `x-request-id` response header
- body is the image bytes only

### Eligibility

The server requires an image row in `product-media`, a parent product whose generated path prefix matches its store/product, and `is_public_product(product_id) = true`. The latter covers public store lifecycle/subscription, published/active/available product and a sellable active variant. Eligibility is checked per request; a seller session cannot widen it.

### Error contract

| Status | Code | Message |
|---|---|---|
| 404 | `image_not_found` | `Image not found.` |
| 404 | `image_unavailable` | `Image is temporarily unavailable.` |
| 503 | `image_delivery_unavailable` | `Image is temporarily unavailable.` |

Errors are JSON `{ error: { code, message, request_id } }`, include `x-request-id`, and are `no-store`. They never contain the Storage path, service-role key, SQL/provider error or seller/private metadata.

## Metadata RPC

`get_public_product_images(uuid[])` is the database boundary consumed by public server-rendered catalogue code. It returns safe image metadata and a same-origin route URL is constructed in `lib/server/storefront.ts`. It never returns a signed URL or private Storage path. Apply migration 007 before enabling public image acceptance.
