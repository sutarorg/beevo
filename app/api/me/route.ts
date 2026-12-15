import { createClient } from "@/lib/supabase/server";
import { jsonError, jsonOk } from "@/lib/http";
import { createSignedMediaUrl } from "@/lib/server/media-storage";

type ProfileRow = {
  id: string;
  email: string;
  full_name: string | null;
  whatsapp_number: string | null;
  created_at: string;
  updated_at: string;
  avatar_storage_bucket?: string | null;
  avatar_storage_path?: string | null;
};

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    const [{ data: store, error: storeError }] = await Promise.all([
      supabase.from("stores").select("id,name,slug,lifecycle_status,is_published").eq("owner_id", authData.user.id).maybeSingle(),
    ]);
    if (storeError) return jsonError("We could not load your account.", 500, "profile_read_failed");

    let { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id,email,full_name,whatsapp_number,created_at,updated_at,avatar_storage_bucket,avatar_storage_path")
      .eq("id", authData.user.id)
      .maybeSingle();
    // Keep the identity shell usable while the additive avatar migration is
    // being rolled out; the raw storage path is never sent to the browser.
    if (profileError) {
      const legacy = await supabase.from("profiles").select("id,email,full_name,whatsapp_number,created_at,updated_at").eq("id", authData.user.id).maybeSingle();
      profile = legacy.data ? { ...legacy.data, avatar_storage_bucket: null, avatar_storage_path: null } : null;
      profileError = legacy.error;
    }
    if (profileError) return jsonError("We could not load your account.", 500, "profile_read_failed");
    const row = profile as ProfileRow | null;
    let avatarUrl: string | null = null;
    if (row?.avatar_storage_bucket && row.avatar_storage_path) {
      try { avatarUrl = await createSignedMediaUrl(supabase, row.avatar_storage_bucket, row.avatar_storage_path, 900); } catch { avatarUrl = null; }
    }
    const safeProfile = row ? { id: row.id, email: row.email, full_name: row.full_name, whatsapp_number: row.whatsapp_number, created_at: row.created_at, updated_at: row.updated_at, avatar_url: avatarUrl } : null;
    return jsonOk({
      user: { id: authData.user.id, email: authData.user.email ?? null, emailConfirmedAt: authData.user.email_confirmed_at ?? null },
      profile: safeProfile,
      store,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("me route failed", error);
    return jsonError("Something went wrong while loading your account.", 500, "profile_read_failed");
  }
}
