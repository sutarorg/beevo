import { NextRequest } from "next/server";
import { getStoreContext } from "@/lib/server/store";
import { isSupabaseConfigError, jsonError, jsonOk } from "@/lib/http";
import { InputError } from "@/lib/validation";

const ORDER_STATUSES = new Set(["NEW", "CONFIRMED", "PROCESSING", "COMPLETED", "CANCELLED"]);

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const context = await getStoreContext();
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before viewing orders.", 403, "email_not_verified");
    if (!context.store) return jsonError("Create your store before viewing orders.", 404, context.errorCode ?? "store_missing");

    const params = request.nextUrl.searchParams;
    const status = params.get("status");
    if (status && !ORDER_STATUSES.has(status)) throw new InputError("Choose a valid order status", "status");
    const page = Math.max(1, Math.min(1000, Number(params.get("page") ?? "1") || 1));
    const pageSize = Math.max(1, Math.min(100, Number(params.get("pageSize") ?? "25") || 25));
    const search = (params.get("search") ?? "").trim().slice(0, 80);
    let query = context.supabase
      .from("orders")
      .select("id,public_reference,status,total_paise,subtotal_paise,fulfilment_type,customer_name_snapshot,customer_phone_snapshot,customer_email_snapshot,created_at,updated_at", { count: "exact" })
      .eq("store_id", context.store.id)
      .order("created_at", { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);
    if (status) query = query.eq("status", status);
    if (search) {
      // Keep the PostgREST OR expression grammar out of the user-controlled
      // search term. Store scoping still comes from the separate equality
      // filter above, but the value must not add operators or clauses.
      const safeSearch = search.replace(/[^a-zA-Z0-9 _+@-]/g, " ");
      if (safeSearch.trim()) {
        query = query.or(`public_reference.ilike.%${safeSearch}%,customer_name_snapshot.ilike.%${safeSearch}%,customer_phone_snapshot.ilike.%${safeSearch}%`);
      }
    }
    const { data, error, count } = await query;
    if (error) return jsonError("We could not load orders.", 500, "orders_read_failed");
    return jsonOk({
      orders: (data ?? []).map((order) => ({
        id: order.id,
        reference: order.public_reference,
        status: order.status,
        subtotalPaise: order.subtotal_paise,
        totalPaise: order.total_paise,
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
