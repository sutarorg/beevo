import { NextRequest } from "next/server";
import { getStoreContext } from "@/lib/server/store";
import { isSupabaseConfigError, jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { InputError } from "@/lib/validation";
import { optionalUuid } from "@/lib/product-validation";

const ORDER_STATUSES = new Set(["NEW", "CONFIRMED", "PROCESSING", "COMPLETED", "CANCELLED"]);
type Props = { params: Promise<{ id: string }> };

function isMissingDiscountSchema(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  const message = (error.message ?? "").toLowerCase();
  return ["42p01", "42703", "pgrst204", "pgrst205"].includes(error.code ?? "")
    && (message.includes("discount") || message.includes("coupon"));
}

type SellerOrderRow = {
  id: string;
  store_id: string;
  public_reference: string;
  status: string;
  total_paise: number;
  subtotal_paise: number;
  discount_paise?: number | null;
  coupon_code_snapshot?: string | null;
  fulfilment_type: string;
  currency: string;
  customer_name_snapshot: string;
  customer_phone_snapshot: string;
  customer_email_snapshot: string | null;
  customer_notes_snapshot: string | null;
  delivery_address_snapshot: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
  confirmed_at: string | null;
};
type SellerOrderResult = { data: SellerOrderRow | null; error: { code?: string; message?: string } | null };

async function resolveOrder(id: string) {
  const context = await getStoreContext({ requireActive: true });
  if (!context.user) return { context, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  if (context.errorCode === "email_not_verified") return { context, response: jsonError("Verify your email before viewing orders.", 403, "email_not_verified") };
  if (context.errorCode === "subscription_required") return { context, response: jsonError("An active subscription is required for this workspace.", 402, "subscription_required") };
  if (context.errorCode === "subscription_read_failed") return { context, response: jsonError("We could not verify your subscription access.", 503, "subscription_read_failed") };
  if (context.errorCode === "store_read_failed") return { context, response: jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed") };
  if (!context.store) return { context, response: jsonError("Create your store before viewing orders.", 404, context.errorCode ?? "store_missing") };
  const orderId = optionalUuid(id, "orderId");
  if (!orderId) return { context, response: jsonError("Order not found.", 404, "order_not_found") };
  const storeId = context.store.id;
  let { data: order, error } = await context.supabase
    .from("orders")
    .select("id,store_id,public_reference,status,total_paise,subtotal_paise,discount_paise,coupon_code_snapshot,fulfilment_type,currency,customer_name_snapshot,customer_phone_snapshot,customer_email_snapshot,customer_notes_snapshot,delivery_address_snapshot,created_at,updated_at,confirmed_at")
    .eq("id", orderId)
    .eq("store_id", storeId)
    .maybeSingle() as unknown as SellerOrderResult;
  if (error && isMissingDiscountSchema(error)) {
    const legacy = await context.supabase
      .from("orders")
      .select("id,store_id,public_reference,status,total_paise,subtotal_paise,fulfilment_type,currency,customer_name_snapshot,customer_phone_snapshot,customer_email_snapshot,customer_notes_snapshot,delivery_address_snapshot,created_at,updated_at,confirmed_at")
      .eq("id", orderId)
      .eq("store_id", storeId)
      .maybeSingle() as unknown as SellerOrderResult;
    order = legacy.data;
    error = legacy.error;
  }
  if (error) return { context, response: jsonError("We could not load that order.", 500, "order_read_failed") };
  if (!order) return { context, response: jsonError("Order not found.", 404, "order_not_found") };
  return { context, order, orderId };
}

export async function GET(_request: NextRequest, { params }: Props) {
  try {
    const { id } = await params;
    const resolved = await resolveOrder(id);
    if (resolved.response) return resolved.response;
    const { context, order, orderId } = resolved;
    const [{ data: items, error: itemError }, { data: events, error: eventError }] = await Promise.all([
      context.supabase.from("order_items").select("id,product_id,variant_id,quantity,unit_price_paise,line_total_paise,product_name_snapshot,product_slug_snapshot,product_type_snapshot,variant_sku_snapshot,option_values_snapshot,custom_inputs_snapshot").eq("order_id", orderId).order("id"),
      context.supabase.from("order_events").select("id,event_type,payload,actor_id,created_at").eq("order_id", orderId).order("created_at", { ascending: true }).order("id", { ascending: true }),
    ]);
    if (itemError || eventError) return jsonError("We could not load the order details.", 500, "order_read_failed");
    return jsonOk({ order, items: items ?? [], events: events ?? [] });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (isSupabaseConfigError(error)) return jsonError("Order management is not configured on this environment yet.", 503, "orders_not_configured");
    console.error("seller order detail failed", error);
    return jsonError("We could not load that order.", 500, "order_read_failed");
  }
}

export async function PATCH(request: NextRequest, { params }: Props) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const { id } = await params;
    const resolved = await resolveOrder(id);
    if (resolved.response) return resolved.response;
    const { context, order, orderId } = resolved;
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new InputError("Send a valid order update.");
    const body = parsed as Record<string, unknown>;
    if (typeof body.status !== "string" || !ORDER_STATUSES.has(body.status)) throw new InputError("Choose a valid order status", "status");
    const { data, error } = await context.supabase.rpc("transition_order_status", { p_order_id: orderId, p_next_status: body.status });
    if (error) {
      const lower = error.message.toLowerCase();
      if (error.code === "42501" || lower.includes("transition") || lower.includes("confirm")) return jsonError("That order cannot move to the requested status.", 409, "order_transition_denied");
      if (error.code === "22023" || lower.includes("inventory")) return jsonError("Inventory changed; review the order and try again.", 409, "order_inventory_conflict");
      return jsonError("We could not update that order.", 400, "order_transition_failed");
    }
    return jsonOk({ ok: true, status: Array.isArray(data) ? data[0] : data, previousStatus: order.status });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof SyntaxError) return jsonError("Send a valid order update.", 400, "invalid_json");
    if (isSupabaseConfigError(error)) return jsonError("Order management is not configured on this environment yet.", 503, "orders_not_configured");
    console.error("seller order transition failed", error);
    return jsonError("We could not update that order.", 500, "order_transition_failed");
  }
}
