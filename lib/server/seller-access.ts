import "server-only";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { getStoreContext } from "@/lib/server/store";

/** Server-side authentication boundary for the temporary seller maintenance route. */
export async function requireVerifiedSeller(nextPath: string) {
  const { user } = await getCurrentUser();
  if (!user) redirect(`/login/?next=${encodeURIComponent(nextPath)}`);
  if (!user.email_confirmed_at) redirect("/verify-email/");
  return user;
}

/**
 * Server-side gate for seller workspace screens. A store row is not an
 * entitlement: only a future, database-recorded active subscription opens the
 * dashboard. The subscription screen and onboarding payment step deliberately
 * do not call this helper so an expired or first-time seller can renew.
 */
export async function requireActiveSellerWorkspace(nextPath: string) {
  const context = await getStoreContext();
  if (!context.user) redirect(`/login/?next=${encodeURIComponent(nextPath)}`);
  if (context.errorCode === "email_not_verified") redirect("/verify-email/");
  // A membership/store read failure is not proof that the seller has no store.
  // Keep the user on the subscription recovery surface rather than sending
  // them through a second store-creation flow.
  if (context.errorCode === "store_read_failed") redirect("/dashboard/subscription/?result=access_unavailable");
  if (!context.store) redirect(`/onboarding/?next=${encodeURIComponent(nextPath)}`);

  const now = new Date().toISOString();
  const { data: active, error: activeError } = await context.supabase
    .from("store_subscriptions")
    .select("id,plan_id,status,current_period_start,current_period_end,access_source")
    .eq("store_id", context.store.id)
    .eq("status", "active")
    .gt("current_period_end", now)
    .order("current_period_end", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (activeError) redirect("/dashboard/subscription/?result=access_unavailable");
  if (active) return { user: context.user, supabase: context.supabase, store: context.store, subscription: active };

  // A known subscription (including an expired one) belongs on the renewal
  // screen. A store with no subscription yet belongs in the first-payment
  // onboarding recovery flow. Both destinations preserve the server gate.
  const { data: latest, error: latestError } = await context.supabase
    .from("store_subscriptions")
    .select("id,status,current_period_end")
    .eq("store_id", context.store.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latestError) redirect("/dashboard/subscription/?result=access_unavailable");
  if (latest) redirect("/dashboard/subscription/?result=expired");
  redirect(`/onboarding/?payment=required&next=${encodeURIComponent(nextPath)}`);
}
