import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { logServerError, requestIdFrom } from "@/lib/observability";
import { cleanText, InputError, normalizeIndianPhone, slugifyStoreName, validateCategory, validateEmail, validateFirstProduct, validatePlanId, validateStoreSlug } from "@/lib/validation";

type DraftField =
  | "business_name" | "business_category" | "contact_person" | "store_name" | "slug" | "store_description"
  | "whatsapp_number" | "business_contact_email" | "business_contact_phone" | "product_type" | "product_name"
  | "product_description" | "product_price_paise" | "selected_plan_id" | "current_step";
type DraftRecord = Record<DraftField, unknown>;
const DRAFT_RESPONSE_FIELDS = [
  "business_name", "business_category", "contact_person", "store_name", "slug", "store_description",
  "whatsapp_number", "business_contact_email", "business_contact_phone", "product_type", "product_name",
  "product_description", "product_price_paise", "selected_plan_id", "current_step", "created_at", "updated_at",
] as const;

function sanitizeDraft(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const source = value as Record<string, unknown>;
  return Object.fromEntries(DRAFT_RESPONSE_FIELDS.filter((field) => source[field] !== undefined).map((field) => [field, source[field]]));
}

async function getAuthenticatedClient() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  return { supabase, user: data.user, error };
}

async function getExistingStore(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  // Onboarding only needs an existence check. Keeping this projection to the
  // stable primary key avoids optional store-column mismatches. A failed
  // existence check must not prevent a seller from resuming a valid draft;
  // the completion RPC remains the authoritative one-store guard.
  try {
    const { data, error } = await supabase.from("stores").select("id").eq("owner_id", userId).limit(1).maybeSingle();
    return { data, error };
  } catch (error) {
    return { data: null, error };
  }
}

function pickDraft(body: Record<string, unknown>): Partial<DraftRecord> {
  const draft: Partial<DraftRecord> = {};
  const hasInput = (value: unknown) => typeof value === "string" && value.trim().length > 0;
  // Draft saves are intentionally partial. Completion below is strict; an
  // untouched future step must not be rejected merely because its fields are blank.
  if (hasInput(body.businessName)) draft.business_name = cleanText(body.businessName, "Business name", 2, 120);
  if (hasInput(body.businessCategory)) draft.business_category = validateCategory(body.businessCategory);
  if (hasInput(body.contactPerson)) draft.contact_person = cleanText(body.contactPerson, "Contact person", 2, 120);
  if (hasInput(body.storeName)) draft.store_name = cleanText(body.storeName, "Store name", 2, 120);
  if (hasInput(body.slug)) draft.slug = validateStoreSlug(body.slug);
  if (body.storeDescription !== undefined) draft.store_description = cleanText(body.storeDescription, "Store description", 0, 1000, false);
  if (hasInput(body.whatsappNumber)) draft.whatsapp_number = normalizeIndianPhone(body.whatsappNumber);
  if (hasInput(body.contactEmail)) draft.business_contact_email = validateEmail(body.contactEmail);
  if (hasInput(body.contactPhone)) draft.business_contact_phone = normalizeIndianPhone(body.contactPhone, "Business contact number");
  if (body.selectedPlanId !== undefined) draft.selected_plan_id = validatePlanId(body.selectedPlanId);
  if (body.currentStep !== undefined) {
    const step = Number(body.currentStep);
    if (!Number.isInteger(step) || step < 1 || step > 5) throw new InputError("Invalid onboarding step", "currentStep");
    draft.current_step = step;
  }
  if (body.firstProduct !== undefined) {
    const product = validateFirstProduct(body.firstProduct, true);
    if (product) {
      draft.product_type = product.product_type;
      draft.product_name = product.name;
      draft.product_description = product.description;
      draft.product_price_paise = product.price_paise;
    } else {
      draft.product_type = null;
      draft.product_name = null;
      draft.product_description = null;
      draft.product_price_paise = null;
    }
  }
  return draft;
}

function mergedValue(body: Record<string, unknown>, draft: Record<string, unknown> | null, key: string) {
  const bodyKey = {
    business_name: "businessName", business_category: "businessCategory", contact_person: "contactPerson",
    store_name: "storeName", slug: "slug", store_description: "storeDescription", whatsapp_number: "whatsappNumber",
    business_contact_email: "contactEmail", business_contact_phone: "contactPhone", selected_plan_id: "selectedPlanId",
  }[key];
  return bodyKey && body[bodyKey] !== undefined ? body[bodyKey] : draft?.[key];
}

export async function GET(request: NextRequest) {
  const requestId = requestIdFrom(request);
  try {
    const { supabase, user, error } = await getAuthenticatedClient();
    if (error || !user) return jsonError("You must be logged in to continue.", 401, "unauthenticated", undefined, requestId);
    if (!user.email_confirmed_at) return jsonError("Verify your email before continuing.", 403, "email_not_verified", undefined, requestId);
    const [{ data: draft, error: draftError }, storeLookup] = await Promise.all([
      // Read the row shape from PostgREST so older projects with an extra or
      // not-yet-cached optional column do not fail the entire onboarding load.
      supabase.from("onboarding_drafts").select("*").eq("user_id", user.id).limit(1).maybeSingle(),
      getExistingStore(supabase, user.id),
    ]);
    if (draftError) {
      logServerError("onboarding_draft_read_failed", requestId, draftError);
      return jsonError("We could not load your saved onboarding progress.", 500, "onboarding_read_failed", undefined, requestId);
    }
    if (storeLookup.error) logServerError("onboarding_store_lookup_failed", requestId, storeLookup.error);
    return jsonOk({
      user: { email: user.email ?? null, emailConfirmedAt: user.email_confirmed_at ?? null },
      draft: sanitizeDraft(draft),
      // Store lookup is only a redirect convenience. Do not turn a stale
      // store projection/RLS issue into a page-level onboarding failure.
      store: storeLookup.data,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured", undefined, requestId);
    logServerError("onboarding_get_failed", requestId, error);
    return jsonError("Something went wrong while loading onboarding.", 500, "onboarding_read_failed", undefined, requestId);
  }
}

export async function POST(request: NextRequest) {
  const requestId = requestIdFrom(request);
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const body = await request.json() as Record<string, unknown>;
    const { supabase, user, error: authError } = await getAuthenticatedClient();
    if (authError || !user) return jsonError("You must be logged in to continue.", 401, "unauthenticated", undefined, requestId);
    if (!user.email_confirmed_at) return jsonError("Verify your email before continuing.", 403, "email_not_verified", undefined, requestId);
    const { data: existingStore, error: storeLookupError } = await getExistingStore(supabase, user.id);
    if (storeLookupError) logServerError("onboarding_store_lookup_failed", requestId, storeLookupError);
    if (existingStore) return jsonOk({ ok: true, existing: true, store: existingStore, redirect: "/dashboard/" });

    const draftPatch = pickDraft(body);
    const action = body.action === "complete" ? "complete" : "draft";
    if (action === "draft") {
      const row = { user_id: user.id, ...draftPatch };
      const { error } = await supabase.from("onboarding_drafts").upsert(row, { onConflict: "user_id" });
      if (error) return jsonError("We could not save this step. Try again.", 400, "onboarding_save_failed");
      return jsonOk({ ok: true, saved: true, currentStep: draftPatch.current_step ?? 1 });
    }

    const { data: savedDraft, error: draftError } = await supabase.from("onboarding_drafts").select("*").eq("user_id", user.id).limit(1).maybeSingle();
    if (draftError) return jsonError("We could not load your saved onboarding progress.", 500, "onboarding_read_failed");
    const merged = { ...(savedDraft ?? {}), ...draftPatch } as Record<string, unknown>;

    const businessName = cleanText(mergedValue(body, merged, "business_name"), "Business name", 2, 120);
    const businessCategory = validateCategory(mergedValue(body, merged, "business_category"));
    const contactPerson = cleanText(mergedValue(body, merged, "contact_person"), "Contact person", 2, 120);
    const storeName = cleanText(mergedValue(body, merged, "store_name"), "Store name", 2, 120);
    const slugSource = mergedValue(body, merged, "slug") || slugifyStoreName(storeName);
    const slug = validateStoreSlug(slugSource);
    const description = cleanText(mergedValue(body, merged, "store_description"), "Store description", 0, 1000, false);
    const whatsappNumber = normalizeIndianPhone(mergedValue(body, merged, "whatsapp_number"));
    const contactEmail = mergedValue(body, merged, "business_contact_email") ? validateEmail(mergedValue(body, merged, "business_contact_email")) : (user.email ?? "");
    const contactPhone = mergedValue(body, merged, "business_contact_phone") ? normalizeIndianPhone(mergedValue(body, merged, "business_contact_phone"), "Business contact number") : whatsappNumber;
    const selectedPlanId = validatePlanId(mergedValue(body, merged, "selected_plan_id"));

    let firstProduct = null;
    const hasProduct = body.firstProduct !== undefined ? body.firstProduct : (merged.product_name ? {
      product_type: merged.product_type,
      name: merged.product_name,
      description: merged.product_description,
      price: Number(merged.product_price_paise ?? 0) / 100,
    } : null);
    if (hasProduct) firstProduct = validateFirstProduct(hasProduct, true);

    // Keep profile data current without accepting a user id from the browser.
    const { error: profileError } = await supabase.from("profiles").update({ full_name: contactPerson, whatsapp_number: whatsappNumber }).eq("id", user.id);
    if (profileError) return jsonError("We could not save your contact details.", 400, "profile_update_failed");

    const { data: created, error: createError } = await supabase.rpc("create_store_for_current_user", {
      p_business_name: businessName,
      p_business_category: businessCategory,
      p_contact_person: contactPerson,
      p_store_name: storeName,
      p_slug: slug,
      p_description: description || null,
      p_whatsapp_number: whatsappNumber,
      p_contact_email: contactEmail || null,
      p_contact_phone: contactPhone || null,
      p_selected_plan_id: selectedPlanId,
      p_first_product: firstProduct,
    });
    if (createError) {
      if (createError.code === "23505" || createError.message.toLowerCase().includes("already in use") || createError.message.toLowerCase().includes("already owns")) {
        return jsonError("That store URL or store ownership is already in use. Choose another URL or open your dashboard.", 409, "store_conflict", "slug");
      }
      if (createError.code === "22023") return jsonError("Please review your store details and try again.", 400, "onboarding_validation_failed");
      console.error("store creation RPC failed", createError);
      return jsonError("We could not create your store. Try again.", 500, "store_create_failed");
    }

    await supabase.from("onboarding_drafts").delete().eq("user_id", user.id);
    const store = Array.isArray(created) ? created[0] : created;
    return jsonOk({ ok: true, store, redirect: "/dashboard/" }, 201);
  } catch (error) {
    if (error instanceof SyntaxError) return jsonError("Send valid form data.", 400, "invalid_json");
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("onboarding POST failed", error);
    return jsonError("Something went wrong while saving onboarding.", 500, "onboarding_save_failed");
  }
}
