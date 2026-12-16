import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { createAdminClient, getCurrentUser } from "@/lib/supabase/server";
import { isAdminConfigurationError } from "@/lib/server/admin";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";

export const dynamic = "force-dynamic";

function tokenMatches(provided: string | null, configured: string | undefined) {
  if (!provided || !configured) return false;
  const left = Buffer.from(provided);
  const right = Buffer.from(configured);
  return left.length >= 32 && left.length === right.length && crypto.timingSafeEqual(left, right);
}

/** One-time bootstrap: a verified logged-in user plus a deployment secret. */
export async function POST(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const { user } = await getCurrentUser();
    if (!user) return jsonError("You must be logged in to bootstrap an administrator.", 401, "unauthenticated");
    if (!user.email_confirmed_at) return jsonError("Verify this account before bootstrapping an administrator.", 403, "email_not_verified");
    const configured = process.env.ADMIN_BOOTSTRAP_TOKEN?.trim();
    if (!configured || configured.length < 32) return jsonError("Admin bootstrap is not configured.", 503, "admin_bootstrap_not_configured");
    if (!tokenMatches(request.headers.get("x-beevo-admin-bootstrap-token"), configured)) return jsonError("The one-time bootstrap token is invalid.", 403, "invalid_bootstrap_token");

    const admin = createAdminClient();
    const { data, error } = await admin.rpc("bootstrap_super_admin", { p_user_id: user.id });
    if (error) {
      console.error("admin bootstrap failed", error);
      if (isAdminConfigurationError(error)) return jsonError("Admin bootstrap is not configured. Apply the admin registry migrations and verify the server service-role key.", 503, "admin_not_configured");
      return jsonError("The administrator could not be bootstrapped.", 500, "admin_bootstrap_failed");
    }
    if (data !== true && !(Array.isArray(data) && data[0] === true)) return jsonError("An administrator already exists. No changes were made.", 409, "admin_already_bootstrapped");
    return jsonOk({ ok: true, message: "This account is now the first super-admin." });
  } catch (error) {
    if (isAdminConfigurationError(error)) return jsonError("Admin bootstrap is not configured. Apply the admin registry migrations and verify the server service-role key.", 503, "admin_not_configured");
    console.error("admin bootstrap route failed", error);
    return jsonError("The administrator could not be bootstrapped.", 500, "admin_bootstrap_failed");
  }
}
