import { NextRequest } from "next/server";
import { getStoreContext } from "@/lib/server/store";
import { isSupabaseConfigError, jsonError, jsonOk } from "@/lib/http";
import { InputError } from "@/lib/validation";

const ORDER_STATUSES = new Set(["NEW", "CONFIRMED", "PROCESSING", "COMPLETED", "CANCELLED"]);

function isMissingDiscountSchema(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  const message = (error.message ?? "").toLowerCase();
  return ["42p01", "42703", "pgrst204", "pgrst205"].includes(error.code ?? "")
    && (message.includes("discount") || message.includes("coupon"));
}

type OrderListRow = {
  id: string;
  public_reference: string;
  status: string;
  total_paise: number;
  subtotal_paise: number;
  discount_paise?: number | null;
  coupon_code_snapshot?: string | null;
  fulfilment_type: string;
  customer_name_snapshot: string;
  customer_phone_snapshot: string;
  customer_email_snapshot: string | null;
  created_at: string;
  updated_at: string;
};
type OrderListResult = { data: OrderListRow[] | null; error: { code?: string; message?: string } | null; count: number | null };

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const context = await getStoreContext({ requireActive: true });
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before viewing orders.", 403, "email_not_verified");
    if (context.errorCode === "subscription_required") return jsonError("An active subscription is required for this workspace.", 402, "subscription_required");
    if (context.errorCode === "subscription_read_failed") return jsonError("We could not verify your subscription access.", 503, "subscription_read_failed");
    if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed");
    if (!context.store) return jsonError("Create your store before viewing orders.", 404, context.errorCode ?? "store_missing");

    const params = request.nextUrl.searchParams;
    const status = params.get("status");
    if (status && !ORDER_STATUSES.has(status)) throw new InputError("Choose a valid order status", "status");
    const page = Math.max(1, Math.min(1000, Number(params.get("page") ?? "1") || 1));
    const pageSize = Math.max(1, Math.min(100, Number(params.get("pageSize") ?? "25") || 25));
    const search = (params.get("search") ?? "").trim().slice(0, 80);
    const safeSearch = search.replace(/[^a-zA-Z0-9 _+@-]/g, " ");
    const storeId = context.store.id;
    let query = context.supabase
      .from("orders")
      .select("id,public_reference,status,total_paise,subtotal_paise,discount_paise,coupon_code_snapshot,fulfilment_type,customer_name_snapshot,customer_phone_snapshot,customer_email_snapshot,created_at,updated_at", { count: "exact" })
      .eq("store_id", storeId)
      .order("created_at", { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);
    if (status) query = query.eq("status", status);
    if (safeSearch.trim()) {
      // Keep the PostgREST OR expression grammar out of the user-controlled
      // search term. Store scoping still comes from the separate equality
      // filter above, but the value must not add operators or clauses.
      query = query.or(`public_reference.ilike.%${safeSearch}%,customer_name_snapshot.ilike.%${safeSearch}%,customer_phone_snapshot.ilike.%${safeSearch}%`);
    }
    let result = await query as unknown as OrderListResult;
    if (result.error && isMissingDiscountSchema(result.error)) {
      let legacyQuery = context.supabase
        .from("orders")
        .select("id,public_reference,status,total_paise,subtotal_paise,fulfilment_type,customer_name_snapshot,customer_phone_snapshot,customer_email_snapshot,created_at,updated_at", { count: "exact" })
        .eq("store_id", storeId)
        .order("created_at", { ascending: false })
        .range((page - 1) * pageSize, page * pageSize - 1);
      if (status) legacyQuery = legacyQuery.eq("status", status);
      if (safeSearch.trim()) legacyQuery = legacyQuery.or(`public_reference.ilike.%${safeSearch}%,customer_name_snapshot.ilike.%${safeSearch}%,customer_phone_snapshot.ilike.%${safeSearch}%`);
      result = await legacyQuery as unknown as OrderListResult;
    }
    const { data, error, count } = result;
    if (error) return jsonError("We could not load orders.", 500, "orders_read_failed");
    const rows = data ?? [];
    return jsonOk({
      orders: rows.map((order) => ({
        id: order.id,
        reference: order.public_reference,
        status: order.status,
        subtotalPaise: order.subtotal_paise,
        totalPaise: order.total_paise,
        discountPaise: order.discount_paise ?? 0,
        couponCode: order.coupon_code_snapshot ?? null,
        fulfilmentType: order.fulfilment_type,
        customerName: order.customer_name_snapshot,
        customerPhone: order.customer_phone_snapshot,
        customerEmail: order.customer_email_snapshot,
        createdAt: order.created_at,
        updatedAt: order.updated_at,
      })),
      page,
      pageSize,
      total: count ?? 0,
    });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (isSupabaseConfigError(error)) return jsonError("Order management is not configured on this environment yet.", 503, "orders_not_configured");
    console.error("seller order list failed", error);
    return jsonError("We could not load orders.", 500, "orders_read_failed");
  }
}
