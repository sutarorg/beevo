import { NextRequest } from "next/server";
import { getStoreContext } from "@/lib/server/store";
import { isSupabaseConfigError, jsonError, jsonOk } from "@/lib/http";

export const dynamic = "force-dynamic";

function toDailyRows(rows: Array<Record<string, unknown>>) {
  return rows.map((row) => ({
    date: String(row.event_date),
    eventType: String(row.event_type),
    count: Number(row.event_count ?? 0),
    dailyUniqueVisitors: Number(row.unique_visitors ?? 0),
  }));
}

export async function GET(request: NextRequest) {
  try {
    const context = await getStoreContext({ requireActive: true });
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before viewing analytics.", 403, "email_not_verified");
    if (context.errorCode === "subscription_required") return jsonError("An active subscription is required for this workspace.", 402, "subscription_required");
    if (context.errorCode === "subscription_read_failed") return jsonError("We could not verify your subscription access.", 503, "subscription_read_failed");
    if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed");
    if (!context.store) return jsonError("Create your store before viewing analytics.", 404, context.errorCode ?? "store_missing");
    const days = Math.max(1, Math.min(90, Number(request.nextUrl.searchParams.get("days") ?? "30") || 30));
    const currentSinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const previousUntilDate = currentSinceDate;
    const previousSinceDate = new Date(currentSinceDate.getTime() - days * 24 * 60 * 60 * 1000);
    const since = currentSinceDate.toISOString();
    const previousSince = previousSinceDate.toISOString();
    const previousUntil = previousUntilDate.toISOString();
    const [dailyResult, periodResult, comparisonResult, couponResult] = await Promise.all([
      context.supabase.rpc("get_store_analytics", { p_store_id: context.store.id, p_since: since }),
      context.supabase.rpc("get_store_analytics_period", { p_store_id: context.store.id, p_since: since }),
      context.supabase.rpc("get_store_analytics_period_window", { p_store_id: context.store.id, p_since: previousSince, p_until: previousUntil }),
      context.supabase.from("coupon_redemptions").select("coupon_id,discount_paise,created_at").eq("store_id", context.store.id).gte("created_at", since),
    ]);
    if (dailyResult.error || periodResult.error || comparisonResult.error) {
      console.error("seller analytics aggregate contract unavailable", dailyResult.error ?? periodResult.error ?? comparisonResult.error);
      return jsonError("Analytics reporting is being upgraded. Please try again after the latest database migration is applied.", 503, "analytics_contract_unavailable");
    }
    let coupons: Array<{ couponId: string; code: string; redemptions: number; discountPaise: number }> | null = [];
    let couponMessage: string | null = null;
    if (couponResult.error) {
      const missing = ["42P01", "42703", "PGRST204", "PGRST205"].includes(couponResult.error.code ?? "");
      if (!missing) {
        console.error("seller coupon analytics query failed", couponResult.error);
        couponMessage = "Coupon reporting could not be loaded.";
      } else {
        couponMessage = "Coupon reporting is not available until the discounts migration is applied.";
      }
      coupons = null;
    } else {
      const redemptionRows = (couponResult.data ?? []) as Array<Record<string, unknown>>;
      const byCoupon = new Map<string, { couponId: string; redemptions: number; discountPaise: number }>();
      for (const row of redemptionRows) {
        const id = String(row.coupon_id);
        const current = byCoupon.get(id) ?? { couponId: id, redemptions: 0, discountPaise: 0 };
        current.redemptions += 1;
        current.discountPaise += Number(row.discount_paise ?? 0);
        byCoupon.set(id, current);
      }
      if (byCoupon.size) {
        const couponRows = await context.supabase.from("store_coupons").select("id,code").eq("store_id", context.store.id).in("id", [...byCoupon.keys()]);
        if (couponRows.error) { coupons = null; couponMessage = "Coupon reporting could not be loaded."; }
        else coupons = [...byCoupon.values()].map((row) => ({ ...row, code: String((couponRows.data ?? []).find((coupon: Record<string, unknown>) => coupon.id === row.couponId)?.code ?? row.couponId) })).sort((a, b) => b.discountPaise - a.discountPaise);
      }
    }
    const daily = toDailyRows((dailyResult.data ?? []) as Array<Record<string, unknown>>);
    const periodRows = (periodResult.data ?? []) as Array<Record<string, unknown>>;
    const comparisonRows = (comparisonResult.data ?? []) as Array<Record<string, unknown>>;
    const events: Record<string, number> = {};
    const uniqueVisitorsByEvent: Record<string, number> = {};
    const comparisonEvents: Record<string, number> = {};
    const comparisonUniqueVisitorsByEvent: Record<string, number> = {};
    for (const row of periodRows) {
      const eventType = String(row.event_type);
      events[eventType] = Number(row.event_count ?? 0);
      uniqueVisitorsByEvent[eventType] = Number(row.distinct_visitors ?? 0);
    }
    for (const row of comparisonRows) {
      const eventType = String(row.event_type);
      comparisonEvents[eventType] = Number(row.event_count ?? 0);
      comparisonUniqueVisitorsByEvent[eventType] = Number(row.distinct_visitors ?? 0);
    }
    return jsonOk({
      windowDays: days,
      timezone: "Asia/Kolkata",
      events,
      uniqueVisitorsByEvent,
      comparison: { events: comparisonEvents, uniqueVisitorsByEvent: comparisonUniqueVisitorsByEvent, since: previousSince, until: previousUntil },
      total: Object.values(events).reduce((sum, count) => sum + count, 0),
      uniqueVisitors: uniqueVisitorsByEvent.store_view ?? 0,
      daily,
      coupons,
      couponMessage,
      source: "persisted tenant-scoped analytics_events; period visitors are distinct visitor keys",
    });
  } catch (error) {
    if (isSupabaseConfigError(error)) return jsonError("Analytics is not configured on this environment yet.", 503, "analytics_not_configured");
    console.error("seller analytics failed", error);
    return jsonError("We could not load analytics.", 500, "analytics_read_failed");
  }
}
