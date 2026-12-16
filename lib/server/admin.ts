import "server-only";

import { createAdminClient, getCurrentUser } from "@/lib/supabase/server";

export type AdminContext = {
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>["user"]>;
  admin: ReturnType<typeof createAdminClient>;
};

export type AdminAccessError = "unauthenticated" | "unverified" | "unregistered" | "disabled" | "configuration" | "unavailable";

type DatabaseError = { code?: string | null; message?: string | null };

/**
 * PostgREST reports an unapplied table/function, stale schema cache, or
 * missing database privilege as a provider error instead of throwing a
 * JavaScript Error. Those are deployment/configuration failures, not a
 * temporarily unavailable registry. Keeping this classification server-side
 * gives operators an actionable response without exposing database details to
 * the browser.
 */
export function isAdminConfigurationError(error: unknown) {
  const databaseError = error as DatabaseError;
  const code = String(databaseError?.code ?? "").toUpperCase();
  if (["42P01", "42703", "42883", "42501", "PGRST202", "PGRST204", "PGRST205"].includes(code)) return true;

  const message = String(databaseError?.message ?? (error instanceof Error ? error.message : "")).toLowerCase();
  return /(?:supabase|admin_users|bootstrap_super_admin|admin registry).*(?:configuration|missing|not configured|does not exist|not found|schema cache|permission denied)/i.test(message)
    || /(?:configuration|not configured|missing).*(?:supabase|service-role|service role|admin migration)/i.test(message);
}

/**
 * Admin authorization is checked on the server with a verified Supabase Auth
 * identity and the database-backed admin_users registry. Frontend roles and
 * hidden URLs are never authorization controls. Error states deliberately stay
 * distinct so an operator can diagnose configuration and provisioning without
 * weakening the authorization boundary.
 */
export async function getAdminContext(): Promise<
  { context: AdminContext; error: null } | { context: null; error: AdminAccessError }
> {
  try {
    const { user } = await getCurrentUser();
    if (!user) return { context: null, error: "unauthenticated" };
    if (!user.email_confirmed_at) return { context: null, error: "unverified" };
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("admin_users")
      .select("user_id,role,enabled")
      .eq("user_id", user.id)
      .eq("role", "super_admin")
      .maybeSingle();
    if (error) {
      console.error("admin registry lookup failed", error);
      return { context: null, error: isAdminConfigurationError(error) ? "configuration" : "unavailable" };
    }
    if (!data) return { context: null, error: "unregistered" };
    if (!data.enabled) return { context: null, error: "disabled" };
    return { context: { user, admin }, error: null };
  } catch (error) {
    if (isAdminConfigurationError(error)) return { context: null, error: "configuration" };
    console.error("admin context failed", error);
    return { context: null, error: "unavailable" };
  }
}

export function adminErrorResponse(error: AdminAccessError) {
  if (error === "unauthenticated") return { message: "You must be logged in.", status: 401, code: "unauthenticated" } as const;
  if (error === "unverified") return { message: "Verify your email before requesting admin access.", status: 403, code: "admin_email_not_verified" } as const;
  if (error === "unregistered") return { message: "This verified account is not registered as an administrator.", status: 403, code: "admin_unregistered" } as const;
  if (error === "disabled") return { message: "This administrator account is disabled. Contact the BEEVO operator.", status: 403, code: "admin_disabled" } as const;
  if (error === "configuration") return { message: "Admin operations are not configured. Verify the server service-role key and apply the admin registry migrations.", status: 503, code: "admin_not_configured" } as const;
  return { message: "The administrator registry is temporarily unavailable. Check Supabase connectivity and deployment logs.", status: 503, code: "admin_registry_unavailable" } as const;
}
