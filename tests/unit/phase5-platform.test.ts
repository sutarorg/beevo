import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { PLANS } from "@/lib/site";
import { emailRetryDelaySeconds } from "@/lib/server/email";
import { sanitiseWebhookPayload, validateProviderPayment, verifyCheckoutSignature, verifyWebhookSignature } from "@/lib/server/razorpay";
import { isProtectedJobRequest, jobRunKey } from "@/lib/server/job-auth";
import { NextRequest } from "next/server";

describe("Phase 5 fixed subscription and provider boundaries", () => {
  it("keeps exactly the three server-reviewed subscription terms", () => {
    expect(PLANS).toHaveLength(3);
    expect(PLANS.map((plan) => [plan.id, plan.months, plan.pricePaise])).toEqual([
      ["monthly", 1, 29900],
      ["quarterly", 3, 79900],
      ["annual", 12, 249900],
    ]);
  });

  it("verifies checkout signatures and rejects tampering", () => {
    const secret = "test-secret";
    const orderId = "order_ABC123";
    const paymentId = "pay_XYZ789";
    const signature = createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
    expect(verifyCheckoutSignature(orderId, paymentId, signature, secret)).toBe(true);
    expect(verifyCheckoutSignature(orderId, paymentId, `${signature.slice(0, -1)}0`, secret)).toBe(false);
    expect(verifyCheckoutSignature("order_other", paymentId, signature, secret)).toBe(false);
  });

  it("verifies the exact raw webhook body, not parsed/re-serialized JSON", () => {
    const secret = "webhook-secret";
    const raw = '{"event":"payment.captured","payload":{"payment":{}}}';
    const signature = createHmac("sha256", secret).update(raw).digest("hex");
    expect(verifyWebhookSignature(raw, signature, secret)).toBe(true);
    expect(verifyWebhookSignature(`${raw}\n`, signature, secret)).toBe(false);
  });

  it("rejects amount, currency and order mismatches before settlement", () => {
    const order = { id: "order_ABC123", amount: 29900, currency: "INR" };
    const payment = { id: "pay_XYZ789", order_id: "order_ABC123", amount: 29900, currency: "INR", status: "captured" };
    expect(validateProviderPayment(order, payment, 29900)).toMatchObject({ valid: true, status: "captured" });
    expect(validateProviderPayment({ ...order, amount: 79900 }, payment, 29900).errors).toContain("order_amount_mismatch");
    expect(validateProviderPayment(order, { ...payment, currency: "USD" }, 29900).errors).toContain("payment_currency_mismatch");
    expect(validateProviderPayment(order, { ...payment, order_id: "order_other" }, 29900).errors).toContain("payment_order_mismatch");
  });

  it("sanitises webhook payloads and excludes card/customer credentials", () => {
    const safe = sanitiseWebhookPayload({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_XYZ789", order_id: "order_ABC123", amount: 29900, currency: "INR", status: "captured", card: { number: "secret" }, email: "customer@example.com" } } },
    });
    expect(safe).toEqual({ event: "payment.captured", payload: { payment: { entity: expect.objectContaining({ id: "pay_XYZ789", amount: 29900 }) } } });
    expect(JSON.stringify(safe)).not.toContain("secret");
    expect(JSON.stringify(safe)).not.toContain("customer@example.com");
  });

  it("uses bounded retry backoff for Resend failures", () => {
    expect(emailRetryDelaySeconds(0)).toBe(60);
    expect(emailRetryDelaySeconds(1)).toBe(120);
    expect(emailRetryDelaySeconds(10)).toBe(61440);
    expect(emailRetryDelaySeconds(100)).toBe(86400);
  });

  it("requires the protected cron token and supports stable idempotency keys", () => {
    const previous = process.env.JOB_RUNNER_TOKEN;
    process.env.JOB_RUNNER_TOKEN = "a".repeat(40);
    const valid = new NextRequest("https://beevo.test/api/jobs/?job=all", { headers: { authorization: `Bearer ${process.env.JOB_RUNNER_TOKEN}`, "x-job-run-id": "run-12345678" } });
    const invalid = new NextRequest("https://beevo.test/api/jobs/?job=all", { headers: { authorization: "Bearer wrong" } });
    expect(isProtectedJobRequest(valid)).toBe(true);
    expect(isProtectedJobRequest(invalid)).toBe(false);
    expect(jobRunKey(valid, "all")).toBe("all:run-12345678");
    if (previous === undefined) delete process.env.JOB_RUNNER_TOKEN; else process.env.JOB_RUNNER_TOKEN = previous;
  });
});
