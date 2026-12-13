import { createClient } from "@/lib/supabase/server";

/** Resolve the authenticated caller's store through store_members; no browser store ID is accepted. */
export async function getStoreContext() {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return { supabase, user: null, store: null, errorCode: "unauthenticated" as const };
  if (!authData.user.email_confirmed_at) return { supabase, user: authData.user, store: null, errorCode: "email_not_verified" as const };
  const { data: memberships, error: membershipError } = await supabase.from("store_members").select("store_id").eq("user_id", authData.user.id);
  if (membershipError) return { supabase, user: authData.user, store: null, errorCode: "store_read_failed" as const, storeError: membershipError };
  const storeIds = (memberships ?? []).map((membership) => membership.store_id);
  if (!storeIds.length) return { supabase, user: authData.user, store: null, errorCode: "store_missing" as const };
  const { data: store, error: storeError } = await supabase
    .from("stores")
    .select("id,name,slug,lifecycle_status,is_published,selected_plan_id,created_at")
    .in("id", storeIds)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (storeError) return { supabase, user: authData.user, store: null, errorCode: "store_read_failed" as const, storeError };
  if (!store) return { supabase, user: authData.user, store: null, errorCode: "store_missing" as const };
  return { supabase, user: authData.user, store, errorCode: null };
}
