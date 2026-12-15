import { getStoreContext } from "@/lib/server/store";
import { isSupabaseConfigError, jsonError, jsonOk } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const context = await getStoreContext();
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before viewing subscriptions.", 403, "email_not_verified");
    if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to verify subscription access.", 503, "store_read_failed");
    if (!context.store) return jsonError("Create your store before viewing subscriptions.", 404, context.errorCode ?? "store_missing");

    const { data: subscriptions, error: subscriptionError } = await context.supabase
      .from("store_subscriptions")
      .select("id,plan_id,status,access_source,current_period_start,current_period_end,expired_at,created_at,updated_at")
      .eq("store_id", context.store.id)
      .order("created_at", { ascending: false });
    if (subscriptionError) return jsonError("We could not load subscription history.", 500, "subscription_read_failed");

    const subscriptionIds = (subscriptions ?? []).map((row) => row.id);
    const { data: payments, error: paymentError } = subscriptionIds.length
      ? await context.supabase
          .from("subscription_payments")
          .select("id,subscription_id,plan_id,razorpay_order_id,razorpay_payment_id,amount_paise,currency,status,provider_status,failure_code,verified_at,captured_at,activated_at,created_at,updated_at")
          .in("subscription_id", subscriptionIds)
          .order("created_at", { ascending: false })
      : { data: [], error: null };
    if (paymentError) return jsonError("We could not load payment history.", 500, "payment_history_read_failed");

    const planIds = Array.from(new Set([...(subscriptions ?? []).map((row) => row.plan_id), ...(payments ?? []).map((row) => row.plan_id).filter(Boolean)]));
    const { data: plans, error: planError } = planIds.length
      ? await context.supabase.from("subscription_plans").select("id,name,months,price_paise").in("id", planIds)
      : { data: [], error: null };
    if (planError) return jsonError("We could not load subscription plans.", 500, "plan_read_failed");
    const planMap = new Map((plans ?? []).map((plan) => [plan.id, plan]));
    const paymentMap = new Map<string, unknown[]>();
    for (const payment of payments ?? []) paymentMap.set(payment.subscription_id, [...(paymentMap.get(payment.subscription_id) ?? []), { ...payment, plan: planMap.get(payment.plan_id) ?? null }]);

    return jsonOk({
      store: { id: context.store.id, name: context.store.name, slug: context.store.slug, lifecycleStatus: context.store.lifecycle_status },
      subscriptions: (subscriptions ?? []).map((subscription) => ({
        ...subscription,
        plan: planMap.get(subscription.plan_id) ?? null,
        payments: paymentMap.get(subscription.id) ?? [],
      })),
    });
  } catch (error) {
    if (isSupabaseConfigError(error)) return jsonError("Subscriptions are not configured on this environment yet.", 503, "subscriptions_not_configured");
    console.error("subscription history failed", error);
    return jsonError("We could not load subscription history.", 500, "subscription_read_failed");
  }
}
