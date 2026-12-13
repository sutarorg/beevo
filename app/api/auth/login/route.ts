import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { InputError, validateEmail, validatePassword, safeNextPath } from "@/lib/validation";

export async function POST(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const body = await request.json() as Record<string, unknown>;
    const email = validateEmail(body.email);
    const password = validatePassword(body.password);
    const next = safeNextPath(body.next, "/onboarding/");
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      const message = error?.message.toLowerCase() ?? "";
      if (message.includes("email not confirmed")) {
        return jsonError("Please verify your email before logging in. You can resend the verification email.", 403, "email_not_confirmed");
      }
      return jsonError("Email or password is incorrect.", 401, "invalid_credentials");
    }

    // The destination is only a safe internal path. The onboarding page/API
    // decides whether the account already owns a store.
    return jsonOk({ ok: true, redirect: next });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("login route failed", error);
    return jsonError("Something went wrong while logging in.", 500, "login_failed");
  }
}
