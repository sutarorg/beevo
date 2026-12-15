import { NextRequest } from "next/server";
import { getStoreContext } from "@/lib/server/store";
import { isSupabaseConfigError, jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { InputError, cleanText } from "@/lib/validation";
import { optionalUuid, validatePricePaise } from "@/lib/product-validation";

type Props = { params: Promise<{ id: string }> };
const METHODS = new Set(["cash", "upi", "bank_transfer", "other"]);

function isMissingSellerPaymentSchema(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  const message = (error.message ?? "").toLowerCase();
  return ["42p01", "42703", "pgrst204", "pgrst205"].includes(error.code ?? "")
    && (message.includes("seller_payment") || message.includes("seller payment"));
}

async function contextFor(id: string) {
  const context = await getStoreContext({ requireActive: true });
  if (!context.user) return { context, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  if (context.errorCode === "email_not_verified") return { context, response: jsonError("Verify your email before recording payments.", 403, "email_not_verified") };
  if (context.errorCode === "subscription_required") return { context, response: jsonError("An active subscription is required for this workspace.", 402, "subscription_required") };
  if (context.errorCode === "subscription_read_failed") return { context, response: jsonError("We could not verify your subscription access.", 503, "subscription_read_failed") };
  if (context.errorCode === "store_read_failed") return { context, response: jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed") };
  if (!context.store) return { context, response: jsonError("Create your store before recording payments.", 404, context.errorCode ?? "store_missing") };
  const orderId = optionalUuid(id, "orderId");
  if (!orderId) return { context, response: jsonError("Order not found.", 404, "order_not_found") };
  const { data: order, error: orderError } = await context.supabase.from("orders").select("id,total_paise,store_id").eq("id", orderId).eq("store_id", context.store.id).maybeSingle();
  if (orderError) return { context, response: jsonError("We could not load that order.", 500, "order_read_failed") };
  if (!order) return { context, response: jsonError("Order not found.", 404, "order_not_found") };
  return { context, order, orderId, response: null };
}

export async function GET(_request: NextRequest, { params }: Props) {
  try {
    const result = await contextFor((await params).id);
    if (result.response) return result.response;
    const { data, error } = await result.context.supabase.from("seller_payment_records").select("id,amount_paise,method,note,recorded_at,recorded_by").eq("order_id", result.orderId).eq("store_id", result.context.store!.id).order("recorded_at", { ascending: false });
    if (error) {
      if (isMissingSellerPaymentSchema(error)) return jsonError("Seller payment records are not available until the latest database migration is applied.", 503, "seller_payments_not_configured");
      return jsonError("We could not load payment records.", 500, "seller_payment_read_failed");
    }
    return jsonOk({ payments: data ?? [], totalRecordedPaise: (data ?? []).reduce((sum, row) => sum + Number(row.amount_paise), 0) });
  } catch (error) {
    if (isSupabaseConfigError(error)) return jsonError("Seller payment records are not configured on this environment yet.", 503, "seller_payments_not_configured");
    console.error("seller payment GET failed", error);
    return jsonError("We could not load payment records.", 500, "seller_payment_read_failed");
  }
}

export async function POST(request: NextRequest, { params }: Props) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const result = await contextFor((await params).id);
    if (result.response) return result.response;
    const body = await request.json() as Record<string, unknown>;
    const amountPaise = validatePricePaise(body.amountPaise ?? body.amount, "Recorded amount");
    if (amountPaise <= 0) throw new InputError("Recorded amount must be greater than zero", "amount");
    if (typeof body.method !== "string" || !METHODS.has(body.method)) throw new InputError("Choose a payment method", "method");
    const note = body.note === undefined || body.note === null || body.note === "" ? null : cleanText(body.note, "Note", 1, 500);
    const suppliedKey = body.idempotencyKey ?? request.headers.get("idempotency-key");
    const idempotencyKey = suppliedKey === undefined || suppliedKey === null || suppliedKey === ""
      ? null
      : typeof suppliedKey === "string" && /^[A-Za-z0-9._:-]{16,128}$/.test(suppliedKey)
        ? suppliedKey
        : (() => { throw new InputError("Payment request key is invalid", "idempotencyKey"); })();
    const { data, error } = await result.context.supabase.from("seller_payment_records").insert({ store_id: result.context.store!.id, order_id: result.orderId, amount_paise: amountPaise, method: body.method, note, idempotency_key: idempotencyKey }).select("id,amount_paise,method,note,recorded_at,recorded_by,idempotency_key").single();
    if (error) {
      if (isMissingSellerPaymentSchema(error)) return jsonError("Seller payment records are not available until the latest database migration is applied.", 503, "seller_payments_not_configured");
      if (error.code === "23505" && idempotencyKey) {
        const { data: existing, error: existingError } = await result.context.supabase.from("seller_payment_records").select("id,amount_paise,method,note,recorded_at,recorded_by,idempotency_key").eq("store_id", result.context.store!.id).eq("idempotency_key", idempotencyKey).maybeSingle();
        if (!existingError && existing) {
          if (Number(existing.amount_paise) !== amountPaise || existing.method !== body.method || (existing.note ?? null) !== note) return jsonError("This payment request key was already used with different details.", 409, "payment_idempotency_conflict", "idempotencyKey");
          return jsonOk({ payment: existing, duplicate: true }, 200);
        }
      }
      return jsonError("We could not save that seller payment record.", 400, "seller_payment_create_failed");
    }
    return jsonOk({ payment: data }, 201);
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof SyntaxError) return jsonError("Send a valid payment record.", 400, "invalid_json");
    if (isSupabaseConfigError(error)) return jsonError("Seller payment records are not configured on this environment yet.", 503, "seller_payments_not_configured");
    console.error("seller payment POST failed", error);
    return jsonError("We could not save that seller payment record.", 500, "seller_payment_create_failed");
  }
}
