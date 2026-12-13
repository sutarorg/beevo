import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { jsonError, jsonOk } from "@/lib/http";

export async function GET(_request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    const { data: profile, error } = await supabase.from("profiles").select("id,email,full_name,whatsapp_number,created_at,updated_at").eq("id", authData.user.id).maybeSingle();
    if (error) return jsonError("We could not load your account.", 500, "profile_read_failed");
    return jsonOk({
      user: { id: authData.user.id, email: authData.user.email ?? null, emailConfirmedAt: authData.user.email_confirmed_at ?? null },
      profile,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("me route failed", error);
    return jsonError("Something went wrong while loading your account.", 500, "profile_read_failed");
  }
}
