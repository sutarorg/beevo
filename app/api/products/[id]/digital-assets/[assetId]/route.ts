import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { removeMedia } from "@/lib/server/media-storage";

type Params = { params: Promise<{ id: string; assetId: string }> };

export async function DELETE(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id, assetId } = await params; const context = await getStoreContext({ requireActive: true });
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before managing digital assets.", 403, "email_not_verified");
    if (context.errorCode === "subscription_required") return jsonError("An active subscription is required for this workspace.", 402, "subscription_required");
    if (context.errorCode === "subscription_read_failed") return jsonError("We could not verify your subscription access.", 503, "subscription_read_failed");
    if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed");
    if (!context.store) return jsonError("Create your store first.", 404, context.errorCode ?? "store_missing");
    const { data: product } = await context.supabase.from("products").select("id").eq("id", id).eq("store_id", context.store.id).maybeSingle();
    if (!product) return jsonError("Product not found.", 404, "product_not_found");
    const { data: asset } = await context.supabase.from("digital_assets").select("*").eq("id", assetId).eq("product_id", id).maybeSingle();
    if (!asset) return jsonError("Digital asset not found.", 404, "digital_asset_not_found");
    const { error: metadataError } = await context.supabase.from("digital_assets").update({ is_active: false }).eq("id", assetId).eq("product_id", id);
    if (metadataError) return jsonError("We could not archive the digital asset metadata.", 400, "digital_asset_archive_failed");
    let storageCleanupPending = false;
    try { await removeMedia(context.supabase, asset.storage_bucket, asset.storage_path); } catch (error) { storageCleanupPending = true; console.error("digital asset storage cleanup failed", error); }
    return jsonOk({ ok: true, deleted: true, storageCleanupPending });
  } catch (error) { console.error("digital asset DELETE failed", error); return jsonError("We could not remove that digital asset.", 500, "digital_asset_delete_failed"); }
}
