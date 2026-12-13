import { createBrowserClient } from "@supabase/ssr";

/** Browser Supabase client. Uses only the anon key — safe for the browser. Phase 2. */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
