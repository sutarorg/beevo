import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { getStoreContext } from "@/lib/server/store";
import { createRazorpayClient, publicRazorpayKey, RAZORPAY_CURRENCY } from "@/lib/server/razorpay";
import { isSupabaseConfigError, jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { InputError, validatePlanId } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const body = await request.json() as Record<string, unknown>;
    const planId = validatePlanId(body.planId);
    const context = await getStoreContext();
    if (!context.user) return jsonError("You must be logged in to subscribe.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before subscribing.", 403, "email_not_verified");
    if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to start this subscription.", 503, "store_read_failed");
    if (!context.store) return jsonError("Create your store before subscribing.", 404, context.errorCode ?? "store_missing");

    // The amount is selected from the database, never from the browser. The
    // frontend plan constants only help render the UI and validate shape.
    const { data: plan, error: planError } = await context.supabase
      .from("subscription_plans")
      .select("id,name,months,price_paise")
      .eq("id", planId)
      .maybeSingle();
    if (planError || !plan) return jsonError("That subscription term is not available.", 400, "invalid_plan");
    if (!Number.isInteger(plan.price_paise) || plan.price_paise <= 0) return jsonError("That subscription term is not available.", 503, "plan_not_configured");

    const receipt = `beevo-${crypto.randomUUID().replaceAll("-", "").slice(0, 30)}`;
    const razorpay = createRazorpayClient();
    const order = await razorpay.orders.create({
      amount: plan.price_paise,
      currency: RAZORPAY_CURRENCY,
      receipt,
      partial_payment: false,
      notes: { beevo_store_id: context.store.id, beevo_plan_id: plan.id },
    });
    if (!order.id || order.amount !== plan.price_paise || order.currency !== RAZORPAY_CURRENCY) {
      return jsonError("Razorpay returned an invalid subscription order.", 502, "provider_order_invalid");
    }

    const { data: pending, error: pendingError } = await context.supabase.rpc("create_pending_subscription_payment", {
      p_store_id: context.store.id,
      p_plan_id: plan.id,
      p_razorpay_order_id: order.id,
      p_amount_paise: plan.price_paise,
      p_currency: RAZORPAY_CURRENCY,
    });
    if (pendingError) {
      console.error("subscription pending payment persistence failed", pendingError);
      return jsonError("We could not save this payment attempt. Do not retry until the current attempt is checked.", 503, "payment_persistence_failed");
    }
    const payment = Array.isArray(pending) ? pending[0] : pending;
    if (!payment?.payment_id) return jsonError("We could not save this payment attempt.", 503, "payment_persistence_failed");

    return jsonOk({
      ok: true,
      paymentId: payment.payment_id,
      orderId: order.id,
      amountPaise: plan.price_paise,
      currency: RAZORPAY_CURRENCY,
      plan: { id: plan.id, name: plan.name, months: plan.months },
      keyId: publicRazorpayKey(),
      checkoutName: "BEEVO",
      checkoutDescription: `BEEVO ${plan.name} subscription`,
      email: context.user.email ?? undefined,
    }, 201);
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof SyntaxError) return jsonError("Send a valid subscription request.", 400, "invalid_json");
    if (isSupabaseConfigError(error)) return jsonError("Subscriptions are not configured on this environment yet.", 503, "subscriptions_not_configured");
    if (error instanceof Error && /razorpay.*configuration/i.test(error.message)) return jsonError("Razorpay is not configured on this environment yet.", 503, "razorpay_not_configured");
    console.error("subscription order creation failed", error);
    return jsonError("We could not start the subscription payment.", 502, "provider_order_failed");
  }
}
