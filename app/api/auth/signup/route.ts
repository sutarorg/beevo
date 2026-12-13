import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/supabase/config";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { cleanText, InputError, normalizeIndianPhone, validateEmail, validatePassword } from "@/lib/validation";

export async function POST(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const body = await request.json() as Record<string, unknown>;
    const fullName = cleanText(body.fullName, "Full name", 2, 120);
    const email = validateEmail(body.email);
    const password = validatePassword(body.password);
    const whatsappNumber = normalizeIndianPhone(body.whatsappNumber);
    if (body.passwordConfirmation !== undefined && body.passwordConfirmation !== password) {
      throw new InputError("Passwords do not match", "passwordConfirmation");
    }

    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${getSiteUrl(request.url)}/auth/callback/?next=/onboarding/`,
        data: { full_name: fullName, whatsapp_number: whatsappNumber },
      },
    });
    if (error) {
      const lower = error.message.toLowerCase();
      if (lower.includes("already registered") || lower.includes("already been registered") || lower.includes("user already exists")) {
        return jsonError("An account with this email already exists. Log in or reset your password.", 409, "email_exists", "email");
      }
      return jsonError("We could not create your account. Check your details and try again.", 400, "signup_failed");
    }
    if (!data.user) return jsonError("We could not create your account. Try again.", 500, "signup_failed");

    // Supabase intentionally returns an empty identities array for an existing
    // email in some configurations to avoid enumeration. Treat it as duplicate.
    if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return jsonError("An account with this email already exists. Log in or reset your password.", 409, "email_exists", "email");
    }

    return jsonOk({
      ok: true,
      verificationRequired: !data.session,
      redirect: data.session ? "/onboarding/" : "/verify-email/",
    }, 201);
  } catch (error) {
    if (error instanceof SyntaxError) return jsonError("Send valid form data.", 400, "invalid_json");
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof Error && error.message.includes("Supabase is not configured")) {
      return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    }
    console.error("signup route failed", error);
    return jsonError("Something went wrong while creating your account.", 500, "signup_failed");
  }
}
