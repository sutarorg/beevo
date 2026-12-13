import "server-only";

import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getSupabasePublicConfig, requireSupabasePublicConfig } from "@/lib/supabase/config";

/** Server client with the caller's cookie session and normal RLS enforcement. */
export async function createClient() {
  const { url, key } = requireSupabasePublicConfig();
  const cookieStore = await cookies();

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components cannot mutate cookies. Middleware and route
          // handlers perform the refresh write; reads remain safe here.
        }
      },
    },
  });
}

/**
 * Service-role client. SERVER ONLY. It is deliberately not used for normal
 * seller reads: those must go through the cookie client and RLS.
 */
export function createAdminClient() {
  if (typeof window !== "undefined") throw new Error("Service-role client must never run in the browser");
  const { url } = getSupabasePublicConfig();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("Supabase service-role configuration is missing");
  return createSupabaseClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Never use getSession() as an authorization check. getUser() validates with Supabase Auth. */
export async function getCurrentUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  return { user: data.user, error, supabase };
}

export async function getCurrentUserId() {
  const { user } = await getCurrentUser();
  return user?.id ?? null;
}
