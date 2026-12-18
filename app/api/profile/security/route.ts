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
    const { data, error: authError } = await supabase.auth.getUser();
    if (authError || !data.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return jsonError("We could not update your password.", 400, "password_update_failed");
    return jsonOk({ ok: true, userId: data.user.id });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof SyntaxError) return jsonError("Send a valid password update.", 400, "invalid_json");
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("profile security route failed", error);
    return jsonError("We could not update your password.", 500, "password_update_failed");
  }
}
