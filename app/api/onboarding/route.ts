import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { logServerError, requestIdFrom } from "@/lib/observability";
import { readOnboardingSubscription } from "@/lib/server/onboarding-entitlement";
import {
  cleanText,
  InputError,
  normalizeIndianPhone,
  validateCategory,
  validateEmail,
  validateFirstProduct,
  validatePlanId,
  validateStoreSlug,
} from "@/lib/validation";

type DraftField =
  | "business_name" | "business_category" | "contact_person" | "store_name" | "slug" | "store_description"
  | "whatsapp_number" | "business_contact_email" | "business_contact_phone" | "product_type" | "product_name"
  | "product_description" | "product_price_paise" | "selected_plan_id" | "current_step";
type DraftValues = Partial<Record<DraftField, unknown>>;
type DraftRow = DraftValues & { user_id?: unknown };
type RequestBody = Record<string, unknown>;
type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type SupabaseResultError = {
  code?: string;
  details?: string;
  hint?: string;
  message?: string;
  status?: number;
};

const DRAFT_FIELDS: readonly DraftField[] = [
  "business_name", "business_category", "contact_person", "store_name", "slug", "store_description",
  "whatsapp_number", "business_contact_email", "business_contact_phone", "product_type", "product_name",
  "product_description", "product_price_paise", "selected_plan_id", "current_step",
];
const DRAFT_SELECT = ["user_id", ...DRAFT_FIELDS].join(",");

function hasOwn(value: RequestBody, key: string) {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function malformedDraftError(message: string, code = "onboarding_response_invalid") {
  const error = new Error(message) as Error & SupabaseResultError;
  error.code = code;
  return error;
}

function sanitizeDraft(value: DraftRow | null) {
  if (!value) return null;
  return Object.fromEntries(DRAFT_FIELDS.filter((field) => value[field] !== undefined).map((field) => [field, value[field]]));
}

async function readDraft(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase
    .from("onboarding_drafts")
    .select(DRAFT_SELECT)
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  if (error) return { data: null, error };
  if (data === null) return { data: null, error: null };
  if (!isRecord(data) || data.user_id !== userId) {
    return { data: null, error: malformedDraftError("The onboarding draft response was not owner-scoped.") };
  }
  const stringFields: DraftField[] = [
    "business_name", "business_category", "contact_person", "store_name", "slug", "store_description",
    "whatsapp_number", "business_contact_email", "business_contact_phone", "product_type", "product_name",
    "product_description", "selected_plan_id",
  ];
  if (stringFields.some((field) => data[field] !== undefined && data[field] !== null && typeof data[field] !== "string")) {
    return { data: null, error: malformedDraftError("The onboarding draft contained an unexpected field type.") };
  }
  if (data.product_price_paise !== undefined && data.product_price_paise !== null && (typeof data.product_price_paise !== "number" || !Number.isInteger(data.product_price_paise))) {
    return { data: null, error: malformedDraftError("The onboarding draft contained an unexpected product price.") };
  }
  if (data.current_step !== undefined && data.current_step !== null && (typeof data.current_step !== "number" || !Number.isInteger(data.current_step) || data.current_step < 1 || data.current_step > 5)) {
    return { data: null, error: malformedDraftError("The onboarding draft contained an unexpected current step.") };
  }
  return { data: data as DraftRow, error: null };
}

async function getAuthenticatedClient() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  return { supabase, user: data.user, error };
}

async function getExistingStore(supabase: SupabaseClient, userId: string) {
  // This lookup only decides whether the UI should redirect. A failure must
  // not discard a valid draft; the completion RPC remains the one-store guard.
  try {
    const { data, error } = await supabase.from("stores").select("id,name,slug,selected_plan_id,lifecycle_status,is_published").eq("owner_id", userId).limit(1).maybeSingle();
    return { data, error };
  } catch (error) {
    return { data: null, error };
  }
}

function optionalTextPatch(body: RequestBody, bodyKey: string, field: DraftField, label: string, max: number, patch: DraftValues) {
  if (!hasOwn(body, bodyKey)) return;
  const value = body[bodyKey];
  if (value === null || value === "") {
    patch[field] = null;
    return;
  }
  patch[field] = cleanText(value, label, 0, max, false);
}

function partialRequiredTextPatch(body: RequestBody, bodyKey: string, field: DraftField, label: string, min: number, max: number, patch: DraftValues, strict: boolean) {
  if (!hasOwn(body, bodyKey)) return;
  const value = body[bodyKey];
  if (typeof value !== "string") throw new InputError(`${label} is required`, bodyKey);
  if (!strict && value.trim() === "") return;
  patch[field] = cleanText(value, label, min, max);
}

function pickDraft(body: RequestBody, strictRequiredFields: boolean) {
  const patch: DraftValues = {};
  partialRequiredTextPatch(body, "businessName", "business_name", "Business name", 2, 120, patch, strictRequiredFields);
  partialRequiredTextPatch(body, "businessCategory", "business_category", "Business category", 2, 80, patch, strictRequiredFields);
  partialRequiredTextPatch(body, "contactPerson", "contact_person", "Contact person", 2, 120, patch, strictRequiredFields);
  partialRequiredTextPatch(body, "storeName", "store_name", "Store name", 2, 120, patch, strictRequiredFields);
  partialRequiredTextPatch(body, "slug", "slug", "Store URL", 3, 60, patch, strictRequiredFields);
  optionalTextPatch(body, "storeDescription", "store_description", "Store description", 1000, patch);

  if (hasOwn(body, "whatsappNumber")) {
    const value = body.whatsappNumber;
    if (typeof value !== "string") throw new InputError("WhatsApp number is required", "whatsappNumber");
    if (value.trim()) patch.whatsapp_number = normalizeIndianPhone(value);
  }
  if (hasOwn(body, "contactEmail")) {
    const value = body.contactEmail;
    if (value === null || value === "") patch.business_contact_email = null;
    else patch.business_contact_email = validateEmail(value);
  }
  if (hasOwn(body, "contactPhone")) {
    const value = body.contactPhone;
    if (value === null || value === "") patch.business_contact_phone = null;
    else patch.business_contact_phone = normalizeIndianPhone(value, "Business contact number");
  }
  if (hasOwn(body, "selectedPlanId")) patch.selected_plan_id = validatePlanId(body.selectedPlanId);

  if (hasOwn(body, "currentStep")) {
    const step = Number(body.currentStep);
    if (!Number.isInteger(step) || step < 1 || step > 5) throw new InputError("Invalid onboarding step", "currentStep");
    patch.current_step = step;
  }

  if (hasOwn(body, "firstProduct")) {
    const product = validateFirstProduct(body.firstProduct, true);
    if (product) {
      patch.product_type = product.product_type;
      patch.product_name = product.name;
      patch.product_description = product.description;
      patch.product_price_paise = product.price_paise;
    } else {
      // Null is deliberate: it clears a previously saved optional product.
      patch.product_type = null;
      patch.product_name = null;
      patch.product_description = null;
      patch.product_price_paise = null;
    }
  }
  return patch;
}

function mergeDraft(existing: DraftRow | null, patch: DraftValues) {
  return { ...(existing ?? {}), ...patch } as DraftValues;
}

function rowForUpsert(userId: string, draft: DraftValues) {
  const row: Record<string, unknown> = { user_id: userId };
  for (const field of DRAFT_FIELDS) {
    row[field] = field === "current_step" ? Number(draft[field] ?? 1) : (draft[field] ?? null);
  }
  return row;
}

function validateDraftProgress(draft: DraftValues, currentStep: number) {
  if (currentStep >= 2) {
    cleanText(draft.business_name, "Business name", 2, 120);
    validateCategory(draft.business_category);
    cleanText(draft.contact_person, "Contact person", 2, 120);
  }
  if (currentStep >= 3) {
    cleanText(draft.store_name, "Store name", 2, 120);
    validateStoreSlug(draft.slug);
  }
  if (currentStep >= 4) normalizeIndianPhone(draft.whatsapp_number);
  if (currentStep >= 5) {
    const hasProductDetails = [draft.product_type, draft.product_name, draft.product_description, draft.product_price_paise]
      .some((value) => value !== undefined && value !== null && value !== "");
    if (hasProductDetails && (draft.product_name === undefined || draft.product_name === null || draft.product_name === "")) {
      throw new InputError("Add a product name or clear the product details", "productName");
    }
    if (draft.product_name !== undefined && draft.product_name !== null && draft.product_name !== "") {
      validateFirstProduct({
        product_type: draft.product_type,
        name: draft.product_name,
        description: draft.product_description ?? "",
        price: Number(draft.product_price_paise) / 100,
      }, false);
    }
  }
}

function parseRequestBody(value: unknown): RequestBody {
  if (!isRecord(value)) throw new InputError("Send valid form data.");
  return value;
}

function actionFrom(body: RequestBody) {
  if (body.action === "draft" || body.action === "complete") return body.action;
  throw new InputError("Choose a valid onboarding action", "action");
}

function asCompleteProduct(draft: DraftValues) {
  if (draft.product_name === undefined || draft.product_name === null || draft.product_name === "") return null;
  return validateFirstProduct({
    product_type: draft.product_type,
    name: draft.product_name,
    description: draft.product_description ?? "",
    price: Number(draft.product_price_paise) / 100,
  }, false);
}

export async function GET(request: NextRequest) {
  const requestId = requestIdFrom(request);
  try {
    const { supabase, user, error } = await getAuthenticatedClient();
    if (error || !user) return jsonError("You must be logged in to continue.", 401, "unauthenticated", undefined, requestId);
    if (!user.email_confirmed_at) return jsonError("Verify your email before continuing.", 403, "email_not_verified", undefined, requestId);

    const [{ data: draft, error: draftError }, storeLookup] = await Promise.all([
      readDraft(supabase, user.id),
      getExistingStore(supabase, user.id),
    ]);
    if (draftError) {
      logServerError("onboarding_draft_read_failed", requestId, draftError, {
        operation: "onboarding_drafts.select",
      });
      return jsonError("We could not load your saved onboarding progress.", 500, "onboarding_read_failed", undefined, requestId);
    }
    if (storeLookup.error) {
      logServerError("onboarding_store_lookup_failed", requestId, storeLookup.error, {
        operation: "stores.select_owner",
        nonessential: true,
      });
    }
    const store = storeLookup.error || !storeLookup.data ? null : storeLookup.data;
    const entitlement = store ? await readOnboardingSubscription(supabase, store.id) : null;
    return jsonOk({
      user: { email: user.email ?? null, emailConfirmedAt: user.email_confirmed_at ?? null },
      draft: sanitizeDraft(draft),
      // Store lookup is a redirect convenience only. A valid draft is still
      // returned if this separate query has a transient/RLS/schema failure.
      store,
      subscription: entitlement?.subscription ?? null,
      paymentRequired: Boolean(store && !entitlement?.active),
      subscriptionReadAvailable: entitlement ? !entitlement.error : true,
    }, 200, requestId);
  } catch (error) {
    if (error instanceof Error && error.message.includes("Supabase is not configured")) {
      return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured", undefined, requestId);
    }
    logServerError("onboarding_get_failed", requestId, error, { operation: "onboarding.get" });
    return jsonError("Something went wrong while loading onboarding.", 500, "onboarding_read_failed", undefined, requestId);
  }
}

export async function POST(request: NextRequest) {
  const requestId = requestIdFrom(request);
  const csrfError = requireSameOrigin(request, requestId);
  if (csrfError) return csrfError;

  try {
    const body = parseRequestBody(await request.json());
    const action = actionFrom(body);
    const { supabase, user, error: authError } = await getAuthenticatedClient();
    if (authError || !user) return jsonError("You must be logged in to continue.", 401, "unauthenticated", undefined, requestId);
    if (!user.email_confirmed_at) return jsonError("Verify your email before continuing.", 403, "email_not_verified", undefined, requestId);

    const { data: existingStore, error: storeLookupError } = await getExistingStore(supabase, user.id);
    if (storeLookupError) {
      logServerError("onboarding_store_lookup_failed", requestId, storeLookupError, {
        operation: "stores.select_owner",
        nonessential: true,
      });
    }
    if (existingStore) {
      const entitlement = await readOnboardingSubscription(supabase, existingStore.id);
      if (entitlement.active) return jsonOk({ ok: true, existing: true, store: existingStore, paymentRequired: false, redirect: "/dashboard/" }, 200, requestId);
      // The one-store unique key makes this recovery path idempotent. Never
      // call the creation RPC a second time for a store awaiting payment.
      return jsonOk({ ok: true, existing: true, store: existingStore, paymentRequired: true, subscription: entitlement.subscription, redirect: "/onboarding/?payment=required" }, 200, requestId);
    }

    const draftPatch = pickDraft(body, action === "complete");
    const saved = await readDraft(supabase, user.id);
    if (saved.error) {
      logServerError("onboarding_draft_read_failed", requestId, saved.error, {
        operation: "onboarding_drafts.select_before_write",
      });
      return jsonError("We could not load your saved onboarding progress.", 500, "onboarding_read_failed", undefined, requestId);
    }
    const merged = mergeDraft(saved.data, draftPatch);

    if (action === "draft") {
      const currentStep = Number(merged.current_step ?? 1);
      if (!Number.isInteger(currentStep) || currentStep < 1 || currentStep > 5) {
        return jsonError("Invalid onboarding step.", 400, "validation_error", "currentStep", requestId);
      }
      try {
        validateDraftProgress(merged, currentStep);
      } catch (error) {
        if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field, requestId);
        throw error;
      }
      const { error: saveError } = await supabase
        .from("onboarding_drafts")
        .upsert(rowForUpsert(user.id, merged), { onConflict: "user_id" });
      if (saveError) {
        logServerError("onboarding_draft_write_failed", requestId, saveError, {
          operation: "onboarding_drafts.upsert",
        });
        return jsonError("We could not save this step. Try again.", 500, "onboarding_save_failed", undefined, requestId);
      }
      return jsonOk({ ok: true, saved: true, currentStep }, 200, requestId);
    }

    // Completion is strict and uses the current submitted values together with
    // values already persisted in the caller's own draft.
    const businessName = cleanText(merged.business_name, "Business name", 2, 120);
    const businessCategory = validateCategory(merged.business_category);
    const contactPerson = cleanText(merged.contact_person, "Contact person", 2, 120);
    const storeName = cleanText(merged.store_name, "Store name", 2, 120);
    const slug = validateStoreSlug(merged.slug);
    const description = cleanText(merged.store_description, "Store description", 0, 1000, false);
    const whatsappNumber = normalizeIndianPhone(merged.whatsapp_number);
    const contactEmail = merged.business_contact_email === undefined
      ? (user.email ?? "")
      : merged.business_contact_email
        ? validateEmail(merged.business_contact_email)
        : "";
    const contactPhone = merged.business_contact_phone === undefined
      ? ""
      : merged.business_contact_phone
        ? normalizeIndianPhone(merged.business_contact_phone, "Business contact number")
        : "";
    const selectedPlanId = validatePlanId(merged.selected_plan_id);
    const firstProduct = asCompleteProduct(merged);

    // Keep profile data current without accepting an identity from the browser.
    // Selecting the id back also detects a missing profile row instead of
    // treating a zero-row UPDATE as success.
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .update({ full_name: contactPerson, whatsapp_number: whatsappNumber })
      .eq("id", user.id)
      .select("id")
      .maybeSingle();
    if (profileError || !profile) {
      logServerError("onboarding_profile_update_failed", requestId, profileError ?? malformedDraftError("Profile row was not updated."), {
        operation: "profiles.update",
      });
      return jsonError("We could not save your contact details.", 500, "profile_update_failed", undefined, requestId);
    }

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
      logServerError("onboarding_store_create_failed", requestId, createError, {
        operation: "create_store_for_current_user.rpc",
      });
      if (createError.code === "23505" || createError.message?.toLowerCase().includes("already in use") || createError.message?.toLowerCase().includes("already owns")) {
        return jsonError("That store URL or store ownership is already in use. Choose another URL or open your dashboard.", 409, "store_conflict", "slug", requestId);
      }
      if (createError.code === "22023") return jsonError("Please review your store details and try again.", 400, "onboarding_validation_failed", undefined, requestId);
      return jsonError("We could not create your store. Try again.", 500, "store_create_failed", undefined, requestId);
    }

    const store = Array.isArray(created) ? created[0] : created;
    if (!isRecord(store)) {
      const responseError = malformedDraftError("Store creation returned no store row.", "store_create_empty_response");
      logServerError("onboarding_store_create_failed", requestId, responseError, {
        operation: "create_store_for_current_user.rpc",
      });
      return jsonError("We could not create your store. Try again.", 500, "store_create_failed", undefined, requestId);
    }

    // Never delete progress before the authoritative RPC succeeds. A cleanup
    // failure is logged but does not turn an already-created store into a
    // second creation attempt; the existing-store guard handles that safely.
    const { error: deleteError } = await supabase.from("onboarding_drafts").delete().eq("user_id", user.id);
    if (deleteError) {
      logServerError("onboarding_draft_delete_failed", requestId, deleteError, {
        operation: "onboarding_drafts.delete_after_store_create",
      });
    }
    // Store creation is not activation. The dashboard entitlement gate will
    // reject this unpublished store until a Razorpay payment is verified.
    return jsonOk({ ok: true, store, paymentRequired: true, redirect: "/dashboard/" }, 201, requestId);
  } catch (error) {
    if (error instanceof SyntaxError) return jsonError("Send valid form data.", 400, "invalid_json", undefined, requestId);
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field, requestId);
    if (error instanceof Error && error.message.includes("Supabase is not configured")) {
      return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured", undefined, requestId);
    }
    logServerError("onboarding_post_failed", requestId, error, { operation: "onboarding.post" });
    return jsonError("Something went wrong while saving onboarding.", 500, "onboarding_save_failed", undefined, requestId);
  }
}
