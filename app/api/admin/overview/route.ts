import { getAdminContext, adminErrorResponse, isAdminConfigurationError } from "@/lib/server/admin";
import { jsonError, jsonOk } from "@/lib/http";

export const dynamic = "force-dynamic";

export function isOptionalPhase10ReadError(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  const code = (error.code ?? "").toLowerCase();
  const message = (error.message ?? "").toLowerCase();
  return ["42p01", "42703", "42501", "pgrst204", "pgrst205"].includes(code)
    && message.includes("seller_payment");
}

export async function GET() {
  try {
    const result = await getAdminContext();
    if (result.error) {
      const error = adminErrorResponse(result.error);
      return jsonError(error.message, error.status, error.code);
    }
    const { admin } = result.context;
    const [profiles, sellers, stores, products, subscriptions, payments, sellerPayments, contacts, events, outbox, webhooks, jobs, admins, recentStores, recentContacts, recentAudits, financial] = await Promise.all([
      admin.from("profiles").select("id", { count: "exact", head: true }),
      admin.from("profiles").select("id,email,full_name,whatsapp_number,created_at,updated_at").order("created_at", { ascending: false }).limit(100),
      admin.from("stores").select("id", { count: "exact", head: true }),
      admin.from("products").select("id,name,store_id,publication_status,available,created_at", { count: "exact" }).order("created_at", { ascending: false }).limit(100),
      admin.from("store_subscriptions").select("id,store_id,plan_id,status,access_source,current_period_start,current_period_end,created_at", { count: "exact" }).order("created_at", { ascending: false }).limit(100),
      admin.from("subscription_payments").select("id,status,amount_paise,currency,created_at,razorpay_order_id,razorpay_payment_id,subscription_id", { count: "exact" }).order("created_at", { ascending: false }).limit(50),
      admin.from("seller_payment_records").select("id,store_id,order_id,amount_paise,method,note,recorded_at", { count: "exact" }).order("recorded_at", { ascending: false }).limit(50),
      admin.from("contact_submissions").select("id,name,email,subject,status,created_at,email_outbox_id", { count: "exact" }).order("created_at", { ascending: false }).limit(50),
      admin.from("analytics_events").select("id", { count: "exact", head: true }),
      admin.from("email_outbox").select("id,status,attempts,next_attempt_at,last_error", { count: "exact" }).in("status", ["queued", "processing", "failed"]).limit(50),
      admin.from("payment_webhook_events").select("id,event_id,event_name,status,received_at,processed_at,last_error", { count: "exact" }).order("received_at", { ascending: false }).limit(50),
      admin.from("job_runs").select("id,job_name,run_key,status,started_at,finished_at,result,error_message", { count: "exact" }).order("started_at", { ascending: false }).limit(30),
      admin.from("admin_users").select("user_id,role,enabled,created_at,disabled_at"),
      admin.from("stores").select("id,name,slug,owner_id,lifecycle_status,is_published,selected_plan_id,created_at,updated_at").order("created_at", { ascending: false }).limit(50),
      admin.from("contact_submissions").select("id,name,email,subject,message,status,created_at,email_outbox_id").order("created_at", { ascending: false }).limit(20),
      admin.from("audit_logs").select("id,actor_id,action,entity,entity_id,payload,created_at").order("created_at", { ascending: false }).limit(50),
      admin.rpc("get_admin_financial_overview", { p_since: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString() }),
    ]);
    const firstError = [profiles, sellers, stores, products, subscriptions, payments, contacts, events, outbox, webhooks, jobs, admins, recentStores, recentContacts, recentAudits].find((entry) => entry.error);
    const financialCode = (financial.error?.code ?? "").toUpperCase();
    if (financial.error && ["42883", "PGRST202"].includes(financialCode)) {
      return jsonError("The admin financial aggregate migration is not applied on this environment yet.", 503, "admin_financial_contract_unavailable");
    }
    const overviewError = firstError?.error ?? financial.error ?? (sellerPayments.error && !isOptionalPhase10ReadError(sellerPayments.error) ? sellerPayments.error : null);
    if (overviewError) {
      console.error("admin overview query failed", overviewError);
      if (isAdminConfigurationError(overviewError)) return jsonError("Admin overview is not configured. Apply the admin registry migrations and grant the server service-role read privileges.", 503, "admin_not_configured");
      return jsonError("The admin overview could not be loaded.", 500, "admin_read_failed");
    }
    const sellerPaymentRows = sellerPayments.error ? [] : sellerPayments.data ?? [];

    return jsonOk({
      financial: financial.data,
      diagnostics: {
        financialAggregate: { status: "ok", source: String(financial.data?.source ?? "server aggregate") },
        sellerPaymentLedger: sellerPayments.error ? { status: "unavailable", reason: "Optional commerce workspace ledger is not readable on this deployment." } : { status: "ok", reason: "Seller-reported customer order records are available." },
        adminRegistry: { status: "ok", reason: "This response passed the database-backed admin_users registry check." },
        providerBoundary: { status: "ok", reason: "Only server-verified INR subscription payments feed the finance aggregate." },
      },
      counts: {
        merchants: Number(financial.data?.sellerCount ?? profiles.count ?? 0),
        stores: Number(financial.data?.storeCount ?? stores.count ?? 0),
        products: Number(financial.data?.productCount ?? products.count ?? 0),
        subscriptions: subscriptions.count ?? 0,
        activeSubscriptions: Number(financial.data?.activePaidSubscriptions ?? 0),
        payments: payments.count ?? 0,
        sellerPaymentRecords: sellerPayments.error ? 0 : sellerPayments.count ?? 0,
        contacts: contacts.count ?? 0,
        analyticsEvents: events.count ?? 0,
        pendingEmails: (outbox.data ?? []).filter((row) => row.status === "queued" || row.status === "processing").length,
        failedEmails: (outbox.data ?? []).filter((row) => row.status === "failed").length,
        webhookEvents: webhooks.count ?? 0,
      },
      admins: admins.data ?? [],
      sellers: sellers.data ?? [],
      subscriptions: subscriptions.data ?? [],
      stores: recentStores.data ?? [],
      products: products.data ?? [],
      payments: payments.data ?? [],
      sellerPayments: sellerPaymentRows,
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
