import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { logServerError, requestIdFrom } from "@/lib/observability";

const ALLOWED_TYPES = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

export async function POST(request: NextRequest) {
  const requestId = requestIdFrom(request);
  const csrfError = requireSameOrigin(request, requestId);
  if (csrfError) return csrfError;
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return jsonError("Choose a logo image first.", 400, "logo_missing", "file", requestId);
    const extension = ALLOWED_TYPES.get(file.type);
    if (!extension) return jsonError("Logo must be a JPG, PNG or WebP image.", 400, "logo_type_invalid", "file", requestId);
    if (file.size > 2 * 1024 * 1024) return jsonError("Logo must be 2 MB or smaller.", 400, "logo_too_large", "file", requestId);

    const supabase = await createClient();
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return jsonError("You must be logged in.", 401, "unauthenticated", undefined, requestId);
    if (!authData.user.email_confirmed_at) return jsonError("Verify your email before continuing.", 403, "email_not_verified", undefined, requestId);
    const { data: store, error: storeError } = await supabase.from("stores").select("id,logo_path").eq("owner_id", authData.user.id).maybeSingle();
    if (storeError) {
      logServerError("onboarding_logo_store_read_failed", requestId, storeError, { operation: "stores.select_logo" });
      return jsonError("We could not load your store.", 500, "store_read_failed", undefined, requestId);
    }
    if (!store) return jsonError("Complete store setup before uploading a logo.", 409, "store_missing", undefined, requestId);

    const path = `${store.id}/logo-${crypto.randomUUID()}.${extension}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    const { error: uploadError } = await supabase.storage.from("store-assets").upload(path, buffer, { contentType: file.type, upsert: false });
    if (uploadError) {
      logServerError("onboarding_logo_upload_failed", requestId, uploadError, { operation: "storage.upload" });
      return jsonError("We could not upload that logo. Try again.", 400, "logo_upload_failed", undefined, requestId);
    }
    const { error: updateError } = await supabase.from("stores").update({ logo_path: path }).eq("id", store.id).eq("owner_id", authData.user.id);
    if (updateError) {
      await supabase.storage.from("store-assets").remove([path]);
      logServerError("onboarding_logo_save_failed", requestId, updateError, { operation: "stores.update_logo" });
      return jsonError("We could not save that logo. Try again.", 400, "logo_save_failed", undefined, requestId);
    }
    if (store.logo_path) await supabase.storage.from("store-assets").remove([store.logo_path]);
    return jsonOk({ ok: true, path }, 200, requestId);
  } catch (error) {
    if (error instanceof Error && error.message.includes("Supabase is not configured")) {
      return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured", undefined, requestId);
    }
    logServerError("onboarding_logo_upload_failed", requestId, error, { operation: "onboarding.logo" });
    return jsonError("Something went wrong while uploading your logo.", 500, "logo_upload_failed", undefined, requestId);
  }
}
