import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { createSignedMediaUrl, isR2Bucket, removeMedia, uploadBucket, uploadMedia } from "@/lib/server/media-storage";
import { detectImage, isUploadFile, safeOriginalFilename } from "@/lib/media";
import { MAX_IMAGE_BYTES } from "@/lib/products";
import { InputError } from "@/lib/validation";

type Params = { params: Promise<{ id: string; imageId: string }> };

async function imageContext(productId: string, imageId: string) {
  const context = await getStoreContext({ requireActive: true });
  if (!context.user) return { context, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  if (context.errorCode === "email_not_verified") return { context, response: jsonError("Verify your email before managing product media.", 403, "email_not_verified") };
  if (context.errorCode === "subscription_required") return { context, response: jsonError("An active subscription is required for this workspace.", 402, "subscription_required") };
  if (context.errorCode === "subscription_read_failed") return { context, response: jsonError("We could not verify your subscription access.", 503, "subscription_read_failed") };
  if (context.errorCode === "store_read_failed") return { context, response: jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed") };
  if (!context.store) return { context, response: jsonError("Create your store first.", 404, context.errorCode ?? "store_missing") };
  const { data: image } = await context.supabase.from("product_images").select("*").eq("id", imageId).eq("product_id", productId).maybeSingle();
  const { data: product } = await context.supabase.from("products").select("id").eq("id", productId).eq("store_id", context.store.id).maybeSingle();
  if (!image || !product) return { context, response: jsonError("Product image not found.", 404, "image_not_found") };
  return { context, image, response: null };
}

async function setPrimary(context: any, productId: string, imageId: string) {
  const { error } = await context.supabase.rpc("set_product_primary_image", { p_product_id: productId, p_image_id: imageId });
  return error;
}

async function signedUrl(context: any, bucket: string, path: string) {
  try { return await createSignedMediaUrl(context.supabase, bucket, path, 3600); } catch { return null; }
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id, imageId } = await params; const result = await imageContext(id, imageId); if (result.response) return result.response;
    const body = await request.json() as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (body.sortOrder !== undefined) { const sortOrder = Number(body.sortOrder); if (!Number.isInteger(sortOrder) || sortOrder < 0) throw new InputError("Image order must be a non-negative whole number", "sortOrder"); updates.sort_order = sortOrder; }
    if (body.isPrimary === true) {
      const primaryError = await setPrimary(result.context, id, imageId);
      if (primaryError) return jsonError("We could not select the primary image.", 400, "image_primary_failed");
    } else if (body.isPrimary === false) updates.is_primary = false;
    if (Object.keys(updates).length) {
      const { error } = await result.context.supabase.from("product_images").update(updates).eq("id", imageId).eq("product_id", id);
      if (error) return jsonError("We could not update image metadata.", 400, "image_update_failed");
    }
    const { data: updated, error: readError } = await result.context.supabase.from("product_images").select("*").eq("id", imageId).single();
    if (readError || !updated) return jsonError("We could not read the updated image.", 500, "image_read_failed");
    return jsonOk({ image: { ...updated, signed_url: await signedUrl(result.context, updated.storage_bucket, updated.storage_path) } });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    console.error("image PATCH failed", error);
    return jsonError("We could not update that image.", 500, "image_update_failed");
  }
}

export async function PUT(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id, imageId } = await params; const result = await imageContext(id, imageId); if (result.response) return result.response;
    const form = await request.formData(); const file = form.get("file");
    if (!isUploadFile(file)) return jsonError("Choose a replacement image.", 400, "image_missing", "file");
    if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) throw new InputError("Image must be larger than 0 bytes and no more than 6 MB", "file");
    const bytes = Buffer.from(await file.arrayBuffer()); const detected = detectImage(bytes, bytes.length);
    const storageBucket = uploadBucket("product-media");
    const path = isR2Bucket(storageBucket)
      ? `stores/${result.context.store!.id}/products/${id}/images/${crypto.randomUUID()}.${detected.extension}`
      : `${result.context.store!.id}/products/${id}/${crypto.randomUUID()}.${detected.extension}`;
    try {
      await uploadMedia(result.context.supabase, storageBucket, path, bytes, detected.mimeType);
    } catch {
      return jsonError("We could not upload the replacement image.", 400, "image_upload_failed");
    }
    const { data: updated, error: updateError } = await result.context.supabase.from("product_images").update({ storage_path: path, storage_bucket: storageBucket, original_filename: safeOriginalFilename(file.name), mime_type: detected.mimeType, file_size_bytes: bytes.length, width: detected.width, height: detected.height }).eq("id", imageId).eq("product_id", id).select("*").single();
    if (updateError || !updated) { try { await removeMedia(result.context.supabase, storageBucket, path); } catch (cleanupError) { console.error("replacement image cleanup failed", cleanupError); } return jsonError("We could not save the replacement image.", 400, "image_replace_failed"); }
    try { await removeMedia(result.context.supabase, result.image.storage_bucket, result.image.storage_path); } catch (cleanupError) { console.error("previous image cleanup failed", cleanupError); }
    return jsonOk({ image: { ...updated, signed_url: await signedUrl(result.context, updated.storage_bucket, updated.storage_path) } });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof Error && /R2 configuration/i.test(error.message)) return jsonError("Image storage is not configured on this environment yet.", 503, "image_storage_not_configured");
    console.error("image PUT failed", error);
    return jsonError("We could not replace that image.", 500, "image_replace_failed");
  }
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id, imageId } = await params; const result = await imageContext(id, imageId); if (result.response) return result.response;
    const { error: metadataError } = await result.context.supabase.from("product_images").delete().eq("id", imageId).eq("product_id", id);
    if (metadataError) return jsonError("We could not remove the image metadata.", 400, "image_metadata_delete_failed");
    let storageError = false;
    try { await removeMedia(result.context.supabase, result.image.storage_bucket, result.image.storage_path); } catch (error) { storageError = true; console.error("image storage cleanup failed", error); }
    if (result.image.is_primary) {
      const { data: nextImage } = await result.context.supabase.from("product_images").select("id").eq("product_id", id).order("sort_order").order("created_at").limit(1).maybeSingle();
      const { error: primaryError } = await result.context.supabase.rpc("set_product_primary_image", { p_product_id: id, p_image_id: nextImage?.id ?? null });
      if (primaryError) return jsonError("The image was removed, but the next primary image could not be selected.", 500, "image_primary_failed");
    }
    return jsonOk({ ok: true, deleted: true, storageCleanupPending: storageError });
  } catch (error) { console.error("image DELETE failed", error); return jsonError("We could not remove the image.", 500, "image_delete_failed"); }
}
