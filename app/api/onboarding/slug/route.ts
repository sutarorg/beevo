import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { jsonError, jsonOk } from "@/lib/http";
import { logServerError, requestIdFrom } from "@/lib/observability";
import { InputError, validateStoreSlug } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const requestId = requestIdFrom(request);
  try {
    const supabase = await createClient();
    const { data: userData, error: authError } = await supabase.auth.getUser();
    if (authError || !userData.user) return jsonError("You must be logged in.", 401, "unauthenticated", undefined, requestId);
    if (!userData.user.email_confirmed_at) return jsonError("Verify your email before continuing.", 403, "email_not_verified", undefined, requestId);

    const slug = validateStoreSlug(request.nextUrl.searchParams.get("slug"));
    // A normal authenticated table read is deliberately owner-scoped and
    // cannot see another seller's row. The boolean SECURITY DEFINER RPC is a
    // narrow availability oracle; the final unique index remains authoritative.
    const { data: available, error } = await supabase.rpc("is_store_slug_available", { candidate: slug });
    if (error || typeof available !== "boolean") {
      logServerError("onboarding_slug_check_failed", requestId, error ?? new Error("Slug availability RPC returned an unexpected response"), {
        operation: "is_store_slug_available.rpc",
      });
      return jsonError("We could not check that store URL.", 500, "slug_check_failed", undefined, requestId);
    }
    return jsonOk({ slug, available }, 200, requestId);
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field, requestId);
    if (error instanceof Error && error.message.includes("Supabase is not configured")) {
      return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured", undefined, requestId);
    }
    logServerError("onboarding_slug_check_failed", requestId, error, { operation: "onboarding.slug" });
    return jsonError("We could not check that store URL.", 500, "slug_check_failed", undefined, requestId);
  }
}
