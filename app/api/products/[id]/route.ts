import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { readProductGraph } from "@/lib/server/products";
import { InputError, cleanText } from "@/lib/validation";
import { optionalPricePaise, optionalSku, optionalUuid, validateCtaAction, validateProductSlug, validateProductType, validatePricePaise, validateSizeChart, validateStorefrontTemplate } from "@/lib/product-validation";

type Params = { params: Promise<{ id: string }> };

async function contextForProduct(id: string) {
  const context = await getStoreContext({ requireActive: true });
  if (!context.user) return { context, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  if (context.errorCode === "email_not_verified") return { context, response: jsonError("Verify your email before managing products.", 403, "email_not_verified") };
  if (context.errorCode === "subscription_required") return { context, response: jsonError("An active subscription is required for this workspace.", 402, "subscription_required") };
  if (context.errorCode === "subscription_read_failed") return { context, response: jsonError("We could not verify your subscription access.", 503, "subscription_read_failed") };
  if (context.errorCode === "store_read_failed") return { context, response: jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed") };
  if (!context.store) return { context, response: jsonError("Create your store before managing products.", 404, context.errorCode ?? "store_missing") };
  const { data: product, error } = await context.supabase.from("products").select("*").eq("id", id).eq("store_id", context.store.id).maybeSingle();
  if (error) return { context, response: jsonError("We could not load that product.", 500, "product_read_failed") };
  if (!product) return { context, response: jsonError("Product not found.", 404, "product_not_found") };
  return { context, product, response: null };
}

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const result = await contextForProduct(id);
    if (result.response) return result.response;
    const product = await readProductGraph(result.context.supabase, result.context.store!.id, id);
    return jsonOk({ product });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("product GET failed", error);
    return jsonError("We could not load that product.", 500, "product_read_failed");
  }
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id } = await params;
    const result = await contextForProduct(id);
    if (result.response) return result.response;
    const body = await request.json() as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (body.name !== undefined) updates.name = cleanText(body.name, "Product name", 2, 160);
    if (body.slug !== undefined || body.name !== undefined) updates.slug = validateProductSlug(body.slug, String(body.name ?? result.product.name));
    if (body.description !== undefined) updates.description = cleanText(body.description, "Description", 0, 5000, false) || null;
    if (body.productType !== undefined || body.product_type !== undefined) {
      const type = validateProductType(body.productType ?? body.product_type);
      if (type === "physical" && result.product.product_type !== "physical") {
        const { count: activeAssetCount, error: assetError } = await result.context.supabase.from("digital_assets").select("id", { count: "exact", head: true }).eq("product_id", id).eq("is_active", true);
        if (assetError) return jsonError("We could not verify digital assets before changing product type.", 500, "digital_asset_read_failed");
        if ((activeAssetCount ?? 0) > 0) return jsonError("Remove active digital assets before changing this product to physical.", 409, "digital_assets_present", "productType");
      }
      updates.product_type = type; updates.is_digital = type !== "physical";
    }
    if (body.categoryId !== undefined || body.category_id !== undefined) {
      const categoryId = optionalUuid(body.categoryId ?? body.category_id, "categoryId");
      if (categoryId) {
        const { data: category } = await result.context.supabase.from("categories").select("id").eq("id", categoryId).eq("store_id", result.context.store!.id).neq("publication_status", "archived").maybeSingle();
        if (!category) return jsonError("Choose a category from your store.", 400, "category_invalid", "categoryId");
      }
      updates.category_id = categoryId;
    }
    if (body.basePricePaise !== undefined || body.base_price_paise !== undefined || body.basePrice !== undefined || body.base_price !== undefined) updates.base_price_paise = body.basePricePaise !== undefined ? validatePricePaise(body.basePricePaise, "Base price") : body.base_price_paise !== undefined ? validatePricePaise(body.base_price_paise, "Base price") : validatePricePaise(body.basePrice ?? body.base_price, "Base price");
    if (body.compareAtPricePaise !== undefined || body.compare_at_price_paise !== undefined || body.compareAtPrice !== undefined || body.compare_at_price !== undefined) updates.compare_at_price_paise = body.compareAtPricePaise !== undefined ? optionalPricePaise(body.compareAtPricePaise, "Compare-at price") : body.compare_at_price_paise !== undefined ? optionalPricePaise(body.compare_at_price_paise, "Compare-at price") : optionalPricePaise(body.compareAtPrice ?? body.compare_at_price, "Compare-at price");
    if (updates.base_price_paise !== undefined && updates.compare_at_price_paise !== null && updates.compare_at_price_paise !== undefined && Number(updates.compare_at_price_paise) < Number(updates.base_price_paise)) return jsonError("Compare-at price must be at least the base price.", 400, "price_invalid");
    if (body.sku !== undefined) updates.sku = optionalSku(body.sku);
    if (body.storefrontTemplate !== undefined || body.storefront_template !== undefined) updates.storefront_template = validateStorefrontTemplate(body.storefrontTemplate ?? body.storefront_template);
    if (body.ctaAction !== undefined || body.cta_action !== undefined) updates.cta_action = validateCtaAction(body.ctaAction ?? body.cta_action);
    if (body.sizeChart !== undefined || body.size_chart !== undefined) updates.size_chart = validateSizeChart(body.sizeChart ?? body.size_chart);
    if (body.inventoryTracking !== undefined || body.inventory_tracking !== undefined || body.track_inventory !== undefined) {
      const value = body.inventoryTracking ?? body.inventory_tracking ?? body.track_inventory;
      if (typeof value !== "boolean") throw new InputError("Inventory tracking must be true or false", "inventoryTracking");
      updates.inventory_tracking = value;
    }
    if (body.available !== undefined) {
      if (typeof body.available !== "boolean") throw new InputError("Availability must be true or false", "available");
      updates.available = body.available;
    }
    if (!Object.keys(updates).length) throw new InputError("Add a product field to update");
    const { error } = await result.context.supabase.from("products").update(updates).eq("id", id).eq("store_id", result.context.store!.id);
    if (error) {
      if (error.code === "23505") return jsonError("A product with that URL already exists in this store.", 409, "product_slug_exists", "slug");
      return jsonError("We could not update that product.", 400, "product_update_failed");
    }
    const product = await readProductGraph(result.context.supabase, result.context.store!.id, id);
    return jsonOk({ product });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("product PATCH failed", error);
    return jsonError("We could not update that product.", 500, "product_update_failed");
  }
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id } = await params;
    const result = await contextForProduct(id);
    if (result.response) return result.response;
    const { data: status, error } = await result.context.supabase.rpc("set_product_publication", { p_product_id: id, p_status: "archived" });
    if (error) return jsonError("We could not archive that product.", 400, "product_archive_failed");
    return jsonOk({ ok: true, status });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("product DELETE failed", error);
    return jsonError("We could not archive that product.", 500, "product_archive_failed");
  }
}
