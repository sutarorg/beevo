import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { detectImage, isUploadFile } from "@/lib/media";
import { createSignedMediaUrl, isR2Bucket, removeMedia, uploadBucket, uploadMedia } from "@/lib/server/media-storage";
import { InputError } from "@/lib/validation";

const MAX_AVATAR_BYTES = 4 * 1024 * 1024;
const PROFILE_BUCKET = "profile-assets" as const;

type ProfileRow = { avatar_storage_bucket: string | null; avatar_storage_path: string | null };

async function profileContext() {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return { supabase, user: null, profile: null, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  const { data: profile, error } = await supabase.from("profiles").select("avatar_storage_bucket,avatar_storage_path").eq("id", authData.user.id).maybeSingle();
  if (error || !profile) return { supabase, user: authData.user, profile: null, response: jsonError("We could not load your profile.", 500, "profile_read_failed") };
  return { supabase, user: authData.user, profile: profile as ProfileRow, response: null };
}

async function signedAvatar(supabase: Awaited<ReturnType<typeof createClient>>, profile: ProfileRow) {
  if (!profile.avatar_storage_path || !profile.avatar_storage_bucket) return null;
  try { return await createSignedMediaUrl(supabase, profile.avatar_storage_bucket, profile.avatar_storage_path, 900); }
  catch { return null; }
}

export async function POST(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const result = await profileContext();
    if (result.response || !result.user || !result.profile) return result.response;
    const form = await request.formData();
    const file = form.get("file");
    if (!isUploadFile(file)) return jsonError("Choose a profile image.", 400, "avatar_missing", "file");
    const bytes = Buffer.from(await file.arrayBuffer());
    if (bytes.length <= 0 || bytes.length > MAX_AVATAR_BYTES) throw new InputError("Profile images must be no more than 4 MB", "file");
    const detected = detectImage(bytes, bytes.length);
    const bucket = uploadBucket(PROFILE_BUCKET);
    const path = isR2Bucket(bucket)
      ? `profiles/${result.user.id}/avatar/${crypto.randomUUID()}.${detected.extension}`
      : `${result.user.id}/${crypto.randomUUID()}.${detected.extension}`;
    await uploadMedia(result.supabase, bucket, path, bytes, detected.mimeType);
    const { data: updated, error: updateError } = await result.supabase
      .from("profiles")
      .update({ avatar_storage_bucket: bucket, avatar_storage_path: path })
      .eq("id", result.user.id)
      .select("avatar_storage_bucket,avatar_storage_path")
      .single();
    if (updateError || !updated) {
      try { await removeMedia(result.supabase, bucket, path); } catch (cleanupError) { console.error("avatar upload cleanup failed", cleanupError); }
      return jsonError("We could not save your profile image.", 400, "avatar_save_failed");
    }
    if (result.profile.avatar_storage_path && result.profile.avatar_storage_bucket) {
      try { await removeMedia(result.supabase, result.profile.avatar_storage_bucket, result.profile.avatar_storage_path); }
      catch (cleanupError) { console.error("previous avatar cleanup failed", cleanupError); }
    }
    return jsonOk({ ok: true, avatarUrl: await signedAvatar(result.supabase, updated as ProfileRow) });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof Error && /R2 configuration/i.test(error.message)) return jsonError("Profile image storage is not configured on this environment yet.", 503, "avatar_storage_not_configured");
    console.error("profile avatar POST failed", error);
    return jsonError("We could not update your profile image.", 500, "avatar_save_failed");
  }
}

export async function DELETE(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const result = await profileContext();
    if (result.response || !result.user || !result.profile) return result.response;
    if (!result.profile.avatar_storage_path || !result.profile.avatar_storage_bucket) return jsonOk({ ok: true, avatarUrl: null });
    const { error } = await result.supabase.from("profiles").update({ avatar_storage_path: null }).eq("id", result.user.id);
    if (error) return jsonError("We could not remove your profile image.", 400, "avatar_delete_failed");
    try { await removeMedia(result.supabase, result.profile.avatar_storage_bucket, result.profile.avatar_storage_path); }
    catch (cleanupError) { console.error("avatar delete cleanup failed", cleanupError); }
    return jsonOk({ ok: true, avatarUrl: null });
  } catch (error) {
    console.error("profile avatar DELETE failed", error);
    return jsonError("We could not remove your profile image.", 500, "avatar_delete_failed");
  }
}
