import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { InputError } from "@/lib/validation";
import { validateOptionValue } from "@/lib/product-validation";
import { MAX_VARIANTS } from "@/lib/products";

type Params = { params: Promise<{ id: string; optionId: string }> };
async function contextForValue(productId: string, optionId: string) {
  const context = await getStoreContext({ requireActive: true });
  if (!context.user) return { context, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  if (context.errorCode === "email_not_verified") return { context, response: jsonError("Verify your email before managing products.", 403, "email_not_verified") };
  if (context.errorCode === "subscription_required") return { context, response: jsonError("An active subscription is required for this workspace.", 402, "subscription_required") };
  if (context.errorCode === "subscription_read_failed") return { context, response: jsonError("We could not verify your subscription access.", 503, "subscription_read_failed") };
  if (context.errorCode === "store_read_failed") return { context, response: jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed") };
  if (!context.store) return { context, response: jsonError("Create your store before managing products.", 404, context.errorCode ?? "store_missing") };
  const { data: option } = await context.supabase.from("product_options").select("id,product_id").eq("id", optionId).eq("product_id", productId).eq("is_active", true).maybeSingle();
  const { data: product } = await context.supabase.from("products").select("id").eq("id", productId).eq("store_id", context.store.id).maybeSingle();
  if (!option || !product) return { context, response: jsonError("Product option not found.", 404, "option_not_found") };
  return { context, response: null };
}

export async function POST(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id, optionId } = await params; const result = await contextForValue(id, optionId); if (result.response) return result.response;
    const body = await request.json() as Record<string, unknown>;
    const value = validateOptionValue(body.value);
    const { count, error: countError } = await result.context.supabase.from("product_option_values").select("id", { count: "exact", head: true }).eq("option_id", optionId).eq("is_active", true);
    if (countError) return jsonError("We could not check option values.", 500, "option_value_read_failed");
    if ((count ?? 0) >= 30) return jsonError("An option can have up to 30 active values.", 400, "option_value_limit", "value");
    const { data: options, error: optionsError } = await result.context.supabase.from("product_options").select("id,product_option_values(id,is_active)").eq("product_id", id).eq("is_active", true);
    if (optionsError) return jsonError("We could not check product combinations.", 500, "variant_read_failed");
    const combinations = (options ?? []).reduce((total: number, option: any) => {
      const activeValues = option.product_option_values?.filter((candidate: any) => candidate.is_active).length ?? 0;
      return total * (option.id === optionId ? activeValues + 1 : activeValues);
    }, 1);
    if (combinations > MAX_VARIANTS) return jsonError(`That value would create ${combinations} variants. Use no more than ${MAX_VARIANTS}.`, 400, "variant_limit", "value");
    const { data: created, error } = await result.context.supabase.from("product_option_values").insert({ option_id: optionId, value, sort_order: count ?? 0 }).select("*").single();
    if (error) {
      if (error.code === "23505") return jsonError("That option value already exists.", 409, "option_value_exists", "value");
      return jsonError("We could not add that option value.", 400, "option_value_create_failed");
    }
    const { error: variantError } = await result.context.supabase.rpc("generate_product_variants", { p_product_id: id });
    if (variantError) {
      await result.context.supabase.from("product_option_values").update({ is_active: false, archived_at: new Date().toISOString() }).eq("id", created.id).eq("option_id", optionId);
      return jsonError("The value was saved, but variants could not be regenerated; it was archived again.", 400, "variant_generation_failed");
    }
    return jsonOk({ value: created }, 201);
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    console.error("option value POST failed", error);
    return jsonError("We could not add that option value.", 500, "option_value_create_failed");
  }
}
