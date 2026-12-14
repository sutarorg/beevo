import { createSignedMediaUrl } from "@/lib/server/media-storage";

type SupabaseLike = Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>;

async function readRows(client: SupabaseLike, table: string, query: (builder: any) => any) {
  const result = await query(client.from(table).select("*"));
  if (result.error) throw result.error;
  return result.data ?? [];
}

export async function readProductGraph(supabase: SupabaseLike, storeId: string, productId?: string) {
  let productQuery = supabase.from("products").select("*").eq("store_id", storeId).order("created_at", { ascending: false });
  if (productId) productQuery = productQuery.eq("id", productId);
  const { data: products, error: productError } = await productQuery;
  if (productError) throw productError;
  if (!products?.length) return productId ? null : [];
  const productIds = products.map((p: any) => p.id);
  const [categories, images, options, attributes, inputFields, variants] = await Promise.all([
    readRows(supabase, "categories", (q) => q.eq("store_id", storeId).order("sort_order")),
    readRows(supabase, "product_images", (q) => q.in("product_id", productIds).order("sort_order").order("created_at")),
    readRows(supabase, "product_options", (q) => q.in("product_id", productIds).order("sort_order")),
    readRows(supabase, "product_attributes", (q) => q.in("product_id", productIds).order("id")),
    readRows(supabase, "product_input_fields", (q) => q.in("product_id", productIds).order("sort_order")),
    readRows(supabase, "product_variants", (q) => q.in("product_id", productIds).order("is_default", { ascending: false }).order("created_at")),
  ]);
  const optionIds = options.map((o: any) => o.id);
  const variantIds = variants.map((v: any) => v.id);
  const [optionValues, variantOptionValues] = await Promise.all([
    optionIds.length ? readRows(supabase, "product_option_values", (q) => q.in("option_id", optionIds).order("sort_order")) : [],
    variantIds.length ? readRows(supabase, "variant_option_values", (q) => q.in("variant_id", variantIds)) : [],
  ]);
  const categoryMap = new Map(categories.map((c: any) => [c.id, c]));
  const imageMap = new Map<string, any[]>();
  const sellerImages = await Promise.all(images.map(async (image: any) => {
    let signedUrl: string | null = null;
    try { signedUrl = await createSignedMediaUrl(supabase, image.storage_bucket, image.storage_path, 900); } catch { /* storage can be unavailable while catalogue metadata remains readable */ }
    const publicImage = { ...image, signed_url: signedUrl };
    delete publicImage.storage_path;
    delete publicImage.storage_bucket;
    return publicImage;
  }));
  for (const image of sellerImages) imageMap.set(image.product_id, [...(imageMap.get(image.product_id) ?? []), image]);
  const optionMap = new Map<string, any[]>();
  for (const option of options) optionMap.set(option.product_id, [...(optionMap.get(option.product_id) ?? []), { ...option, values: optionValues.filter((v: any) => v.option_id === option.id) }]);
  const attributeMap = new Map<string, any[]>();
  for (const attribute of attributes) attributeMap.set(attribute.product_id, [...(attributeMap.get(attribute.product_id) ?? []), attribute]);
  const fieldMap = new Map<string, any[]>();
  for (const field of inputFields) fieldMap.set(field.product_id, [...(fieldMap.get(field.product_id) ?? []), field]);
  const variantMap = new Map<string, any[]>();
  for (const variant of variants) variantMap.set(variant.product_id, [...(variantMap.get(variant.product_id) ?? []), {
    ...variant,
    option_value_ids: variantOptionValues.filter((v: any) => v.variant_id === variant.id).map((v: any) => v.option_value_id),
  }]);
  const graph = products.map((product: any) => ({
    ...product,
    category: product.category_id ? categoryMap.get(product.category_id) ?? null : null,
    // Keep private Storage paths out of the JSON graph. The media route returns
    // short-lived signed URLs to the authenticated seller when needed.
    images: imageMap.get(product.id) ?? [],
    options: optionMap.get(product.id) ?? [],
    attributes: attributeMap.get(product.id) ?? [],
    input_fields: fieldMap.get(product.id) ?? [],
    variants: variantMap.get(product.id) ?? [],
  }));
  return productId ? graph[0] ?? null : graph;
}
