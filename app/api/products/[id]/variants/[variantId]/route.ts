import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { readProductGraph } from "@/lib/server/products";
import { InputError } from "@/lib/validation";
import { optionalPricePaise, optionalSku, validatePricePaise, optionalUuid } from "@/lib/product-validation";

type Params = { params: Promise<{ id: string; variantId: string }> };
async function variantContext(productId: string, variantId: string) {
  const context = await getStoreContext({ requireActive: true });
  if (!context.user) return { context, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  if (context.errorCode === "email_not_verified") return { context, response: jsonError("Verify your email before managing products.", 403, "email_not_verified") };
  if (context.errorCode === "subscription_required") return { context, response: jsonError("An active subscription is required for this workspace.", 402, "subscription_required") };
  if (context.errorCode === "subscription_read_failed") return { context, response: jsonError("We could not verify your subscription access.", 503, "subscription_read_failed") };
  if (context.errorCode === "store_read_failed") return { context, response: jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed") };
  if (!context.store) return { context, response: jsonError("Create your store before managing products.", 404, context.errorCode ?? "store_missing") };
  const { data: variant } = await context.supabase.from("product_variants").select("*").eq("id", variantId).eq("product_id", productId).maybeSingle();
  if (!variant) return { context, response: jsonError("Variant not found.", 404, "variant_not_found") };
  const { data: product } = await context.supabase.from("products").select("id").eq("id", productId).eq("store_id", context.store.id).maybeSingle();
  if (!product) return { context, response: jsonError("Product not found.", 404, "product_not_found") };
  return { context, variant, response: null };
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id, variantId } = await params; const result = await variantContext(id, variantId); if (result.response) return result.response;
    const body = await request.json() as Record<string, unknown>;
    const currentGraph = await readProductGraph(result.context.supabase, result.context.store!.id, id);
    const current = currentGraph?.variants.find((v: any) => v.id === variantId) ?? result.variant;
    const price = body.pricePaise !== undefined ? validatePricePaise(body.pricePaise, "Variant price") : body.price !== undefined ? validatePricePaise(body.price, "Variant price") : current.price_paise;
    const compare = body.compareAtPricePaise !== undefined ? optionalPricePaise(body.compareAtPricePaise, "Compare-at price") : body.compareAtPrice !== undefined ? optionalPricePaise(body.compareAtPrice, "Compare-at price") : current.compare_at_price_paise;
    if (compare !== null && compare !== undefined && compare < price) return jsonError("Compare-at price must be at least the variant price.", 400, "price_invalid", "compareAtPrice");
    const selected = body.optionValueIds === undefined ? current.option_value_ids ?? [] : body.optionValueIds;
    if (!Array.isArray(selected) || selected.some((value) => typeof value !== "string")) throw new InputError("Choose valid option values", "optionValueIds");
    const selectedIds = selected.map((value) => optionalUuid(value, "optionValueIds"));
    if (selectedIds.some((value): value is null => value === null)) throw new InputError("Choose valid option values", "optionValueIds");
    if (body.available !== undefined && typeof body.available !== "boolean") throw new InputError("Availability must be true or false", "available");
    if (body.isActive !== undefined && typeof body.isActive !== "boolean") throw new InputError("Active status must be true or false", "isActive");
    const imageId = body.imageId === undefined ? current.image_id ?? null : optionalUuid(body.imageId, "imageId");
    const { data: updated, error } = await result.context.supabase.rpc("set_product_variant", {
      p_variant_id: variantId, p_sku: body.sku === undefined ? current.sku ?? null : optionalSku(body.sku),
      p_price_paise: price, p_compare_at_price_paise: compare,
      p_available: body.available === undefined ? current.available !== false : body.available,
      p_is_active: body.isActive === undefined ? current.is_active !== false : body.isActive,
      p_image_id: imageId, p_option_value_ids: selectedIds,
    });
    if (error) {
      if (error.code === "23505") return jsonError("That option combination already exists.", 409, "variant_combination_exists");
      return jsonError("We could not update that variant. Check the option values and try again.", 400, "variant_update_failed");
    }
    return jsonOk({ variant: Array.isArray(updated) ? updated[0] : updated });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("variant PATCH failed", error);
    return jsonError("We could not update that variant.", 500, "variant_update_failed");
  }
}
