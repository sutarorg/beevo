import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { jsonError } from "@/lib/http";
import { isR2Bucket, mediaBodyStream, readMedia } from "@/lib/server/media-storage";
import { requestIdFrom } from "@/lib/observability";

type Props = { params: Promise<{ slug: string }> };
const TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: Props) {
  const requestId = requestIdFrom(request);
  try {
    const { slug } = await params;
    const admin = createAdminClient();
    const { data: store, error } = await admin.from("stores").select("id,slug,logo_path,logo_storage_bucket").eq("slug", slug.toLowerCase()).maybeSingle();
    if (error || !store?.logo_path || !store.logo_storage_bucket) return jsonError("Logo not found.", 404, "logo_not_found", undefined, requestId);
    const { data: eligible, error: eligibilityError } = await admin.rpc("is_public_store", { target_store_id: store.id });
    if (eligibilityError || !eligible) return jsonError("Logo not found.", 404, "logo_not_found", undefined, requestId);
    const expectedPrefix = isR2Bucket(store.logo_storage_bucket) ? `stores/${store.id}/logo/` : `${store.id}/logo-`;
    if (!store.logo_path.startsWith(expectedPrefix) || store.logo_path.includes("..")) return jsonError("Logo not found.", 404, "logo_not_found", undefined, requestId);
    const extension = store.logo_path.toLowerCase().split(".").pop() ?? "";
    const contentType = TYPES[extension];
    if (!contentType) return jsonError("Logo not found.", 404, "logo_not_found", undefined, requestId);
    const media = await readMedia(admin, store.logo_storage_bucket, store.logo_path);
    const headers = new Headers({ "content-type": contentType, "content-disposition": "inline", "cache-control": "public, max-age=60, s-maxage=300, stale-while-revalidate=86400", "x-content-type-options": "nosniff", "x-request-id": requestId });
    if (media.contentLength !== null) headers.set("content-length", String(media.contentLength));
    return new NextResponse(mediaBodyStream(media.body), { status: 200, headers });
  } catch (error) {
    console.error("public logo delivery failed", { requestId, error });
    return jsonError("Logo is temporarily unavailable.", 503, "logo_delivery_unavailable", undefined, requestId);
  }
}
