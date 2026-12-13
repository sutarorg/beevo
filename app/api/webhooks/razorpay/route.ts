import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getRazorpayWebhookSecret, sanitiseWebhookPayload, verifyWebhookSignature, webhookEventId } from "@/lib/server/razorpay";
import { jsonError, jsonOk } from "@/lib/http";

export const dynamic = "force-dynamic";

const SUPPORTED_EVENTS = new Set(["payment.authorized", "payment.captured", "payment.failed", "payment.refunded"]);

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    if (rawBody.length === 0 || rawBody.length > 1_000_000) return jsonError("Invalid webhook body.", 400, "invalid_webhook_body");
    const signature = request.headers.get("x-razorpay-signature");
    const webhookSecret = getRazorpayWebhookSecret();
    if (!signature || !verifyWebhookSignature(rawBody, signature, webhookSecret)) return jsonError("Webhook signature could not be verified.", 401, "invalid_webhook_signature");

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return jsonError("Webhook body is not valid JSON.", 400, "invalid_webhook_json");
    }
    const safe = sanitiseWebhookPayload(parsed);
    if (!safe || !SUPPORTED_EVENTS.has(safe.event)) return jsonError("Unsupported Razorpay webhook event.", 400, "unsupported_webhook_event");

    const eventId = webhookEventId(rawBody, request.headers.get("x-razorpay-event-id"));
    const payloadHash = crypto.createHash("sha256").update(rawBody, "utf8").digest("hex");
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("process_razorpay_webhook", {
      p_event_id: eventId,
      p_event_name: safe.event,
      p_payload: safe,
      p_payload_hash: payloadHash,
    });
    if (error) {
      console.error("Razorpay webhook persistence failed", error);
      return jsonError("Webhook could not be recorded.", 503, "webhook_processing_failed");
    }
    const result = Array.isArray(data) ? data[0] : data;
    // A valid, durable webhook receives a 2xx even when it is an old duplicate,
    // an unrelated order, or a rejected mismatch. This prevents provider retry
    // storms; the event row remains available for admin review.
    return jsonOk({ received: true, result: result?.result ?? "processed" });
  } catch (error) {
    if (error instanceof Error && /razorpay.*configuration/i.test(error.message)) return jsonError("Razorpay webhook is not configured on this environment yet.", 503, "webhook_not_configured");
    console.error("Razorpay webhook route failed", error);
    return jsonError("Webhook processing failed.", 503, "webhook_processing_failed");
  }
}
