import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { createSignedMediaUrl, removeMedia } from "@/lib/server/media-storage";
import { InputError } from "@/lib/validation";

type Params = { params: Promise<{ id: string; mediaId: string }> };

async function mediaContext(productId: string, mediaId: string) {
  const context = await getStoreContext({ requireActive: true });
  if (!context.user) return { context, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  if (context.errorCode === "email_not_verified") return { context, response: jsonError("Verify your email before managing product media.", 403, "email_not_verified") };
  if (context.errorCode === "subscription_required") return { context, response: jsonError("An active subscription is required for this workspace.", 402, "subscription_required") };
  if (context.errorCode === "subscription_read_failed") return { context, response: jsonError("We could not verify your subscription access.", 503, "subscription_read_failed") };
  if (context.errorCode === "store_read_failed") return { context, response: jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed") };
  if (!context.store) return { context, response: jsonError("Create your store first.", 404, context.errorCode ?? "store_missing") };
  const { data: product } = await context.supabase.from("products").select("id").eq("id", productId).eq("store_id", context.store.id).maybeSingle();
  const { data: media } = await context.supabase.from("product_images").select("*").eq("id", mediaId).eq("product_id", productId).maybeSingle();
  if (!product || !media) return { context, response: jsonError("Product media not found.", 404, "media_not_found") };
  return { context, media, response: null };
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const { id, mediaId } = await params;
    const result = await mediaContext(id, mediaId);
    if (result.response) return result.response;
    const body = await request.json() as Record<string, unknown>;
    if (body.isPrimary !== undefined && typeof body.isPrimary !== "boolean") throw new InputError("Primary media flag must be boolean", "isPrimary");
    if (body.isPrimary === true) {
      const { error } = await result.context.supabase.rpc("set_product_primary_image", { p_product_id: id, p_image_id: mediaId });
      if (error) return jsonError("We could not select primary media.", 400, "media_primary_failed");
    }
    if (typeof body.altText === "string") {
      const { error } = await result.context.supabase.from("product_images").update({ alt_text: body.altText.trim().slice(0, 180) || null }).eq("id", mediaId).eq("product_id", id);
      if (error) return jsonError("We could not update media text.", 400, "media_update_failed");
    }
    const { data: updated, error: readError } = await result.context.supabase.from("product_images").select("*").eq("id", mediaId).single();
    if (readError || !updated) return jsonError("We could not read the updated media.", 500, "media_read_failed");
    let signedUrl: string | null = null;
    try { signedUrl = await createSignedMediaUrl(result.context.supabase, updated.storage_bucket, updated.storage_path, 900); } catch { /* truthful unavailable URL */ }
    return jsonOk({ media: { ...updated, signed_url: signedUrl } });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    console.error("product media item PATCH failed", error);
    return jsonError("We could not update product media.", 500, "media_update_failed");
  }
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(_request);
  if (csrfError) return csrfError;
  try {
    const { id, mediaId } = await params;
    const result = await mediaContext(id, mediaId);
    if (result.response) return result.response;
    const { error: metadataError } = await result.context.supabase.from("product_images").delete().eq("id", mediaId).eq("product_id", id);
    if (metadataError) return jsonError("We could not remove media metadata.", 400, "media_delete_failed");
    let storageCleanupPending = false;
    try { await removeMedia(result.context.supabase, result.media.storage_bucket, result.media.storage_path); }
    catch (error) { storageCleanupPending = true; console.error("product media storage cleanup failed", error); }
    if (result.media.is_primary) {
      const { data: next } = await result.context.supabase.from("product_images").select("id").eq("product_id", id).order("sort_order").order("created_at").limit(1).maybeSingle();
      const { error: primaryError } = await result.context.supabase.rpc("set_product_primary_image", { p_product_id: id, p_image_id: next?.id ?? null });
      if (primaryError) return jsonError("Media was removed, but the next primary item could not be selected.", 500, "media_primary_failed");
    }
    return jsonOk({ ok: true, deleted: true, storageCleanupPending });
  } catch (error) {
    console.error("product media item DELETE failed", error);
    return jsonError("We could not remove product media.", 500, "media_delete_failed");
  }
}
