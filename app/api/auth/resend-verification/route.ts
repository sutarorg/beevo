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
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: `${getSiteUrl(request.url)}/auth/callback/?next=/onboarding/` },
    });
    if (error) return jsonError("We could not resend the verification email. Check the address and try again.", 400, "verification_resend_failed");
    return jsonOk({ ok: true });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("resend-verification route failed", error);
    return jsonError("Something went wrong. Try again.", 500, "verification_resend_failed");
  }
}
