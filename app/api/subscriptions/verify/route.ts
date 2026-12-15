import { NextRequest } from "next/server";
import { getStoreContext } from "@/lib/server/store";
import { createAdminClient } from "@/lib/supabase/server";
import { createRazorpayClient, getRazorpayConfig, providerStatus, validateProviderPayment, verifyCheckoutSignature } from "@/lib/server/razorpay";
import { isSupabaseConfigError, jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { InputError } from "@/lib/validation";

export const dynamic = "force-dynamic";

function providerId(value: unknown, prefix: "order" | "pay") {
  if (typeof value !== "string" || !new RegExp(`^${prefix}_[A-Za-z0-9]+$`).test(value)) throw new InputError(`Enter a valid Razorpay ${prefix} ID`, prefix === "order" ? "razorpayOrderId" : "razorpayPaymentId");
  return value;
}

export async function POST(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const body = await request.json() as Record<string, unknown>;
    const razorpayOrderId = providerId(body.razorpayOrderId, "order");
    const razorpayPaymentId = providerId(body.razorpayPaymentId, "pay");
    if (typeof body.razorpaySignature !== "string" || !/^[a-f0-9]{64}$/i.test(body.razorpaySignature)) throw new InputError("The Razorpay signature is invalid", "razorpaySignature");

    const context = await getStoreContext();
    if (!context.user) return jsonError("You must be logged in to verify this payment.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before verifying payment.", 403, "email_not_verified");
    if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to verify this payment.", 503, "store_read_failed");
    if (!context.store) return jsonError("Create your store before subscribing.", 404, context.errorCode ?? "store_missing");

    const { data: storeSubscriptions, error: subscriptionError } = await context.supabase
      .from("store_subscriptions")
      .select("id")
      .eq("store_id", context.store.id);
    if (subscriptionError) return jsonError("We could not verify this payment order.", 500, "payment_lookup_failed");
    const subscriptionIds = (storeSubscriptions ?? []).map((row) => row.id);
    const { data: payment, error: paymentError } = subscriptionIds.length
      ? await context.supabase
          .from("subscription_payments")
          .select("id,subscription_id,razorpay_order_id,amount_paise,expected_amount_paise,currency,status")
          .eq("razorpay_order_id", razorpayOrderId)
          .in("subscription_id", subscriptionIds)
          .maybeSingle()
      : { data: null, error: null };
    if (paymentError || !payment) return jsonError("That payment order does not belong to your store.", 404, "payment_not_found");

    const { keySecret } = getRazorpayConfig();
    if (!verifyCheckoutSignature(razorpayOrderId, razorpayPaymentId, body.razorpaySignature, keySecret)) {
      return jsonError("The payment signature could not be verified.", 400, "invalid_payment_signature");
    }

    const razorpay = createRazorpayClient();
    const [providerOrder, providerPayment] = await Promise.all([
      razorpay.orders.fetch(razorpayOrderId),
      razorpay.payments.fetch(razorpayPaymentId),
    ]);
    const providerCheck = validateProviderPayment(providerOrder, providerPayment, payment.expected_amount_paise ?? payment.amount_paise, payment.currency);
    if (!providerCheck.valid) {
      return jsonError("The payment details do not match the stored subscription order.", 400, "payment_details_mismatch");
    }

    const admin = createAdminClient();
    const { data: settled, error: settleError } = await admin.rpc("settle_subscription_payment", {
      p_razorpay_order_id: razorpayOrderId,
      p_razorpay_payment_id: razorpayPaymentId,
      p_amount_paise: payment.expected_amount_paise ?? payment.amount_paise,
      p_currency: payment.currency,
      p_provider_status: providerStatus(providerPayment),
      p_source: "checkout_verification",
      p_actor_id: context.user.id,
    });
    if (settleError) {
      console.error("verified payment settlement failed", settleError);
      return jsonError("The payment was verified but could not be recorded yet. The webhook/reconciliation path will retry it.", 503, "payment_settlement_failed");
    }
    const result = Array.isArray(settled) ? settled[0] : settled;
    const isActive = result?.subscription_status === "active" && (Boolean(result?.activated) || result?.payment_status === "captured");
    return jsonOk({
      ok: true,
      verified: true,
      paymentStatus: result?.payment_status ?? providerCheck.status,
      subscriptionStatus: result?.subscription_status ?? "pending",
      currentPeriodEnd: result?.current_period_end ?? null,
      activated: isActive,
      message: isActive ? "Payment verified. Your BEEVO subscription is active." : "Payment verified and awaiting capture/webhook confirmation.",
    });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof SyntaxError) return jsonError("Send a valid payment verification request.", 400, "invalid_json");
    if (isSupabaseConfigError(error)) return jsonError("Subscriptions are not configured on this environment yet.", 503, "subscriptions_not_configured");
    if (error instanceof Error && /razorpay.*configuration/i.test(error.message)) return jsonError("Razorpay is not configured on this environment yet.", 503, "razorpay_not_configured");
    console.error("subscription payment verification failed", error);
    return jsonError("We could not verify this payment yet. We will reconcile it automatically.", 502, "payment_verification_failed");
  }
}
