import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { InputError } from "@/lib/validation";
import { validateOptionValue } from "@/lib/product-validation";

type Params = { params: Promise<{ id: string; optionId: string; valueId: string }> };
async function valueContext(productId: string, optionId: string, valueId: string) {
  const context = await getStoreContext({ requireActive: true });
  if (!context.user) return { context, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  if (context.errorCode === "email_not_verified") return { context, response: jsonError("Verify your email before managing products.", 403, "email_not_verified") };
  if (context.errorCode === "subscription_required") return { context, response: jsonError("An active subscription is required for this workspace.", 402, "subscription_required") };
  if (context.errorCode === "subscription_read_failed") return { context, response: jsonError("We could not verify your subscription access.", 503, "subscription_read_failed") };
  if (context.errorCode === "store_read_failed") return { context, response: jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed") };
  if (!context.store) return { context, response: jsonError("Create your store before managing products.", 404, context.errorCode ?? "store_missing") };
  const { data: option } = await context.supabase.from("product_options").select("id").eq("id", optionId).eq("product_id", productId).eq("is_active", true).maybeSingle();
  const { data: value } = option
    ? await context.supabase.from("product_option_values").select("id,option_id,value,is_active").eq("id", valueId).eq("option_id", optionId).maybeSingle()
    : { data: null };
  const { data: product } = await context.supabase.from("products").select("id").eq("id", productId).eq("store_id", context.store.id).maybeSingle();
  if (!value || !option || !product) return { context, response: jsonError("Option value not found.", 404, "option_value_not_found") };
  return { context, response: null };
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id, optionId, valueId } = await params; const result = await valueContext(id, optionId, valueId); if (result.response) return result.response;
    const body = await request.json() as Record<string, unknown>;
    const value = validateOptionValue(body.value);
    const { count: usedCount } = await result.context.supabase.from("variant_option_values").select("variant_id", { count: "exact", head: true }).eq("option_value_id", valueId);
    if ((usedCount ?? 0) > 0) return jsonError("This value is used by a variant. Create a new value instead of renaming it.", 409, "option_value_in_use");
    const { data: updated, error } = await result.context.supabase.from("product_option_values").update({ value }).eq("id", valueId).eq("option_id", optionId).select("*").single();
    if (error) {
      if (error.code === "23505") return jsonError("That option value already exists.", 409, "option_value_exists", "value");
      return jsonError("We could not update that option value.", 400, "option_value_update_failed");
    }
    return jsonOk({ value: updated });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    console.error("option value PATCH failed", error);
    return jsonError("We could not update that option value.", 500, "option_value_update_failed");
  }
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id, optionId, valueId } = await params; const result = await valueContext(id, optionId, valueId); if (result.response) return result.response;
    const { count } = await result.context.supabase.from("variant_option_values").select("variant_id", { count: "exact", head: true }).eq("option_value_id", valueId);
    if ((count ?? 0) > 0) return jsonError("This value is used by a variant. Archive the option or keep the value to preserve product history.", 409, "option_value_in_use");
    const { error } = await result.context.supabase.from("product_option_values").update({ is_active: false, archived_at: new Date().toISOString() }).eq("id", valueId).eq("option_id", optionId);
    if (error) return jsonError("We could not archive that option value.", 400, "option_value_archive_failed");
    return jsonOk({ ok: true, archived: true, productId: id });
  } catch (error) {
    console.error("option value DELETE failed", error);
    return jsonError("We could not archive that option value.", 500, "option_value_archive_failed");
  }
}
