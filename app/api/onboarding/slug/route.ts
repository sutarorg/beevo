import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { jsonError, jsonOk } from "@/lib/http";
import { InputError, validateStoreSlug } from "@/lib/validation";

export async function GET(request: NextRequest) {
  try {
    const slug = validateStoreSlug(request.nextUrl.searchParams.get("slug"));
    const supabase = await createClient();
    const { data: userData, error: authError } = await supabase.auth.getUser();
    if (authError || !userData.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    const { data: match, error } = await supabase.from("stores").select("id").eq("slug", slug).maybeSingle();
    if (error) return jsonError("We could not check that store URL.", 500, "slug_check_failed");
    return jsonOk({ slug, available: !match });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("slug check failed", error);
    return jsonError("We could not check that store URL.", 500, "slug_check_failed");
  }
}
