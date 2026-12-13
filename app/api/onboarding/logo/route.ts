import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";

const ALLOWED_TYPES = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

export async function POST(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return jsonError("Choose a logo image first.", 400, "logo_missing", "file");
    const extension = ALLOWED_TYPES.get(file.type);
    if (!extension) return jsonError("Logo must be a JPG, PNG or WebP image.", 400, "logo_type_invalid", "file");
    if (file.size > 2 * 1024 * 1024) return jsonError("Logo must be 2 MB or smaller.", 400, "logo_too_large", "file");

    const supabase = await createClient();
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    const { data: store, error: storeError } = await supabase.from("stores").select("id,logo_path").eq("owner_id", authData.user.id).maybeSingle();
    if (storeError) return jsonError("We could not load your store.", 500, "store_read_failed");
    if (!store) return jsonError("Complete store setup before uploading a logo.", 409, "store_missing");

    const path = `${store.id}/logo-${crypto.randomUUID()}.${extension}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    const { error: uploadError } = await supabase.storage.from("store-assets").upload(path, buffer, { contentType: file.type, upsert: false });
    if (uploadError) return jsonError("We could not upload that logo. Try again.", 400, "logo_upload_failed");
    const { error: updateError } = await supabase.from("stores").update({ logo_path: path }).eq("id", store.id).eq("owner_id", authData.user.id);
    if (updateError) {
      await supabase.storage.from("store-assets").remove([path]);
      return jsonError("We could not save that logo. Try again.", 400, "logo_save_failed");
    }
    if (store.logo_path) await supabase.storage.from("store-assets").remove([store.logo_path]);
    return jsonOk({ ok: true, path });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("logo upload failed", error);
    return jsonError("Something went wrong while uploading your logo.", 500, "logo_upload_failed");
  }
}
