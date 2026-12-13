import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { InputError, validatePassword } from "@/lib/validation";

export async function POST(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const body = await request.json() as Record<string, unknown>;
    const password = validatePassword(body.password);
    if (body.passwordConfirmation !== undefined && body.passwordConfirmation !== password) throw new InputError("Passwords do not match", "passwordConfirmation");
    const supabase = await createClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) return jsonError("This reset link is invalid or has expired. Request a new one.", 401, "invalid_reset_token");
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return jsonError("We could not update your password. Request a new reset link.", 400, "password_update_failed");
    await supabase.auth.signOut();
    return jsonOk({ ok: true, redirect: "/login/?reset=success" });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("reset-password route failed", error);
    return jsonError("Something went wrong while resetting your password.", 500, "password_update_failed");
  }
}
