import { createBrowserClient } from "@supabase/ssr";
import { requireSupabasePublicConfig } from "@/lib/supabase/config";

/** Browser client. It can only use the public Supabase key. */
export function createClient() {
  const { url, key } = requireSupabasePublicConfig();
  return createBrowserClient(url, key);
}
