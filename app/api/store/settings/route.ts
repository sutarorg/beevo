import { NextRequest } from "next/server";
import { getStoreContext } from "@/lib/server/store";
import { isSupabaseConfigError, jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { InputError, cleanText, normalizeIndianPhone, validateEmail, validateStoreSlug } from "@/lib/validation";

type StoreRow = { id: string; name: string; slug: string; business_name: string | null; description: string | null; whatsapp_number: string; contact_email: string | null; contact_phone: string | null; logo_path: string | null; logo_storage_bucket: string | null; lifecycle_status: string; is_published: boolean };
type SchemaError = { code?: string; message?: string } | null;

function isMissingSchemaResource(error: SchemaError) {
  if (!error) return false;
  const message = (error.message ?? "").toLowerCase();
  return ["42p01", "42703", "pgrst204", "pgrst205"].includes(error.code ?? "")
    || message.includes("does not exist")
    || message.includes("could not find the table")
    || message.includes("could not find the column");
}

function isMissingBrandingRpc(error: SchemaError) {
  if (!error) return false;
  const message = (error.message ?? "").toLowerCase();
  return error.code === "42883" || error.code === "PGRST202" || (message.includes("update_store_branding") && message.includes("not find"));
}

function isMissingContentRpc(error: SchemaError) {
  if (!error) return false;
  const message = (error.message ?? "").toLowerCase();
  return error.code === "42883" || error.code === "PGRST202" || (message.includes("update_store_content") && message.includes("not find"));
}

async function resolve() {
  const context = await getStoreContext({ requireActive: true });
  if (!context.user) return { context, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  if (context.errorCode === "email_not_verified") return { context, response: jsonError("Verify your email before editing your store.", 403, "email_not_verified") };
  if (context.errorCode === "subscription_required") return { context, response: jsonError("An active subscription is required for this workspace.", 402, "subscription_required") };
  if (context.errorCode === "subscription_read_failed") return { context, response: jsonError("We could not verify your subscription access.", 503, "subscription_read_failed") };
  if (context.errorCode === "store_read_failed") return { context, response: jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed") };
  if (!context.store) return { context, response: jsonError("Create your store before editing it.", 404, context.errorCode ?? "store_missing") };
  const { data: store, error: storeError } = await context.supabase
    .from("stores")
    .select("id,name,slug,business_name,description,whatsapp_number,contact_email,contact_phone,logo_path,logo_storage_bucket,lifecycle_status,is_published")
    .eq("id", context.store.id)
    .maybeSingle();
  if (storeError) return { context, response: jsonError("We could not load your store editor.", 500, "store_settings_read_failed") };
  if (!store) return { context, response: jsonError("Store not found.", 404, "store_missing") };

  let { data: settings, error: settingsError } = await context.supabase
    .from("storefront_settings")
    .select("announcement,tagline,show_announcement,shipping_policy,return_policy,terms_policy,updated_at")
    .eq("store_id", context.store.id)
    .maybeSingle();
  // The editor can still open during a rolling deployment before the additive
  // tagline/show-announcement columns exist. Saving stays explicitly disabled
  // by the missing-RPC response below; no false success is reported.
  if (settingsError && isMissingSchemaResource(settingsError)) {
    const legacy = await context.supabase
      .from("storefront_settings")
      .select("announcement,updated_at")
      .eq("store_id", context.store.id)
      .maybeSingle();
    settings = legacy.data ? { ...legacy.data, tagline: null, show_announcement: true, shipping_policy: null, return_policy: null, terms_policy: null } : null;
    settingsError = legacy.error;
  }
  let { data: slugHistory, error: historyError } = await context.supabase
    .from("store_slug_history")
    .select("id,old_slug,new_slug,changed_at")
    .eq("store_id", context.store.id)
    .order("changed_at", { ascending: false })
    .limit(10);
  if (historyError && isMissingSchemaResource(historyError)) {
    slugHistory = [];
    historyError = null;
  }
  if (settingsError || historyError) return { context, response: jsonError("We could not load your store editor.", 500, "store_settings_read_failed") };
  return { context, store: store as StoreRow, settings, slugHistory: slugHistory ?? [], response: null };
}

function output(result: { store: StoreRow; settings: Record<string, unknown> | null; slugHistory: unknown[] }) {
  return {
    store: {
      id: result.store.id,
      name: result.store.name,
      slug: result.store.slug,
      businessName: result.store.business_name,
      description: result.store.description,
      whatsappNumber: result.store.whatsapp_number,
      contactEmail: result.store.contact_email,
      contactPhone: result.store.contact_phone,
      logoPath: result.store.logo_path,
      logoStorageBucket: result.store.logo_storage_bucket,
      lifecycleStatus: result.store.lifecycle_status,
      isPublished: result.store.is_published,
    },
    settings: result.settings ? { announcement: result.settings.announcement ?? "", tagline: result.settings.tagline ?? "", showAnnouncement: result.settings.show_announcement !== false, shippingPolicy: result.settings.shipping_policy ?? "", returnPolicy: result.settings.return_policy ?? "", termsPolicy: result.settings.terms_policy ?? "", updatedAt: result.settings.updated_at } : { announcement: "", tagline: "", showAnnouncement: true, shippingPolicy: "", returnPolicy: "", termsPolicy: "" },
    slugHistory: result.slugHistory,
  };
}

export async function GET() {
  try {
    const result = await resolve();
    if (result.response) return result.response;
    return jsonOk(output(result));
  } catch (error) {
    if (isSupabaseConfigError(error)) return jsonError("Store editing is not configured on this environment yet.", 503, "store_settings_not_configured");
    console.error("store settings GET failed", error);
    return jsonError("We could not load your store editor.", 500, "store_settings_read_failed");
  }
}

export async function PATCH(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const result = await resolve();
    if (result.response) return result.response;
    const body = await request.json() as Record<string, unknown>;
    const name = cleanText(body.name, "Store name", 2, 120);
    const businessName = cleanText(body.businessName, "Business name", 0, 120, false) || null;
    const description = cleanText(body.description, "Description", 0, 5000, false) || null;
    const tagline = cleanText(body.tagline, "Tagline", 0, 180, false) || null;
    const announcement = cleanText(body.announcement, "Announcement", 0, 240, false) || null;
    const whatsappNumber = normalizeIndianPhone(body.whatsappNumber, "WhatsApp number");
    const contactEmail = body.contactEmail === undefined || body.contactEmail === null || body.contactEmail === "" ? null : validateEmail(body.contactEmail);
    const contactPhone = cleanText(body.contactPhone, "Contact phone", 0, 30, false) || null;
    const slug = validateStoreSlug(body.slug);
    if (typeof body.showAnnouncement !== "boolean") throw new InputError("Choose whether to show the announcement", "showAnnouncement");
    const shippingPolicy = cleanText(body.shippingPolicy, "Shipping policy", 0, 5000, false) || null;
    const returnPolicy = cleanText(body.returnPolicy, "Return policy", 0, 5000, false) || null;
    const termsPolicy = cleanText(body.termsPolicy, "Terms policy", 0, 5000, false) || null;
    let { data, error } = await result.context.supabase.rpc("update_store_content", {
      p_store_id: result.store.id,
      p_name: name,
      p_business_name: businessName,
      p_description: description,
      p_tagline: tagline,
      p_whatsapp_number: whatsappNumber,
      p_contact_email: contactEmail,
      p_contact_phone: contactPhone,
      p_slug: slug,
      p_announcement: announcement,
      p_show_announcement: body.showAnnouncement,
      p_shipping_policy: shippingPolicy,
      p_return_policy: returnPolicy,
      p_terms_policy: termsPolicy,
    });
    // During a rolling migration, keep the original branding contract usable
    // only when no new store-content fields were requested. Never report a
    // false success for policy text on an older database.
    if (error && isMissingContentRpc(error) && !shippingPolicy && !returnPolicy && !termsPolicy) {
      const legacy = await result.context.supabase.rpc("update_store_branding", {
        p_store_id: result.store.id,
        p_name: name,
        p_business_name: businessName,
        p_description: description,
        p_tagline: tagline,
        p_whatsapp_number: whatsappNumber,
        p_contact_email: contactEmail,
        p_contact_phone: contactPhone,
        p_slug: slug,
        p_announcement: announcement,
        p_show_announcement: body.showAnnouncement,
      });
      data = legacy.data;
      error = legacy.error;
    }
    if (error) {
      if (error.code === "23505") return jsonError("That store URL is already in use.", 409, "store_slug_exists", "slug");
      if (isMissingContentRpc(error) || isMissingBrandingRpc(error)) return jsonError("Store editing is not available until the latest database migration is applied.", 503, "store_editor_not_migrated");
      return jsonError("We could not save your store settings.", 400, "store_settings_save_failed");
    }
    const updated = Array.isArray(data) ? data[0] : data;
    return jsonOk({ ok: true, store: updated, message: "Store settings saved." });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof SyntaxError) return jsonError("Send a valid store update.", 400, "invalid_json");
    if (isSupabaseConfigError(error)) return jsonError("Store editing is not configured on this environment yet.", 503, "store_settings_not_configured");
    console.error("store settings PATCH failed", error);
    return jsonError("We could not save your store settings.", 500, "store_settings_save_failed");
  }
}
