import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { createSignedMediaUrl, isR2Bucket, removeMedia, uploadBucket, uploadMedia } from "@/lib/server/media-storage";
import { detectImage, isUploadFile, safeOriginalFilename } from "@/lib/media";
import { MAX_IMAGE_BYTES, MAX_PRODUCT_IMAGES } from "@/lib/products";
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
  const { data: product } = await context.supabase.from("products").select("id").eq("id", id).eq("store_id", context.store.id).maybeSingle();
  if (!product) return { context, response: jsonError("Product not found.", 404, "product_not_found") };
  return { context, response: null };
}

async function withSignedUrls(context: any, images: any[]) {
  return Promise.all(images.map(async (image) => {
    try {
      const signedUrl = await createSignedMediaUrl(context.supabase, image.storage_bucket, image.storage_path, 3600);
      return { ...image, signed_url: signedUrl };
    } catch {
      return { ...image, signed_url: null };
    }
  }));
}

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const { id } = await params; const result = await productContext(id); if (result.response) return result.response;
    const { data: images, error } = await result.context.supabase.from("product_images").select("*").eq("product_id", id).order("sort_order").order("created_at");
    if (error) return jsonError("We could not load product images.", 500, "image_read_failed");
    return jsonOk({ images: await withSignedUrls(result.context, images ?? []) });
  } catch (error) { console.error("images GET failed", error); return jsonError("We could not load product images.", 500, "image_read_failed"); }
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id } = await params; const result = await productContext(id); if (result.response) return result.response;
    const body = await request.json() as Record<string, unknown>;
    if (!Array.isArray(body.imageIds) || body.imageIds.some((value) => typeof value !== "string")) return jsonError("Send every product image ID in its new order.", 400, "image_order_invalid", "imageIds");
    const { error } = await result.context.supabase.rpc("reorder_product_images", { p_product_id: id, p_image_ids: body.imageIds });
    if (error) return jsonError("We could not reorder product images.", 400, "image_reorder_failed");
    const { data: images, error: readError } = await result.context.supabase.from("product_images").select("*").eq("product_id", id).order("sort_order").order("created_at");
    if (readError) return jsonError("Images were reordered, but we could not reload them.", 500, "image_read_failed");
    return jsonOk({ images: await withSignedUrls(result.context, images ?? []) });
  } catch (error) {
    console.error("images PATCH failed", error);
    return jsonError("We could not reorder product images.", 500, "image_reorder_failed");
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id } = await params; const result = await productContext(id); if (result.response) return result.response;
    const form = await request.formData();
    const files = form.getAll("files").concat(form.getAll("file")).filter(isUploadFile);
    if (!files.length) return jsonError("Choose at least one image.", 400, "image_missing", "file");
    if (files.length > 10) return jsonError("Upload up to ten images at a time.", 400, "image_limit", "files");
    const { count, error: countError } = await result.context.supabase.from("product_images").select("id", { count: "exact", head: true }).eq("product_id", id);
    if (countError) return jsonError("We could not check the product image limit.", 500, "image_read_failed");
    if ((count ?? 0) + files.length > MAX_PRODUCT_IMAGES) return jsonError(`A product can have up to ${MAX_PRODUCT_IMAGES} images.`, 400, "image_limit", "files");

    const storageBucket = uploadBucket("product-media");
    const created: any[] = [];
    const uploadedPaths: string[] = [];
    try {
      for (const [index, file] of files.entries()) {
        if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) throw new InputError("Image must be larger than 0 bytes and no more than 6 MB", "file");
        const bytes = Buffer.from(await file.arrayBuffer());
        const detected = detectImage(bytes, bytes.length);
        const path = isR2Bucket(storageBucket)
          ? `stores/${result.context.store!.id}/products/${id}/images/${crypto.randomUUID()}.${detected.extension}`
          : `${result.context.store!.id}/products/${id}/${crypto.randomUUID()}.${detected.extension}`;
        try {
          await uploadMedia(result.context.supabase, storageBucket, path, bytes, detected.mimeType);
        } catch {
          throw new InputError("We could not upload that image. Try again.", "file");
        }
        uploadedPaths.push(path);
        const shouldPrimary = (count ?? 0) === 0 && index === 0;
        const { data: image, error: insertError } = await result.context.supabase.from("product_images").insert({
          product_id: id, storage_bucket: storageBucket, storage_path: path, original_filename: safeOriginalFilename(file.name), mime_type: detected.mimeType, file_size_bytes: bytes.length, width: detected.width, height: detected.height, sort_order: (count ?? 0) + index, is_primary: shouldPrimary,
        }).select("*").single();
        if (insertError || !image) {
          if (insertError?.code === "23505") throw new InputError("Only one primary image is allowed. Try again.", "isPrimary");
          throw new InputError("We could not save that image metadata.", "file");
        }
        created.push(image);
      }
    } catch (error) {
      if (created.length) await result.context.supabase.from("product_images").delete().in("id", created.map((image) => image.id));
      for (const path of uploadedPaths) {
        try { await removeMedia(result.context.supabase, storageBucket, path); } catch (cleanupError) { console.error("image storage cleanup failed", cleanupError); }
      }
      throw error;
    }
    return jsonOk({ images: await withSignedUrls(result.context, created) }, 201);
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof Error && /R2 configuration/i.test(error.message)) return jsonError("Image storage is not configured on this environment yet.", 503, "image_storage_not_configured");
    console.error("images POST failed", error);
    return jsonError("We could not upload product images.", 500, "image_upload_failed");
  }
}
