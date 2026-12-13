import { NextRequest } from "next/server";
import { getStoreContext } from "@/lib/server/store";
import { isSupabaseConfigError, jsonError, jsonOk } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest) {
  try {
    const context = await getStoreContext();
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before viewing analytics.", 403, "email_not_verified");
    if (!context.store) return jsonError("Create your store before viewing analytics.", 404, context.errorCode ?? "store_missing");
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await context.supabase
      .from("analytics_events")
      .select("event_type,created_at")
      .eq("store_id", context.store.id)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(10000);
    if (error) return jsonError("We could not load analytics.", 500, "analytics_read_failed");
    const counts: Record<string, number> = {};
    for (const event of data ?? []) counts[event.event_type] = (counts[event.event_type] ?? 0) + 1;
    return jsonOk({ windowDays: 30, events: counts, total: data?.length ?? 0 });
  } catch (error) {
    if (isSupabaseConfigError(error)) return jsonError("Analytics is not configured on this environment yet.", 503, "analytics_not_configured");
    console.error("seller analytics failed", error);
    return jsonError("We could not load analytics.", 500, "analytics_read_failed");
  }
}
