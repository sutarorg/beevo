import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { logServerError, requestIdFrom } from "@/lib/observability";
import { isUploadFile } from "@/lib/media";
import { isR2Bucket, removeMedia, uploadBucket, uploadMedia } from "@/lib/server/media-storage";

const ALLOWED_TYPES = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

function isConfigurationError(error: unknown) {
  return error instanceof Error && /configuration is incomplete|not configured/i.test(error.message);
}

async function removeUploadedObject(supabase: Awaited<ReturnType<typeof createClient>>, bucket: string, path: string, requestId: string) {
  try {
    await removeMedia(supabase, bucket, path);
  } catch (error) {
    logServerError("onboarding_logo_cleanup_failed", requestId, error, {
      operation: "media.remove_after_logo_failure",
      storage_bucket: bucket,
    });
  }
}

export async function POST(request: NextRequest) {
  const requestId = requestIdFrom(request);
  const csrfError = requireSameOrigin(request, requestId);
  if (csrfError) return csrfError;
  let supabase: Awaited<ReturnType<typeof createClient>> | null = null;
  let uploadedBucket: string | null = null;
  let uploadedPath: string | null = null;

  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!isUploadFile(file)) return jsonError("Choose a logo image first.", 400, "logo_missing", "file", requestId);
    const extension = ALLOWED_TYPES.get(file.type);
    if (!extension) return jsonError("Logo must be a JPG, PNG or WebP image.", 400, "logo_type_invalid", "file", requestId);
    if (file.size <= 0 || file.size > 2 * 1024 * 1024) return jsonError("Logo must be larger than 0 bytes and no more than 2 MB.", 400, "logo_too_large", "file", requestId);

    supabase = await createClient();
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return jsonError("You must be logged in.", 401, "unauthenticated", undefined, requestId);
    if (!authData.user.email_confirmed_at) return jsonError("Verify your email before continuing.", 403, "email_not_verified", undefined, requestId);

    const { data: store, error: storeError } = await supabase
      .from("stores")
      .select("id,logo_path,logo_storage_bucket")
      .eq("owner_id", authData.user.id)
      .maybeSingle();
    if (storeError) {
      logServerError("onboarding_logo_store_read_failed", requestId, storeError, { operation: "stores.select_logo" });
      return jsonError("We could not load your store. Try again.", 500, "store_read_failed", undefined, requestId);
    }
    if (!store) return jsonError("Complete store setup before uploading a logo.", 409, "store_missing", undefined, requestId);

    const storageBucket = uploadBucket("store-assets");
    const path = isR2Bucket(storageBucket)
      ? `stores/${store.id}/logo/${crypto.randomUUID()}.${extension}`
      : `${store.id}/logo-${crypto.randomUUID()}.${extension}`;
    const buffer = new Uint8Array(await file.arrayBuffer());
    uploadedBucket = storageBucket;
    uploadedPath = path;
    await uploadMedia(supabase, storageBucket, path, buffer, file.type);

    // The previous route ignored the affected-row count and updated stores
    // through a path that was missing the authenticated UPDATE grant in some
    // deployments. Selecting the owner-scoped row back makes a failed/no-op
    // write visible and prevents a false logo success response.
    const { data: updatedStore, error: updateError } = await supabase
      .from("stores")
      .update({ logo_path: path, logo_storage_bucket: storageBucket })
      .eq("id", store.id)
      .eq("owner_id", authData.user.id)
      .select("id,logo_path,logo_storage_bucket")
      .maybeSingle();
    if (updateError || !updatedStore) {
      await removeUploadedObject(supabase, storageBucket, path, requestId);
      uploadedBucket = null;
      uploadedPath = null;
      logServerError("onboarding_logo_save_failed", requestId, updateError ?? new Error("The owner-scoped store update affected no rows."), {
        operation: "stores.update_logo",
        store_id: store.id,
      });
      return jsonError("We could not save that logo. Try again.", 500, "logo_save_failed", undefined, requestId);
    }

    if (store.logo_path) {
      await removeUploadedObject(supabase, store.logo_storage_bucket ?? "store-assets", store.logo_path, requestId);
    }
    uploadedBucket = null;
    uploadedPath = null;
    return jsonOk({ ok: true, path, storageBucket }, 200, requestId);
  } catch (error) {
    if (supabase && uploadedBucket && uploadedPath) await removeUploadedObject(supabase, uploadedBucket, uploadedPath, requestId);
    if (isConfigurationError(error)) return jsonError("Logo storage is not configured on this environment yet.", 503, "logo_storage_not_configured", undefined, requestId);
    logServerError("onboarding_logo_upload_failed", requestId, error, { operation: "onboarding.logo" });
    return jsonError("Something went wrong while uploading your logo.", 500, "logo_upload_failed", undefined, requestId);
  }
}
