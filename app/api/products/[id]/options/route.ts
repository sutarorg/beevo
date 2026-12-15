import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { readProductGraph } from "@/lib/server/products";
import { MAX_VARIANTS } from "@/lib/products";
import { InputError } from "@/lib/validation";
import { validateMaxVariants, validateOptionName, validateOptionValue, validateOptions } from "@/lib/product-validation";

type Params = { params: Promise<{ id: string }> };
async function productContext(id: string) {
  const context = await getStoreContext({ requireActive: true });
  if (!context.user) return { context, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  if (context.errorCode === "email_not_verified") return { context, response: jsonError("Verify your email before managing products.", 403, "email_not_verified") };
  if (context.errorCode === "subscription_required") return { context, response: jsonError("An active subscription is required for this workspace.", 402, "subscription_required") };
  if (context.errorCode === "subscription_read_failed") return { context, response: jsonError("We could not verify your subscription access.", 503, "subscription_read_failed") };
  if (context.errorCode === "store_read_failed") return { context, response: jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed") };
  if (!context.store) return { context, response: jsonError("Create your store before managing products.", 404, context.errorCode ?? "store_missing") };
  const { data: product } = await context.supabase.from("products").select("id").eq("id", id).eq("store_id", context.store.id).maybeSingle();
  if (!product) return { context, response: jsonError("Product not found.", 404, "product_not_found") };
  return { context, response: null };
}

async function existingCombinationCount(context: any, productId: string, addedValueCount = 0) {
  const { data: options, error } = await context.supabase.from("product_options").select("id").eq("product_id", productId).eq("is_active", true);
  if (error) throw error;
  if (!options?.length) return 1;
  const optionIds = options.map((option: any) => option.id);
  const { data: values, error: valuesError } = await context.supabase.from("product_option_values").select("option_id").in("option_id", optionIds).eq("is_active", true);
  if (valuesError) throw valuesError;
  const counts = new Map<string, number>();
  for (const option of options) counts.set(option.id, 0);
  for (const value of values ?? []) counts.set(value.option_id, (counts.get(value.option_id) ?? 0) + 1);
  const firstCount = counts.get(optionIds[0]) ?? 0;
  return optionIds.reduce((total: number, optionId: string, index: number) => total * ((index === 0 && addedValueCount > 0) ? firstCount + addedValueCount : counts.get(optionId) ?? 0), 1);
}

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const { id } = await params; const result = await productContext(id); if (result.response) return result.response;
    const graph = await readProductGraph(result.context.supabase, result.context.store!.id, id);
    return jsonOk({ options: graph?.options ?? [] });
  } catch (error) { console.error("options GET failed", error); return jsonError("We could not load product options.", 500, "option_read_failed"); }
}

export async function POST(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id } = await params; const result = await productContext(id); if (result.response) return result.response;
    const body = await request.json() as Record<string, unknown>;
    const name = validateOptionName(body.name);
    const values = Array.isArray(body.values) ? body.values.map(validateOptionValue) : [];
    const options = validateOptions([{ name, values }]);
    validateMaxVariants(options);
    const { count } = await result.context.supabase.from("product_options").select("id", { count: "exact", head: true }).eq("product_id", id).eq("is_active", true);
    if ((count ?? 0) >= 5) return jsonError("A product can have up to five active options.", 400, "option_limit", "name");
    const existingCount = await existingCombinationCount(result.context, id);
    if (existingCount * values.length > MAX_VARIANTS) return jsonError(`Those options would create ${existingCount * values.length} variants. Use no more than ${MAX_VARIANTS}.`, 400, "variant_limit", "values");
    const { data: option, error } = await result.context.supabase.from("product_options").insert({ product_id: id, name, sort_order: count ?? 0 }).select("*").single();
    if (error || !option) {
      if (error?.code === "23505") return jsonError("An option with that name already exists.", 409, "option_exists", "name");
      return jsonError("We could not create that option.", 400, "option_create_failed");
    }
    const { error: valuesError } = await result.context.supabase.from("product_option_values").insert(values.map((value, index) => ({ option_id: option.id, value, sort_order: index })));
    if (valuesError) {
      await result.context.supabase.rpc("archive_product_option", { p_option_id: option.id });
      if (valuesError.code === "23505") return jsonError("An option value already exists.", 409, "option_value_exists", "values");
      return jsonError("We could not save that option's values.", 400, "option_value_create_failed");
    }
    const { error: variantError } = await result.context.supabase.rpc("generate_product_variants", { p_product_id: id });
    if (variantError) {
      await result.context.supabase.rpc("archive_product_option", { p_option_id: option.id });
      return jsonError("The option was saved, but variants could not be regenerated.", 400, "variant_generation_failed");
    }
    return jsonOk({ option }, 201);
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    console.error("options POST failed", error);
    return jsonError("We could not create that option.", 500, "option_create_failed");
  }
}
