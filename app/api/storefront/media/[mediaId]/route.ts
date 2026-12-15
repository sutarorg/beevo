import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { jsonError } from "@/lib/http";
import { isR2Bucket, mediaBodyStream, readMedia } from "@/lib/server/media-storage";
import { requestIdFrom } from "@/lib/observability";

type Params = { params: Promise<{ mediaId: string }> };
const SAFE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime", "video/webm"]);

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: Params) {
  const requestId = requestIdFrom(request);
  try {
    const { mediaId } = await params;
    const admin = createAdminClient();
    const { data: media, error } = await admin.from("product_images").select("id,product_id,storage_bucket,storage_path,mime_type,media_type").eq("id", mediaId).maybeSingle();
    if (error || !media || !["product-media", "r2-media"].includes(media.storage_bucket) || !["image", "video"].includes(media.media_type ?? "image")) return jsonError("Media not found.", 404, "media_not_found", undefined, requestId);
    if ((media.media_type ?? "image") === "video" && !media.mime_type?.startsWith("video/")) return jsonError("Media not found.", 404, "media_not_found", undefined, requestId);
    if ((media.media_type ?? "image") === "image" && media.mime_type?.startsWith("video/")) return jsonError("Media not found.", 404, "media_not_found", undefined, requestId);
    const { data: product } = await admin.from("products").select("id,store_id").eq("id", media.product_id).maybeSingle();
    if (!product) return jsonError("Media not found.", 404, "media_not_found", undefined, requestId);
    const expectedPrefix = isR2Bucket(media.storage_bucket) ? `stores/${product.store_id}/products/${product.id}/` : `${product.store_id}/products/${product.id}/`;
    if (!media.storage_path.startsWith(expectedPrefix) || media.storage_path.includes("..")) return jsonError("Media not found.", 404, "media_not_found", undefined, requestId);
    const { data: publicRows, error: publicError } = await admin.rpc("get_public_product_images", { target_product_ids: [product.id] });
    if (publicError || !Array.isArray(publicRows) || !publicRows.some((row: { id?: string }) => row.id === media.id)) return jsonError("Media not found.", 404, "media_not_found", undefined, requestId);
    const contentType = SAFE_TYPES.has(media.mime_type ?? "") ? media.mime_type : null;
    if (!contentType) return jsonError("Media is temporarily unavailable.", 404, "media_unavailable", undefined, requestId);
    const file = await readMedia(admin, media.storage_bucket, media.storage_path);
    const headers = new Headers({ "content-type": contentType, "content-disposition": "inline", "cache-control": "public, max-age=60, s-maxage=300, stale-while-revalidate=86400", "etag": `\"${media.id}\"`, "x-content-type-options": "nosniff", "x-request-id": requestId });
    if (file.contentLength !== null) headers.set("content-length", String(file.contentLength));
    return new NextResponse(mediaBodyStream(file.body), { status: 200, headers });
  } catch (error) {
    console.error("storefront media delivery failed", { requestId, error });
    return jsonError("Media is temporarily unavailable.", 503, "media_delivery_unavailable", undefined, requestId);
  }
}
