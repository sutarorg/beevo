import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export type OnboardingSubscription = {
  id: string;
  plan_id: string;
  status: string;
  current_period_start?: string | null;
  current_period_end?: string | null;
  expired_at?: string | null;
  created_at?: string | null;
};

/** Read-only entitlement state for the first-payment recovery screen. */
export async function readOnboardingSubscription(supabase: SupabaseClient, storeId: string) {
  const activeResult = await supabase
    .from("store_subscriptions")
    .select("id,plan_id,status,current_period_start,current_period_end,expired_at,created_at")
    .eq("store_id", storeId)
    .eq("status", "active")
    .order("current_period_end", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (activeResult.error) return { active: false, hasSubscription: false, subscription: null as OnboardingSubscription | null, error: activeResult.error };

  const active = activeResult.data as OnboardingSubscription | null;
  if (active?.current_period_end && new Date(active.current_period_end).getTime() > Date.now()) {
    return { active: true, hasSubscription: true, subscription: active, error: null };
  }

  const latestResult = await supabase
    .from("store_subscriptions")
    .select("id,plan_id,status,current_period_start,current_period_end,expired_at,created_at")
    .eq("store_id", storeId)
    .order("current_period_end", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latestResult.error) return { active: false, hasSubscription: false, subscription: null, error: latestResult.error };
  return { active: false, hasSubscription: Boolean(latestResult.data), subscription: (latestResult.data as OnboardingSubscription | null) ?? null, error: null };
}
