import { NextRequest } from "next/server";
import { getStoreContext } from "@/lib/server/store";
import { isSupabaseConfigError, jsonError, jsonOk } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const context = await getStoreContext();
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before viewing analytics.", 403, "email_not_verified");
    if (!context.store) return jsonError("Create your store before viewing analytics.", 404, context.errorCode ?? "store_missing");
    const days = Math.max(1, Math.min(90, Number(request.nextUrl.searchParams.get("days") ?? "30") || 30));
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await context.supabase.rpc("get_store_analytics", { p_store_id: context.store.id, p_since: since });
    if (error) return jsonError("We could not load analytics.", 500, "analytics_read_failed");
    const events: Record<string, number> = {};
    let uniqueVisitors = 0;
    for (const row of data ?? []) {
      events[row.event_type] = (events[row.event_type] ?? 0) + Number(row.event_count ?? 0);
      uniqueVisitors = Math.max(uniqueVisitors, Number(row.unique_visitors ?? 0));
    }
    return jsonOk({
      windowDays: days,
      events,
      total: Object.values(events).reduce((sum, count) => sum + count, 0),
      uniqueVisitors,
      daily: data ?? [],
      source: "persisted tenant-scoped analytics_events",
    });
  } catch (error) {
    if (isSupabaseConfigError(error)) return jsonError("Analytics is not configured on this environment yet.", 503, "analytics_not_configured");
    console.error("seller analytics failed", error);
    return jsonError("We could not load analytics.", 500, "analytics_read_failed");
  }
}
