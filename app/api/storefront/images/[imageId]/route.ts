import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { jsonError } from "@/lib/http";
import { logServerError, requestIdFrom } from "@/lib/observability";
import { isR2Bucket, mediaBodyStream, readMedia } from "@/lib/server/media-storage";

type Params = { params: Promise<{ imageId: string }> };

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const EXTENSION_TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

function safeImageContentType(mimeType: string | null, storagePath: string) {
  if (mimeType && IMAGE_TYPES.has(mimeType)) return mimeType;
  const extension = storagePath.toLowerCase().split(".").pop() ?? "";
  return EXTENSION_TYPES[extension] ?? null;
}

/**
 * Deliver an eligible storefront image without exposing a private Storage/R2
 * object path. The server-only client repeats the publication check on every
 * request; R2 is never made public just to serve storefront images.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: Params) {
  const requestId = requestIdFrom(request);
  try {
    const { imageId } = await params;
    const admin = createAdminClient();
    const { data: image, error: imageError } = await admin
      .from("product_images")
      .select("id,product_id,storage_bucket,storage_path,mime_type,media_type,updated_at")
      .eq("id", imageId)
      .maybeSingle();
    if (imageError || !image || !["product-media", "r2-media"].includes(image.storage_bucket)) return jsonError("Image not found.", 404, "image_not_found", undefined, requestId);

    const { data: product, error: productError } = await admin
      .from("products")
      .select("id,store_id")
      .eq("id", image.product_id)
      .maybeSingle();
    if (productError || !product) return jsonError("Image not found.", 404, "image_not_found", undefined, requestId);

    // The path check protects against a corrupted metadata row being used as a
    // cross-tenant Storage/R2 oracle.
    const expectedPrefix = isR2Bucket(image.storage_bucket)
      ? `stores/${product.store_id}/products/${product.id}/`
      : `${product.store_id}/products/${product.id}/`;
    if (!image.storage_path.startsWith(expectedPrefix) || image.storage_path.includes("..")) return jsonError("Image not found.", 404, "image_not_found", undefined, requestId);

    const { data: publicRows, error: publicError } = await admin.rpc("get_public_product_images", { target_product_ids: [product.id] });
    if (publicError || !Array.isArray(publicRows) || !publicRows.some((row: { id?: string }) => row.id === image.id)) return jsonError("Image not found.", 404, "image_not_found", undefined, requestId);

    if (image.media_type && image.media_type !== "image") return jsonError("Image not found.", 404, "image_not_found", undefined, requestId);
    const contentType = safeImageContentType(image.mime_type, image.storage_path);
    if (!contentType) return jsonError("Image is temporarily unavailable.", 404, "image_unavailable", undefined, requestId);
    const file = await readMedia(admin, image.storage_bucket, image.storage_path);
    const headers = new Headers({
      "content-type": contentType,
      "content-disposition": "inline",
      "cache-control": "public, max-age=60, s-maxage=300, stale-while-revalidate=86400",
      "etag": `\"${image.id}\"`,
      "x-content-type-options": "nosniff",
      "x-request-id": requestId,
    });
    if (file.contentLength !== null) headers.set("content-length", String(file.contentLength));
    return new NextResponse(mediaBodyStream(file.body), { status: 200, headers });
  } catch (error) {
    logServerError("storefront_image_route_failed", requestId, error);
    return jsonError("Image is temporarily unavailable.", 503, "image_delivery_unavailable", undefined, requestId);
  }
}
