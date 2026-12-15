import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { createSignedMediaUrl, isR2Bucket, removeMedia, uploadBucket, uploadMedia } from "@/lib/server/media-storage";
import { detectDigitalAsset } from "@/lib/digital-media";
import { isUploadFile, safeOriginalFilename } from "@/lib/media";
import { MAX_VIDEO_BYTES } from "@/lib/products";
import { InputError } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

async function productContext(id: string) {
  const context = await getStoreContext({ requireActive: true });
  if (!context.user) return { context, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  if (context.errorCode === "email_not_verified") return { context, response: jsonError("Verify your email before managing digital assets.", 403, "email_not_verified") };
  if (context.errorCode === "subscription_required") return { context, response: jsonError("An active subscription is required for this workspace.", 402, "subscription_required") };
  if (context.errorCode === "subscription_read_failed") return { context, response: jsonError("We could not verify your subscription access.", 503, "subscription_read_failed") };
  if (context.errorCode === "store_read_failed") return { context, response: jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed") };
  if (!context.store) return { context, response: jsonError("Create your store first.", 404, context.errorCode ?? "store_missing") };
  const { data: product } = await context.supabase.from("products").select("id,product_type").eq("id", id).eq("store_id", context.store.id).maybeSingle();
  if (!product) return { context, response: jsonError("Product not found.", 404, "product_not_found") };
  if (product.product_type === "physical") return { context, response: jsonError("Digital assets are only available for digital or hybrid products.", 400, "product_type_invalid") };
  return { context, product, response: null };
}

async function signed(context: any, assets: any[]) {
  return Promise.all(assets.map(async (asset) => {
    try {
      return { ...asset, signed_url: await createSignedMediaUrl(context.supabase, asset.storage_bucket, asset.storage_path, 3600) };
    } catch {
      return { ...asset, signed_url: null };
    }
  }));
}

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const { id } = await params; const result = await productContext(id); if (result.response) return result.response;
    const { data: assets, error } = await result.context.supabase.from("digital_assets").select("*").eq("product_id", id).eq("is_active", true).order("created_at");
    if (error) return jsonError("We could not load digital assets.", 500, "digital_asset_read_failed");
    return jsonOk({ assets: await signed(result.context, assets ?? []) });
  } catch (error) { console.error("digital assets GET failed", error); return jsonError("We could not load digital assets.", 500, "digital_asset_read_failed"); }
}

export async function POST(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id } = await params; const result = await productContext(id); if (result.response) return result.response;
    const form = await request.formData(); const file = form.get("file");
    if (!isUploadFile(file)) return jsonError("Choose a digital file, image or video.", 400, "digital_asset_missing", "file");
    if (file.size <= 0 || file.size > MAX_VIDEO_BYTES) throw new InputError("Digital assets must be larger than 0 bytes and no more than 500 MB", "file");
    const bytes = Buffer.from(await file.arrayBuffer()); const detected = detectDigitalAsset(bytes, bytes.length);
    const storageBucket = uploadBucket("digital-assets");
    const path = isR2Bucket(storageBucket)
      ? `stores/${result.context.store!.id}/products/${id}/assets/${crypto.randomUUID()}.${detected.extension}`
      : `${result.context.store!.id}/products/${id}/assets/${crypto.randomUUID()}.${detected.extension}`;
    try {
      await uploadMedia(result.context.supabase, storageBucket, path, bytes, detected.mimeType);
    } catch {
      return jsonError("We could not upload that digital asset. Try again.", 400, "digital_asset_upload_failed");
    }
    const { data: asset, error } = await result.context.supabase.from("digital_assets").insert({ product_id: id, storage_bucket: storageBucket, storage_path: path, file_name: safeOriginalFilename(file.name), mime_type: detected.mimeType, file_size_bytes: bytes.length }).select("*").single();
    if (error || !asset) {
      try { await removeMedia(result.context.supabase, storageBucket, path); } catch (cleanupError) { console.error("digital asset cleanup failed", cleanupError); }
      return jsonError("We could not save that digital asset.", 400, "digital_asset_metadata_failed");
    }
    const [withUrl] = await signed(result.context, [asset]);
    return jsonOk({ asset: withUrl }, 201);
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof Error && /R2 configuration/i.test(error.message)) return jsonError("Digital media storage is not configured on this environment yet.", 503, "digital_storage_not_configured");
    console.error("digital assets POST failed", error);
    return jsonError("We could not upload that digital asset.", 500, "digital_asset_upload_failed");
  }
}
