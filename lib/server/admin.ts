import "server-only";

import { createAdminClient, getCurrentUser } from "@/lib/supabase/server";

export type AdminContext = {
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>["user"]>;
  admin: ReturnType<typeof createAdminClient>;
};

/**
 * Admin authorization is checked on the server with a verified Supabase Auth
 * identity and the database-backed admin_users registry. Frontend roles and
 * hidden URLs are never authorization controls.
 */
export async function getAdminContext(): Promise<
  { context: AdminContext; error: null } | { context: null; error: "unauthenticated" | "forbidden" | "configuration" }
> {
  try {
    const { user } = await getCurrentUser();
    if (!user) return { context: null, error: "unauthenticated" };
    if (!user.email_confirmed_at) return { context: null, error: "forbidden" };
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("admin_users")
      .select("user_id,role,enabled")
      .eq("user_id", user.id)
      .eq("role", "super_admin")
      .eq("enabled", true)
      .maybeSingle();
    if (error || !data) return { context: null, error: "forbidden" };
    return { context: { user, admin }, error: null };
  } catch (error) {
    if (error instanceof Error && /configuration|supabase/i.test(error.message)) return { context: null, error: "configuration" };
    throw error;
  }
}

export function adminErrorResponse(error: "unauthenticated" | "forbidden" | "configuration") {
  if (error === "unauthenticated") return { message: "You must be logged in.", status: 401, code: "unauthenticated" } as const;
  if (error === "configuration") return { message: "Admin operations are not configured on this environment yet.", status: 503, code: "admin_not_configured" } as const;
  return { message: "Super-admin authorization is required.", status: 403, code: "admin_forbidden" } as const;
}
