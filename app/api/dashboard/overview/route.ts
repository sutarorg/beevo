import { NextRequest } from "next/server";
import { getStoreContext } from "@/lib/server/store";
import { isSupabaseConfigError, jsonError, jsonOk } from "@/lib/http";

export const dynamic = "force-dynamic";

const optionalTableErrorCodes = new Set(["42P01", "42703", "PGRST204", "PGRST205"]);
function isOptionalLedgerError(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return optionalTableErrorCodes.has(error.code ?? "") && /seller_payment|payment_record/i.test(error.message ?? "");
}
function businessDate(value: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
}
function compactDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }).format(new Date(`${value}T12:00:00+05:30`));
}
type DailyPoint = { date: string; label: string; orderRequests: number; requestValuePaise: number; paymentsPaise: number; storeViews: number; productViews: number; cartAdds: number; checkoutStarts: number; whatsappHandoffs: number };

export async function GET(request: NextRequest) {
  try {
    const context = await getStoreContext({ requireActive: true });
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before viewing the overview.", 403, "email_not_verified");
    if (context.errorCode === "subscription_required") return jsonError("An active subscription is required for this workspace.", 402, "subscription_required");
    if (context.errorCode === "subscription_read_failed") return jsonError("We could not verify your subscription access.", 503, "subscription_read_failed");
    if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed");
    if (!context.store) return jsonError("Create your store before viewing the overview.", 404, context.errorCode ?? "store_missing");
    const days = Math.max(7, Math.min(90, Number(request.nextUrl.searchParams.get("days") ?? "30") || 30));
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const storeId = context.store.id;

    const [ordersResult, analyticsResult, analyticsContractResult, productsResult] = await Promise.all([
      context.supabase.from("orders").select("id,public_reference,status,total_paise,subtotal_paise,discount_paise,created_at,customer_name_snapshot").eq("store_id", storeId).gte("created_at", since).order("created_at", { ascending: false }).limit(500),
      context.supabase.rpc("get_store_analytics", { p_store_id: storeId, p_since: since }),
      context.supabase.rpc("get_store_analytics_period", { p_store_id: storeId, p_since: since }),
      context.supabase.from("products").select("id,name,base_price_paise,publication_status,available,updated_at").eq("store_id", storeId).neq("publication_status", "archived").order("updated_at", { ascending: false }).limit(8),
    ]);
    if (analyticsContractResult.error) {
      console.error("seller overview analytics contract unavailable", analyticsContractResult.error);
      return jsonError("The dashboard reporting migration is not applied on this environment yet.", 503, "overview_analytics_contract_unavailable");
    }
    if (ordersResult.error || analyticsResult.error || productsResult.error) {
      console.error("seller overview query failed", ordersResult.error ?? analyticsResult.error ?? productsResult.error);
      return jsonError("The overview could not be loaded.", 500, "overview_read_failed");
    }
    const orders = (ordersResult.data ?? []) as Array<Record<string, unknown>>;
    const validOrders = orders.filter((order) => order.status !== "CANCELLED");
    const orderIds = orders.map((order) => String(order.id));
    const requestOrderIds = validOrders.map((order) => String(order.id));
    const paymentsResult = requestOrderIds.length
      ? await context.supabase.from("seller_payment_records").select("id,order_id,amount_paise,method,recorded_at").eq("store_id", storeId).in("order_id", requestOrderIds).order("recorded_at", { ascending: false }).limit(2000)
      : await context.supabase.from("seller_payment_records").select("id,order_id,amount_paise,method,recorded_at").eq("store_id", storeId).limit(1);
    if (paymentsResult.error && !isOptionalLedgerError(paymentsResult.error)) {
      console.error("seller payment ledger query failed", paymentsResult.error);
      return jsonError("The payment ledger could not be loaded.", 500, "overview_payment_read_failed");
    }

    const payments = paymentsResult.error ? null : orderIds.length ? (paymentsResult.data ?? []) as Array<Record<string, unknown>> : [];
    const requestValuePaise = validOrders.reduce((sum, order) => sum + Number(order.total_paise ?? 0), 0);
    const recordedPaymentPaise = payments?.reduce((sum, payment) => sum + Number(payment.amount_paise ?? 0), 0) ?? null;
    const outstandingPaise = recordedPaymentPaise === null ? null : Math.max(requestValuePaise - recordedPaymentPaise, 0);
    const itemResult = orderIds.length
      ? await context.supabase.from("order_items").select("order_id,product_id,product_name_snapshot,quantity,line_total_paise").in("order_id", orderIds)
      : { data: [], error: null };
    if (itemResult.error) {
      console.error("seller overview order item query failed", itemResult.error);
      return jsonError("The overview could not be loaded.", 500, "overview_items_read_failed");
    }

    const productPerformance = new Map<string, { productId: string | null; name: string; orders: number; units: number; valuePaise: number }>();
    for (const item of (itemResult.data ?? []) as Array<Record<string, unknown>>) {
      const order = orders.find((candidate) => candidate.id === item.order_id);
      if (!order || order.status === "CANCELLED") continue;
      const key = String(item.product_name_snapshot ?? "Unnamed product");
      const previous = productPerformance.get(key) ?? { productId: null, name: String(item.product_name_snapshot ?? "Unnamed product"), orders: 0, units: 0, valuePaise: 0 };
      previous.units += Number(item.quantity ?? 0);
      previous.valuePaise += Number(item.line_total_paise ?? 0);
      previous.orders += 1;
      productPerformance.set(key, previous);
    }

    const dailyMap = new Map<string, DailyPoint>();
    for (let offset = days - 1; offset >= 0; offset -= 1) {
      const date = new Date(Date.now() - offset * 24 * 60 * 60 * 1000);
      const dateKey = businessDate(date.toISOString());
      dailyMap.set(dateKey, { date: dateKey, label: compactDate(dateKey), orderRequests: 0, requestValuePaise: 0, paymentsPaise: 0, storeViews: 0, productViews: 0, cartAdds: 0, checkoutStarts: 0, whatsappHandoffs: 0 });
    }
    for (const order of validOrders) {
      const day = dailyMap.get(businessDate(String(order.created_at)));
      if (day) { day.orderRequests += 1; day.requestValuePaise += Number(order.total_paise ?? 0); }
    }
    for (const payment of payments ?? []) {
      const day = dailyMap.get(businessDate(String(payment.recorded_at)));
      if (day) day.paymentsPaise += Number(payment.amount_paise ?? 0);
    }
    const eventKey: Record<string, "storeViews" | "productViews" | "cartAdds" | "checkoutStarts" | "whatsappHandoffs"> = {
      store_view: "storeViews", product_view: "productViews", add_to_cart: "cartAdds", checkout_started: "checkoutStarts", whatsapp_opened: "whatsappHandoffs",
    };
    for (const row of (analyticsResult.data ?? []) as Array<Record<string, unknown>>) {
      const day = dailyMap.get(String(row.event_date));
      const key = eventKey[String(row.event_type)];
      if (day && key) day[key] += Number(row.event_count ?? 0);
    }
    const statuses = ["NEW", "CONFIRMED", "PROCESSING", "COMPLETED", "CANCELLED"] as const;
    const statusCounts = statuses.map((status) => ({ label: status === "NEW" ? "New" : status.charAt(0) + status.slice(1).toLowerCase(), value: orders.filter((order) => order.status === status).length, status }));
    // The period RPC is the authoritative aggregate for the funnel. It keeps
    // the command centre on persisted event counts instead of browser guesses.
    const aggregateRows = (analyticsContractResult.data ?? []) as Array<Record<string, unknown>>;
    const eventTotals = new Map<string, number>();
    for (const row of aggregateRows) eventTotals.set(String(row.event_type), Number(row.event_count ?? 0));
    const eventTotal = (eventType: string) => eventTotals.get(eventType) ?? 0;
    const funnel = [
      { label: "Store visits", value: eventTotal("store_view") },
      { label: "Product views", value: eventTotal("product_view") },
      { label: "Cart additions", value: eventTotal("add_to_cart") },
      { label: "Checkout starts", value: eventTotal("checkout_started") },
      { label: "Order requests", value: eventTotal("order_created") || validOrders.length },
      { label: "WhatsApp handoffs", value: eventTotal("whatsapp_opened") },
    ];

    return jsonOk({
      windowDays: days,
      timezone: "Asia/Kolkata",
      kpis: { orderRequests: validOrders.length, requestValuePaise, recordedPaymentPaise, outstandingPaise },
      daily: [...dailyMap.values()],
      funnel,
      statuses: statusCounts,
      bestProducts: [...productPerformance.values()].sort((a, b) => b.valuePaise - a.valuePaise).slice(0, 5),
      recentOrders: orders.slice(0, 8),
      products: productsResult.data ?? [],
      store: { id: context.store.id, name: context.store.name, slug: context.store.slug, lifecycleStatus: context.store.lifecycle_status, isPublished: context.store.is_published },
      paymentLedgerAvailable: payments !== null,
      paymentLedgerMessage: payments === null ? "Seller payment ledger is not available until the commerce workspace migration is applied." : null,
      source: "tenant-scoped persisted orders, seller ledger and analytics",
    });
  } catch (error) {
    if (isSupabaseConfigError(error)) return jsonError("The dashboard is not configured on this environment yet.", 503, "dashboard_not_configured");
    console.error("seller overview failed", error);
    return jsonError("The overview could not be loaded.", 500, "overview_read_failed");
  }
}
