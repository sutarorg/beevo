import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { createSignedMediaUrl, isR2Bucket, removeMedia, uploadBucket, uploadMedia } from "@/lib/server/media-storage";
import { detectDigitalAsset } from "@/lib/digital-media";
import { detectImage, isUploadFile, safeOriginalFilename } from "@/lib/media";
import { MAX_IMAGE_BYTES, MAX_PRODUCT_IMAGES, MAX_VIDEO_BYTES } from "@/lib/products";
import { InputError } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

async function productContext(id: string) {
  const context = await getStoreContext({ requireActive: true });
  if (!context.user) return { context, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  if (context.errorCode === "email_not_verified") return { context, response: jsonError("Verify your email before managing product media.", 403, "email_not_verified") };
  if (context.errorCode === "subscription_required") return { context, response: jsonError("An active subscription is required for this workspace.", 402, "subscription_required") };
  if (context.errorCode === "subscription_read_failed") return { context, response: jsonError("We could not verify your subscription access.", 503, "subscription_read_failed") };
  if (context.errorCode === "store_read_failed") return { context, response: jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed") };
  if (!context.store) return { context, response: jsonError("Create your store first.", 404, context.errorCode ?? "store_missing") };
  const { data: product, error } = await context.supabase.from("products").select("id").eq("id", id).eq("store_id", context.store.id).maybeSingle();
  if (error) return { context, response: jsonError("We could not load that product.", 500, "product_read_failed") };
  if (!product) return { context, response: jsonError("Product not found.", 404, "product_not_found") };
  return { context, response: null };
}

async function withSignedUrls(supabase: Awaited<ReturnType<typeof getStoreContext>>["supabase"], media: any[]) {
  return Promise.all(media.map(async (item) => {
    try { return { ...item, signed_url: await createSignedMediaUrl(supabase, item.storage_bucket, item.storage_path, 900) }; }
    catch { return { ...item, signed_url: null }; }
  }));
}

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const result = await productContext(id);
    if (result.response) return result.response;
    const { data, error } = await result.context.supabase.from("product_images").select("*").eq("product_id", id).order("sort_order").order("created_at");
    if (error) return jsonError("We could not load product media.", 500, "media_read_failed");
    return jsonOk({ media: await withSignedUrls(result.context.supabase, data ?? []) });
  } catch (error) {
    console.error("product media GET failed", error);
    return jsonError("We could not load product media.", 500, "media_read_failed");
  }
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const { id } = await params;
    const result = await productContext(id);
    if (result.response) return result.response;
    const body = await request.json() as Record<string, unknown>;
    if (!Array.isArray(body.mediaIds) || body.mediaIds.some((value) => typeof value !== "string")) return jsonError("Send every media ID in its new order.", 400, "media_order_invalid", "mediaIds");
    const { error } = await result.context.supabase.rpc("reorder_product_images", { p_product_id: id, p_image_ids: body.mediaIds });
    if (error) return jsonError("We could not reorder product media.", 400, "media_reorder_failed");
    const { data, error: readError } = await result.context.supabase.from("product_images").select("*").eq("product_id", id).order("sort_order").order("created_at");
    if (readError) return jsonError("Media was reordered, but could not be reloaded.", 500, "media_read_failed");
    return jsonOk({ media: await withSignedUrls(result.context.supabase, data ?? []) });
  } catch (error) {
    console.error("product media PATCH failed", error);
    return jsonError("We could not reorder product media.", 500, "media_reorder_failed");
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const { id } = await params;
    const result = await productContext(id);
    if (result.response) return result.response;
    const form = await request.formData();
    const files = form.getAll("files").concat(form.getAll("file")).filter(isUploadFile);
    if (!files.length) return jsonError("Choose at least one image or video.", 400, "media_missing", "files");
    if (files.length > 10) return jsonError("Upload up to ten media files at a time.", 400, "media_limit", "files");
    const { count, error: countError } = await result.context.supabase.from("product_images").select("id", { count: "exact", head: true }).eq("product_id", id);
    if (countError) return jsonError("We could not check the product media limit.", 500, "media_read_failed");
    if ((count ?? 0) + files.length > MAX_PRODUCT_IMAGES) return jsonError(`A product can have up to ${MAX_PRODUCT_IMAGES} media files.`, 400, "media_limit", "files");

    const storageBucket = uploadBucket("product-media");
    const created: any[] = [];
    const uploadedPaths: string[] = [];
    try {
      for (const [index, file] of files.entries()) {
        const bytes = Buffer.from(await file.arrayBuffer());
        let detected: { mimeType: string; extension: string; isVideo: boolean; width?: number | null; height?: number | null };
        if (file.type.startsWith("video/") || file.name.toLowerCase().match(/\.(mp4|mov|webm)$/)) {
          if (bytes.length <= 0 || bytes.length > MAX_VIDEO_BYTES) throw new InputError("Video must be larger than 0 bytes and no more than 500 MB", "file");
          const video = detectDigitalAsset(bytes, bytes.length);
          if (!video.isVideo) throw new InputError("The uploaded file is not a supported MP4, MOV or WebM video", "file");
          detected = video;
        } else {
          const image = detectImage(bytes, bytes.length);
          if (bytes.length > MAX_IMAGE_BYTES) throw new InputError("Image must be larger than 0 bytes and no more than 6 MB", "file");
          detected = { ...image, isVideo: false };
        }
        const path = isR2Bucket(storageBucket)
          ? `stores/${result.context.store!.id}/products/${id}/media/${crypto.randomUUID()}.${detected.extension}`
          : `${result.context.store!.id}/products/${id}/media/${crypto.randomUUID()}.${detected.extension}`;
        await uploadMedia(result.context.supabase, storageBucket, path, bytes, detected.mimeType);
        uploadedPaths.push(path);
        const { data: row, error: insertError } = await result.context.supabase.from("product_images").insert({
          product_id: id,
          storage_bucket: storageBucket,
          storage_path: path,
          original_filename: safeOriginalFilename(file.name),
          mime_type: detected.mimeType,
          media_type: detected.isVideo ? "video" : "image",
          file_size_bytes: bytes.length,
          width: detected.width ?? null,
          height: detected.height ?? null,
          sort_order: (count ?? 0) + index,
          is_primary: (count ?? 0) === 0 && index === 0,
        }).select("*").single();
        if (insertError || !row) throw new InputError("We could not save that media metadata.", "file");
        created.push(row);
      }
    } catch (error) {
      if (created.length) await result.context.supabase.from("product_images").delete().in("id", created.map((row) => row.id));
      for (const path of uploadedPaths) {
        try { await removeMedia(result.context.supabase, storageBucket, path); } catch (cleanupError) { console.error("product media cleanup failed", cleanupError); }
      }
      throw error;
    }
    return jsonOk({ media: await withSignedUrls(result.context.supabase, created) }, 201);
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof Error && /R2 configuration/i.test(error.message)) return jsonError("Product media storage is not configured on this environment yet.", 503, "media_storage_not_configured");
    console.error("product media POST failed", error);
    return jsonError("We could not upload product media.", 500, "media_upload_failed");
  }
}
