import { NextRequest } from "next/server";
import { getAdminContext } from "@/lib/server/admin";
import { createRazorpayClient, providerStatus, validateProviderPayment } from "@/lib/server/razorpay";
import { sendTransactionalEmail } from "@/lib/server/email";
import { isProtectedJobRequest, jobRunKey } from "@/lib/server/job-auth";
import { jsonError, jsonOk } from "@/lib/http";

export const dynamic = "force-dynamic";

const JOBS = new Set(["expire_subscriptions", "reconcile_payments", "retry_email", "cleanup_uploads", "aggregate_analytics", "all"]);

type JobResult = { job: string; processed: number; skipped?: boolean; detail?: string };

async function executeJob(admin: ReturnType<typeof import("@/lib/supabase/server").createAdminClient>, job: string): Promise<JobResult> {
  if (job === "expire_subscriptions") {
    const { data, error } = await admin.rpc("expire_due_subscriptions", { p_limit: 500 });
    if (error) throw error;
    return { job, processed: Number(data ?? 0) };
  }

  if (job === "aggregate_analytics") {
    const { data, error } = await admin.rpc("aggregate_analytics_daily", { p_since: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10) });
    if (error) throw error;
    return { job, processed: Number(data ?? 0) };
  }

  if (job === "retry_email") {
    const { data: claimed, error: claimError } = await admin.rpc("claim_email_outbox", { p_limit: 25 });
    if (claimError) throw claimError;
    let processed = 0;
    for (const message of claimed ?? []) {
      try {
        const providerMessageId = await sendTransactionalEmail({ to: message.to_email, subject: message.subject, text: message.body });
        const { error } = await admin.rpc("complete_email_outbox", { p_id: message.id, p_provider_message_id: providerMessageId ?? "resend-accepted" });
        if (error) throw error;
        processed += 1;
      } catch (error) {
        await admin.rpc("fail_email_outbox", { p_id: message.id, p_error: error instanceof Error ? error.message : "Email delivery failed" });
      }
    }
    return { job, processed, detail: `claimed ${claimed?.length ?? 0}` };
  }

  if (job === "cleanup_uploads") {
    const { data: claimed, error: claimError } = await admin.rpc("claim_storage_cleanup", { p_limit: 100 });
    if (claimError) throw claimError;
    let processed = 0;
    for (const item of claimed ?? []) {
      try {
        const { error } = await admin.storage.from(item.bucket_id).remove([item.storage_path]);
        if (error) throw error;
        await admin.rpc("finish_storage_cleanup", { p_id: item.id, p_ok: true, p_error: null });
        processed += 1;
      } catch (error) {
        await admin.rpc("finish_storage_cleanup", { p_id: item.id, p_ok: false, p_error: error instanceof Error ? error.message : "Storage cleanup failed" });
      }
    }
    return { job, processed, detail: `claimed ${claimed?.length ?? 0}` };
  }

  if (job === "reconcile_payments") {
    const { data: claimed, error: claimError } = await admin.rpc("claim_pending_subscription_payments", { p_limit: 100 });
    if (claimError) throw claimError;
    const razorpay = createRazorpayClient();
    let processed = 0;
    for (const pending of claimed ?? []) {
      try {
        const order = await razorpay.orders.fetch(pending.razorpay_order_id);
        // Razorpay exposes payments only after a payment attempt; an order
        // fetch still leaves the pending row safe for the next retry.
        const payments = await razorpay.orders.fetchPayments(pending.razorpay_order_id);
        const payment = payments.items?.[0];
        if (!payment) continue;
        const check = validateProviderPayment(order, payment, pending.expected_amount_paise, pending.currency);
        if (!check.valid) continue;
        const { error } = await admin.rpc("settle_subscription_payment", {
          p_razorpay_order_id: pending.razorpay_order_id,
          p_razorpay_payment_id: payment.id,
          p_amount_paise: pending.expected_amount_paise,
          p_currency: pending.currency,
          p_provider_status: providerStatus(payment),
          p_source: "reconciliation",
          p_actor_id: null,
        });
        if (error) throw error;
        processed += 1;
      } catch (error) {
        // A transient provider failure must not make the whole batch lose its
        // other rows. The claim attempt is recorded and the next run retries.
        console.warn("subscription reconciliation item failed", error instanceof Error ? error.message : "unknown provider error");
      }
    }
    return { job, processed, detail: `claimed ${claimed?.length ?? 0}` };
  }

  throw new Error("Unsupported job");
}

async function run(request: NextRequest) {
  if (!isProtectedJobRequest(request)) return jsonError("This scheduled endpoint requires its job token.", 401, "job_unauthorized");
  const requested = request.nextUrl.searchParams.get("job") ?? "all";
  if (!JOBS.has(requested)) return jsonError("Choose a valid scheduled job.", 400, "invalid_job");

  const adminResult = await getAdminContextForJob();
  if (!adminResult) return jsonError("Background jobs are not configured on this environment yet.", 503, "jobs_not_configured");
  const { admin } = adminResult;
  const requestedJobs = requested === "all" ? ["expire_subscriptions", "reconcile_payments", "retry_email", "cleanup_uploads", "aggregate_analytics"] : [requested];
  const results: JobResult[] = [];

  for (const job of requestedJobs) {
    const runKey = jobRunKey(request, job);
    const { data: existing } = await admin.from("job_runs").select("id,status,started_at,result").eq("job_name", job).eq("run_key", runKey).maybeSingle();
    if (existing?.status === "succeeded") {
      results.push({ job, processed: Number(existing.result?.processed ?? 0), skipped: true, detail: "idempotent retry" });
      continue;
    }
    if (existing?.status === "running" && new Date(existing.started_at).getTime() > Date.now() - 15 * 60 * 1000) {
      results.push({ job, processed: 0, skipped: true, detail: "run already in progress" });
      continue;
    }
    const runRow = existing
      ? await admin.from("job_runs").update({ status: "running", started_at: new Date().toISOString(), finished_at: null, error_message: null }).eq("id", existing.id)
      : await admin.from("job_runs").insert({ job_name: job, run_key: runKey, status: "running" });
    if (runRow.error) {
      results.push({ job, processed: 0, skipped: true, detail: "could not claim run" });
      continue;
    }
    try {
      const result = await executeJob(admin, job);
      await admin.from("job_runs").update({ status: "succeeded", finished_at: new Date().toISOString(), result }).eq("job_name", job).eq("run_key", runKey);
      results.push(result);
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 500) : "Job failed";
      await admin.from("job_runs").update({ status: "failed", finished_at: new Date().toISOString(), error_message: message, result: {} }).eq("job_name", job).eq("run_key", runKey);
      results.push({ job, processed: 0, detail: message });
    }
  }
  return jsonOk({ ok: true, results });
}

async function getAdminContextForJob() {
  try {
    const { createAdminClient } = await import("@/lib/supabase/server");
    return { admin: createAdminClient() };
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  return run(request);
}

export async function GET(request: NextRequest) {
  return run(request);
}
