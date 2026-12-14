import "server-only";

import { createAdminClient, getCurrentUser } from "@/lib/supabase/server";

export type AdminContext = {
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>["user"]>;
  admin: ReturnType<typeof createAdminClient>;
};

export type AdminAccessError = "unauthenticated" | "unverified" | "unregistered" | "disabled" | "configuration" | "unavailable";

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
      if (error.code === "42P01" || error.code === "42703") return { context: null, error: "configuration" };
      return { context: null, error: "unavailable" };
    }
    if (!data) return { context: null, error: "unregistered" };
    if (!data.enabled) return { context: null, error: "disabled" };
    return { context: { user, admin }, error: null };
  } catch (error) {
    if (error instanceof Error && /configuration|supabase/i.test(error.message)) return { context: null, error: "configuration" };
    console.error("admin context failed", error);
    return { context: null, error: "unavailable" };
  }
}

export function adminErrorResponse(error: AdminAccessError) {
  if (error === "unauthenticated") return { message: "You must be logged in.", status: 401, code: "unauthenticated" } as const;
  if (error === "unverified") return { message: "Verify your email before requesting admin access.", status: 403, code: "admin_email_not_verified" } as const;
  if (error === "unregistered") return { message: "This verified account is not registered as an administrator.", status: 403, code: "admin_unregistered" } as const;
  if (error === "disabled") return { message: "This administrator account is disabled. Contact the BEEVO operator.", status: 403, code: "admin_disabled" } as const;
  if (error === "configuration") return { message: "Admin operations are not configured on this environment yet.", status: 503, code: "admin_not_configured" } as const;
  return { message: "The administrator registry is temporarily unavailable.", status: 503, code: "admin_registry_unavailable" } as const;
}
