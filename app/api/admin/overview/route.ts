import { NextRequest } from "next/server";
import { getAdminContext, adminErrorResponse } from "@/lib/server/admin";
import { jsonError, jsonOk } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest) {
  try {
    const result = await getAdminContext();
    if (result.error) {
      const error = adminErrorResponse(result.error);
      return jsonError(error.message, error.status, error.code);
    }
    const { admin } = result.context;
    const [profiles, stores, products, subscriptions, payments, contacts, events, outbox, webhooks, jobs, admins, recentStores, recentContacts, recentAudits] = await Promise.all([
      admin.from("profiles").select("id", { count: "exact", head: true }),
      admin.from("stores").select("id", { count: "exact", head: true }),
      admin.from("products").select("id,name,store_id,publication_status,available,created_at", { count: "exact" }).order("created_at", { ascending: false }).limit(100),
      admin.from("store_subscriptions").select("id,status,current_period_end", { count: "exact" }),
      admin.from("subscription_payments").select("id,status,amount_paise,currency,created_at,razorpay_order_id,razorpay_payment_id,subscription_id", { count: "exact" }).order("created_at", { ascending: false }).limit(50),
      admin.from("contact_submissions").select("id,name,email,subject,status,created_at,email_outbox_id", { count: "exact" }).order("created_at", { ascending: false }).limit(50),
      admin.from("analytics_events").select("id", { count: "exact", head: true }),
      admin.from("email_outbox").select("id,status,attempts,next_attempt_at,last_error", { count: "exact" }).in("status", ["queued", "processing", "failed"]).limit(50),
      admin.from("payment_webhook_events").select("id,event_id,event_name,status,received_at,processed_at,last_error", { count: "exact" }).order("received_at", { ascending: false }).limit(50),
      admin.from("job_runs").select("id,job_name,run_key,status,started_at,finished_at,result,error_message", { count: "exact" }).order("started_at", { ascending: false }).limit(30),
      admin.from("admin_users").select("user_id,role,enabled,created_at,disabled_at"),
      admin.from("stores").select("id,name,slug,owner_id,lifecycle_status,is_published,selected_plan_id,created_at,updated_at").order("created_at", { ascending: false }).limit(50),
      admin.from("contact_submissions").select("id,name,email,subject,message,status,created_at,email_outbox_id").order("created_at", { ascending: false }).limit(20),
      admin.from("audit_logs").select("id,actor_id,action,entity,entity_id,payload,created_at").order("created_at", { ascending: false }).limit(50),
    ]);
    const firstError = [profiles, stores, products, subscriptions, payments, contacts, events, outbox, webhooks, jobs, admins, recentStores, recentContacts, recentAudits].find((entry) => entry.error);
    if (firstError?.error) {
      console.error("admin overview query failed", firstError.error);
      return jsonError("The admin overview could not be loaded.", 500, "admin_read_failed");
    }

    return jsonOk({
      counts: {
        merchants: profiles.count ?? 0,
        stores: stores.count ?? 0,
        products: products.count ?? 0,
        subscriptions: subscriptions.count ?? 0,
        activeSubscriptions: (subscriptions.data ?? []).filter((row) => row.status === "active" && row.current_period_end && new Date(row.current_period_end).getTime() > Date.now()).length,
        payments: payments.count ?? 0,
        contacts: contacts.count ?? 0,
        analyticsEvents: events.count ?? 0,
        pendingEmails: (outbox.data ?? []).filter((row) => row.status === "queued" || row.status === "processing").length,
        failedEmails: (outbox.data ?? []).filter((row) => row.status === "failed").length,
        webhookEvents: webhooks.count ?? 0,
      },
      admins: admins.data ?? [],
      stores: recentStores.data ?? [],
      products: products.data ?? [],
      payments: payments.data ?? [],
      contacts: recentContacts.data ?? [],
      outbox: outbox.data ?? [],
      webhooks: webhooks.data ?? [],
      jobs: jobs.data ?? [],
      audits: recentAudits.data ?? [],
    });
  } catch (error) {
    console.error("admin overview route failed", error);
    return jsonError("The admin overview could not be loaded.", 500, "admin_read_failed");
  }
}
