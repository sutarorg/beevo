import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { cleanText, InputError, normalizeIndianPhone } from "@/lib/validation";

export async function PATCH(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const body = await request.json() as Record<string, unknown>;
    const supabase = await createClient();
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    const updates: Record<string, string> = {};
    if (body.fullName !== undefined) updates.full_name = cleanText(body.fullName, "Full name", 2, 120);
    if (body.whatsappNumber !== undefined) updates.whatsapp_number = normalizeIndianPhone(body.whatsappNumber);
    if (Object.keys(updates).length === 0) throw new InputError("Add a profile field to update");
    const { data: profile, error } = await supabase.from("profiles").update(updates).eq("id", authData.user.id).select("id,email,full_name,whatsapp_number,created_at,updated_at").single();
    if (error) return jsonError("We could not update your profile.", 400, "profile_update_failed");
    return jsonOk({ ok: true, profile });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("profile route failed", error);
    return jsonError("Something went wrong while updating your profile.", 500, "profile_update_failed");
  }
}
