import "server-only";

import crypto from "node:crypto";
import Razorpay from "razorpay";

export const RAZORPAY_CURRENCY = "INR" as const;

export type RazorpayOrderLike = {
  id?: unknown;
  amount?: unknown;
  currency?: unknown;
  status?: unknown;
  receipt?: unknown;
};

export type RazorpayPaymentLike = {
  id?: unknown;
  order_id?: unknown;
  amount?: unknown;
  currency?: unknown;
  status?: unknown;
  captured?: unknown;
};

export function getRazorpayConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!keyId || !keySecret) throw new Error("Razorpay server configuration is missing");
  return { keyId, keySecret, webhookSecret };
}

export function getRazorpayWebhookSecret() {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) throw new Error("Razorpay webhook configuration is missing");
  return webhookSecret;
}

export function createRazorpayClient() {
  const { keyId, keySecret } = getRazorpayConfig();
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
}

function timingSafeHexEqual(left: string, right: string) {
  if (!/^[a-f0-9]{64}$/i.test(left) || !/^[a-f0-9]{64}$/i.test(right)) return false;
  const leftBuffer = Buffer.from(left, "hex");
  const rightBuffer = Buffer.from(right, "hex");
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

export function hmacSha256Hex(body: string, secret: string) {
  return crypto.createHmac("sha256", secret).update(body, "utf8").digest("hex");
}

/** Razorpay checkout verification: HMAC(order_id + "|" + payment_id). */
export function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string, secret: string) {
  if (!/^order_[A-Za-z0-9]+$/.test(orderId) || !/^pay_[A-Za-z0-9]+$/.test(paymentId)) return false;
  return timingSafeHexEqual(hmacSha256Hex(`${orderId}|${paymentId}`, secret), signature.trim());
}

/** Razorpay webhooks must be verified against the exact raw request body. */
export function verifyWebhookSignature(rawBody: string, signature: string, secret: string) {
  return timingSafeHexEqual(hmacSha256Hex(rawBody, secret), signature.trim());
}

export function webhookEventId(rawBody: string, headerValue?: string | null) {
  const header = headerValue?.trim();
  if (header && /^[A-Za-z0-9._:-]{8,160}$/.test(header)) return header;
  // Older/test deliveries may omit the provider event header. A digest of the
  // exact signed body is deterministic and keeps retries idempotent.
  return `body_${crypto.createHash("sha256").update(rawBody, "utf8").digest("hex")}`;
}

export function providerStatus(payment: RazorpayPaymentLike) {
  const status = typeof payment.status === "string" ? payment.status.toLowerCase() : "";
  if (status === "captured" || payment.captured === true) return "captured" as const;
  if (status === "authorized") return "authorized" as const;
  if (status === "failed") return "failed" as const;
  if (status === "refunded") return "refunded" as const;
  return "created" as const;
}

export function validateProviderPayment(
  order: RazorpayOrderLike,
  payment: RazorpayPaymentLike,
  expectedAmountPaise: number,
  expectedCurrency = RAZORPAY_CURRENCY,
) {
  const errors: string[] = [];
  if (order.amount !== expectedAmountPaise) errors.push("order_amount_mismatch");
  if (payment.amount !== expectedAmountPaise) errors.push("payment_amount_mismatch");
  if (order.currency !== expectedCurrency) errors.push("order_currency_mismatch");
  if (payment.currency !== expectedCurrency) errors.push("payment_currency_mismatch");
  if (payment.order_id !== order.id) errors.push("payment_order_mismatch");
  if (typeof order.id !== "string" || !/^order_[A-Za-z0-9]+$/.test(order.id)) errors.push("invalid_order_id");
  if (typeof payment.id !== "string" || !/^pay_[A-Za-z0-9]+$/.test(payment.id)) errors.push("invalid_payment_id");
  return { valid: errors.length === 0, errors, status: providerStatus(payment) };
}

/**
 * Only fields needed by the settlement function are retained. Razorpay event
 * payloads can contain card, bank, VPA and customer fields that must not be
 * copied into application audit logs or broad operational views.
 */
export function sanitiseWebhookPayload(payload: unknown) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const source = payload as Record<string, unknown>;
  const event = typeof source.event === "string" ? source.event : null;
  const entity = (source.payload as Record<string, unknown> | undefined)?.payment as Record<string, unknown> | undefined;
  const payment = entity?.entity as Record<string, unknown> | undefined;
  if (!event || !payment || typeof payment !== "object") return null;
  const safePayment = {
    id: typeof payment.id === "string" ? payment.id : null,
    order_id: typeof payment.order_id === "string" ? payment.order_id : null,
    amount: Number.isInteger(payment.amount) ? payment.amount : null,
    currency: typeof payment.currency === "string" ? payment.currency : null,
    status: typeof payment.status === "string" ? payment.status : null,
    captured: payment.captured === true,
    error_code: typeof payment.error_code === "string" ? payment.error_code : null,
    error_reason: typeof payment.error_reason === "string" ? payment.error_reason : null,
  };
  return { event, payload: { payment: { entity: safePayment } } };
}

export function publicRazorpayKey() {
  return process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() || process.env.RAZORPAY_KEY_ID?.trim() || "";
}
