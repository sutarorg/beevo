import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { readProductGraph } from "@/lib/server/products";
import { InputError, cleanText } from "@/lib/validation";
import { validateAttributes, validateCtaAction, validateMaxVariants, validateOptions, validateProductSlug, validateProductType, validatePricePaise, validateSizeChart, validateStorefrontTemplate, optionalPricePaise, optionalSku, optionalUuid, validateStock } from "@/lib/product-validation";

function errorResponse(error: unknown, fallback: string) {
  if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
  if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
  console.error(fallback, error);
  return jsonError(fallback, 500, "product_request_failed");
}

export async function GET() {
  try {
    const context = await getStoreContext({ requireActive: true });
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before managing products.", 403, "email_not_verified");
    if (context.errorCode === "subscription_required") return jsonError("An active subscription is required for this workspace.", 402, "subscription_required");
    if (context.errorCode === "subscription_read_failed") return jsonError("We could not verify your subscription access.", 503, "subscription_read_failed");
    if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed");
    if (!context.store) return jsonError("Create your store before managing products.", 404, context.errorCode ?? "store_missing");
    const products = await readProductGraph(context.supabase, context.store.id);
    return jsonOk({ products });
  } catch (error) { return errorResponse(error, "We could not load your products."); }
}

export async function POST(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const body = await request.json() as Record<string, unknown>;
    const context = await getStoreContext({ requireActive: true });
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before managing products.", 403, "email_not_verified");
    if (context.errorCode === "subscription_required") return jsonError("An active subscription is required for this workspace.", 402, "subscription_required");
    if (context.errorCode === "subscription_read_failed") return jsonError("We could not verify your subscription access.", 503, "subscription_read_failed");
    if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed");
    if (!context.store) return jsonError("Create your store before managing products.", 404, context.errorCode ?? "store_missing");

    const name = cleanText(body.name, "Product name", 2, 160);
    const productType = validateProductType(body.productType ?? body.product_type);
    const slug = validateProductSlug(body.slug, name);
    const description = cleanText(body.description, "Description", 0, 5000, false);
    const categoryId = optionalUuid(body.categoryId ?? body.category_id, "categoryId");
    if (categoryId) {
      const { data: category } = await context.supabase.from("categories").select("id").eq("id", categoryId).eq("store_id", context.store.id).neq("publication_status", "archived").maybeSingle();
      if (!category) return jsonError("Choose a category from your store.", 400, "category_invalid", "categoryId");
    }
    const basePricePaise = body.basePricePaise !== undefined ? validatePricePaise(body.basePricePaise, "Base price") : body.base_price_paise !== undefined ? validatePricePaise(body.base_price_paise, "Base price") : validatePricePaise(body.basePrice ?? body.base_price, "Base price");
    const compareAtPricePaise = body.compareAtPricePaise !== undefined ? optionalPricePaise(body.compareAtPricePaise, "Compare-at price") : body.compare_at_price_paise !== undefined ? optionalPricePaise(body.compare_at_price_paise, "Compare-at price") : optionalPricePaise(body.compareAtPrice ?? body.compare_at_price, "Compare-at price");
    if (compareAtPricePaise !== null && compareAtPricePaise < basePricePaise) return jsonError("Compare-at price must be at least the base price.", 400, "price_invalid", "compareAtPrice");
    const sku = optionalSku(body.sku);
    const options = validateOptions(body.options);
    validateMaxVariants(options);
    const attributes = validateAttributes(body.attributes);
    const storefrontTemplate = validateStorefrontTemplate(body.storefrontTemplate ?? body.storefront_template);
    const ctaAction = validateCtaAction(body.ctaAction ?? body.cta_action);
    const sizeChart = validateSizeChart(body.sizeChart ?? body.size_chart);
    const rawInventoryTracking = body.inventoryTracking ?? body.inventory_tracking ?? body.track_inventory;
    const rawAvailable = body.available;
    if (rawInventoryTracking !== undefined && typeof rawInventoryTracking !== "boolean") throw new InputError("Inventory tracking must be true or false", "inventoryTracking");
    if (rawAvailable !== undefined && typeof rawAvailable !== "boolean") throw new InputError("Availability must be true or false", "available");
    const inventoryTracking = rawInventoryTracking === undefined ? true : rawInventoryTracking;
    const available = rawAvailable === undefined ? true : rawAvailable;
    const rawInitialStock = body.initialStock ?? body.initial_stock ?? body.stock;
    const initialStock = rawInitialStock === undefined || rawInitialStock === null || rawInitialStock === "" ? 0 : validateStock(rawInitialStock);
    if (initialStock > 0 && !inventoryTracking) throw new InputError("Enable inventory tracking before adding opening stock", "initialStock");

    const { data: createdProductId, error: productError } = await context.supabase.rpc("create_product_graph_with_studio", {
      p_name: name,
      p_slug: slug,
      p_description: description || null,
      p_product_type: productType,
      p_category_id: categoryId,
      p_base_price_paise: basePricePaise,
      p_compare_at_price_paise: compareAtPricePaise,
      p_sku: sku,
      p_inventory_tracking: inventoryTracking,
      p_available: available,
      p_options: options,
      p_attributes: attributes,
      p_initial_stock: initialStock,
      p_storefront_template: storefrontTemplate,
      p_cta_action: ctaAction,
      p_size_chart: sizeChart,
    });
    if (productError || !createdProductId) {
      if (productError?.code === "23505") return jsonError("A product with that URL already exists in this store.", 409, "product_slug_exists", "slug");
      return jsonError("We could not create that product. Check the values and try again.", 400, "product_create_failed");
    }
    const firstCreated = Array.isArray(createdProductId) ? createdProductId[0] : createdProductId;
    const productId = typeof firstCreated === "string" ? firstCreated : (firstCreated as { id?: string } | null)?.id;
    if (!productId) return jsonError("Product was created, but could not be read back.", 500, "product_read_failed");
    const graph = await readProductGraph(context.supabase, context.store.id, productId);
    return jsonOk({ product: graph }, 201);
  } catch (error) { return errorResponse(error, "We could not create that product."); }
}
