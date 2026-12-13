import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/supabase/config";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { InputError, validateEmail } from "@/lib/validation";

export async function POST(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const body = await request.json() as Record<string, unknown>;
    const email = validateEmail(body.email);
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${getSiteUrl(request.url)}/auth/callback/?next=/reset-password/`,
    });
    // Do not reveal whether an email exists. A configured Supabase instance
    // returns the same success shape for known and unknown addresses.
    if (error) return jsonError("We could not send the reset email. Check the address and try again.", 400, "reset_email_failed");
    return jsonOk({ ok: true });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("forgot-password route failed", error);
    return jsonError("Something went wrong. Try again.", 500, "reset_email_failed");
  }
}
