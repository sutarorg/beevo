import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { jsonError } from "@/lib/http";
import { logServerError, requestIdFrom } from "@/lib/observability";

type Params = { params: Promise<{ imageId: string }> };

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const EXTENSION_TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

function safeImageContentType(mimeType: string | null, storagePath: string) {
  if (mimeType && IMAGE_TYPES.has(mimeType)) return mimeType;
  const extension = storagePath.toLowerCase().split(".").pop() ?? "";
  return EXTENSION_TYPES[extension] ?? null;
}

/**
 * Deliver an eligible storefront image without exposing the private Storage
 * bucket or its object path. The service-role client is server-only and every
 * request repeats the database publication/availability check.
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
      .select("id,product_id,storage_bucket,storage_path,mime_type")
      .eq("id", imageId)
      .maybeSingle();
    if (imageError || !image || image.storage_bucket !== "product-media") return jsonError("Image not found.", 404, "image_not_found", undefined, requestId);

    const { data: product, error: productError } = await admin
      .from("products")
      .select("id,store_id")
      .eq("id", image.product_id)
      .maybeSingle();
    if (productError || !product) return jsonError("Image not found.", 404, "image_not_found", undefined, requestId);

    // The path check protects against a corrupted/malicious metadata row being
    // used as a cross-tenant Storage oracle, even though normal writes are RLS
    // protected and generated under this prefix.
    const expectedPrefix = `${product.store_id}/products/${product.id}/`;
    if (!image.storage_path.startsWith(expectedPrefix) || image.storage_path.includes("..")) return jsonError("Image not found.", 404, "image_not_found", undefined, requestId);

    const { data: eligible, error: eligibilityError } = await admin.rpc("is_public_product", { target_product_id: product.id });
    if (eligibilityError || !eligible) return jsonError("Image not found.", 404, "image_not_found", undefined, requestId);

    const contentType = safeImageContentType(image.mime_type, image.storage_path);
    if (!contentType) return jsonError("Image is temporarily unavailable.", 404, "image_unavailable", undefined, requestId);
    const { data: file, error: downloadError } = await admin.storage.from("product-media").download(image.storage_path);
    if (downloadError || !file) {
      if (downloadError) logServerError("storefront_image_download_failed", requestId, downloadError, { image_id: image.id });
      return jsonError("Image is temporarily unavailable.", 404, "image_unavailable", undefined, requestId);
    }

    return new NextResponse(file, {
      status: 200,
      headers: {
        "content-type": contentType,
        "content-disposition": "inline",
        "cache-control": "public, max-age=60, s-maxage=300, stale-while-revalidate=86400",
        "etag": `\"${image.id}\"`,
        "x-content-type-options": "nosniff",
        "x-request-id": requestId,
      },
    });
  } catch (error) {
    logServerError("storefront_image_route_failed", requestId, error);
    return jsonError("Image is temporarily unavailable.", 503, "image_delivery_unavailable", undefined, requestId);
  }
}
