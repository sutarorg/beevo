import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { InputError, cleanText } from "@/lib/validation";
import { validateFieldType, optionalUuid } from "@/lib/product-validation";

type Params = { params: Promise<{ id: string }> };
async function productContext(id: string) {
  const context = await getStoreContext({ requireActive: true });
  if (!context.user) return { context, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  if (context.errorCode === "email_not_verified") return { context, response: jsonError("Verify your email before managing customer input fields.", 403, "email_not_verified") };
  if (context.errorCode === "subscription_required") return { context, response: jsonError("An active subscription is required for this workspace.", 402, "subscription_required") };
  if (context.errorCode === "subscription_read_failed") return { context, response: jsonError("We could not verify your subscription access.", 503, "subscription_read_failed") };
  if (context.errorCode === "store_read_failed") return { context, response: jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed") };
  if (!context.store) return { context, response: jsonError("Create your store first.", 404, context.errorCode ?? "store_missing") };
  const { data: product } = await context.supabase.from("products").select("id").eq("id", id).eq("store_id", context.store.id).maybeSingle();
  if (!product) return { context, response: jsonError("Product not found.", 404, "product_not_found") };
  return { context, response: null };
}

function validateSortOrder(value: unknown) {
  const sortOrder = value === undefined ? 0 : Number(value);
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) throw new InputError("Sort order must be a whole number from 0 to 10,000", "sortOrder");
  return sortOrder;
}

function validateFieldOptions(value: unknown, fieldType: string) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > 30) throw new InputError("A field can have up to 30 values", "options");
  const options = value.map((option) => cleanText(option, "Input field option", 1, 80));
  if (new Set(options.map((option) => option.toLocaleLowerCase())).size !== options.length) throw new InputError("Input field values must be unique", "options");
  if (fieldType === "select" && !options.length) throw new InputError("A select field needs 1–30 values", "options");
  if (fieldType !== "select" && options.length) throw new InputError("Only select fields can have options", "options");
  return options;
}

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const { id } = await params; const result = await productContext(id); if (result.response) return result.response;
    const { data: fields, error } = await result.context.supabase.from("product_input_fields").select("*").eq("product_id", id).order("sort_order").order("created_at");
    if (error) return jsonError("We could not load customer input fields.", 500, "input_field_read_failed");
    return jsonOk({ fields: fields ?? [] });
  } catch (error) { console.error("input fields GET failed", error); return jsonError("We could not load customer input fields.", 500, "input_field_read_failed"); }
}

export async function POST(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id } = await params; const result = await productContext(id); if (result.response) return result.response;
    const body = await request.json() as Record<string, unknown>;
    const name = cleanText(body.name, "Input field name", 1, 80);
    const fieldType = validateFieldType(body.fieldType ?? body.field_type);
    const options = validateFieldOptions(body.options, fieldType);
    const sortOrder = validateSortOrder(body.sortOrder ?? body.sort_order);
    if (body.isRequired !== undefined && typeof body.isRequired !== "boolean") throw new InputError("Required must be true or false", "isRequired");
    const { count } = await result.context.supabase.from("product_input_fields").select("id", { count: "exact", head: true }).eq("product_id", id).eq("is_active", true);
    if ((count ?? 0) >= 20) return jsonError("A product can have up to 20 active customer input fields.", 400, "input_field_limit", "name");
    const { data: field, error } = await result.context.supabase.from("product_input_fields").insert({ store_id: result.context.store!.id, product_id: id, name, field_type: fieldType, options, is_required: body.isRequired === true, sort_order: sortOrder }).select("*").single();
    if (error) {
      if (error.code === "23505") return jsonError("An input field with that name already exists.", 409, "input_field_exists", "name");
      return jsonError("We could not create that input field.", 400, "input_field_create_failed");
    }
    return jsonOk({ field }, 201);
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    console.error("input field POST failed", error);
    return jsonError("We could not create that input field.", 500, "input_field_create_failed");
  }
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id } = await params; const result = await productContext(id); if (result.response) return result.response;
    const body = await request.json() as Record<string, unknown>;
    const inputId = optionalUuid(body.id, "input field id");
    if (!inputId) throw new InputError("Input field id is required", "id");
    const updates: Record<string, unknown> = {};
    if (body.name !== undefined) updates.name = cleanText(body.name, "Input field name", 1, 80);
    if (body.fieldType !== undefined || body.field_type !== undefined) {
      const type = validateFieldType(body.fieldType ?? body.field_type); updates.field_type = type;
      const { data: current } = await result.context.supabase.from("product_input_fields").select("options").eq("id", inputId).eq("product_id", id).maybeSingle();
      if (!current) return jsonError("Input field not found.", 404, "input_field_not_found");
      updates.options = validateFieldOptions(body.options === undefined ? current.options : body.options, type);
    } else if (body.options !== undefined) {
      const { data: current } = await result.context.supabase.from("product_input_fields").select("field_type").eq("id", inputId).eq("product_id", id).maybeSingle();
      if (!current) return jsonError("Input field not found.", 404, "input_field_not_found");
      updates.options = validateFieldOptions(body.options, current.field_type);
    }
    if (body.isRequired !== undefined) { if (typeof body.isRequired !== "boolean") throw new InputError("Required must be true or false", "isRequired"); updates.is_required = body.isRequired; }
    if (body.isActive !== undefined) { if (typeof body.isActive !== "boolean") throw new InputError("Active must be true or false", "isActive"); updates.is_active = body.isActive; }
    if (body.sortOrder !== undefined || body.sort_order !== undefined) updates.sort_order = validateSortOrder(body.sortOrder ?? body.sort_order);
    if (!Object.keys(updates).length) throw new InputError("Add an input field value to update");
    const { data: field, error } = await result.context.supabase.from("product_input_fields").update(updates).eq("id", inputId).eq("product_id", id).select("*").single();
    if (error) {
      if (error.code === "23505") return jsonError("An input field with that name already exists.", 409, "input_field_exists", "name");
      return jsonError("We could not update that input field.", 400, "input_field_update_failed");
    }
    return jsonOk({ field });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    console.error("input field PATCH failed", error);
    return jsonError("We could not update that input field.", 500, "input_field_update_failed");
  }
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id } = await params; const result = await productContext(id); if (result.response) return result.response;
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const inputId = optionalUuid(body.id, "input field id");
    if (!inputId) throw new InputError("Input field id is required", "id");
    const { error } = await result.context.supabase.from("product_input_fields").update({ is_active: false }).eq("id", inputId).eq("product_id", id);
    if (error) return jsonError("We could not archive that input field.", 400, "input_field_archive_failed");
    return jsonOk({ ok: true, archived: true });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    console.error("input field DELETE failed", error);
    return jsonError("We could not archive that input field.", 500, "input_field_archive_failed");
  }
}
