import type { SupabaseClient } from "@supabase/supabase-js";

export type PublicStore = {
  id: string;
  name: string;
  business_name?: string | null;
  description?: string | null;
  slug: string;
  whatsapp_number: string;
  contact_email?: string | null;
  contact_phone?: string | null;
  lifecycle_status: string;
  is_published: boolean;
};

/**
 * Resolve only an eligible public store. The explicit RPC check matters when a
 * seller's browser session is present: member RLS can see its own unpublished
 * rows, but a public route must never render them.
 */
export async function getEligiblePublicStore(supabase: SupabaseClient, slug: string) {
  const { data: store, error } = await supabase
    .from("stores")
    .select("id,name,business_name,description,slug,whatsapp_number,contact_email,contact_phone,lifecycle_status,is_published")
    .eq("slug", slug.toLowerCase())
    .maybeSingle();
  if (error || !store) return null;
  const { data: eligible, error: eligibilityError } = await supabase.rpc("is_public_store", { target_store_id: store.id });
  if (eligibilityError || !eligible) return null;
  return store as PublicStore;
}

export async function getPublicCategories(supabase: SupabaseClient, storeId: string) {
  const { data, error } = await supabase
    .from("categories")
    .select("id,name,slug,sort_order")
    .eq("store_id", storeId)
    .eq("publication_status", "published")
    .is("archived_at", null)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function getPublicProducts(supabase: SupabaseClient, storeId: string, options: { categoryId?: string; productSlug?: string } = {}) {
  let query = supabase
    .from("products")
    .select("id,name,slug,description,product_type,base_price_paise,compare_at_price_paise,inventory_tracking,available,category_id")
    .eq("store_id", storeId)
    .eq("publication_status", "published")
    .eq("is_active", true)
    .eq("available", true)
    .is("archived_at", null)
    .order("created_at", { ascending: false });
  if (options.categoryId) query = query.eq("category_id", options.categoryId);
  if (options.productSlug) query = query.eq("slug", options.productSlug.toLowerCase());
  const { data: products, error } = await query;
  if (error) throw error;
  if (!products?.length) return [];
  const productIds = products.map((product) => product.id);
  const { data: variants, error: variantsError } = await supabase
    .from("product_variants")
    .select("id,product_id,sku,price_paise,compare_at_price_paise,stock,available,is_active,is_default,image_id")
    .in("product_id", productIds)
    .eq("is_active", true)
    .eq("available", true)
    .order("is_default", { ascending: false });
  if (variantsError) throw variantsError;
  const variantMap = new Map<string, any[]>();
  for (const variant of variants ?? []) variantMap.set(variant.product_id, [...(variantMap.get(variant.product_id) ?? []), variant]);
  return products.map((product) => ({
    ...product,
    // Stock is used only for the public sellability gate. Exact inventory and
    // private media foreign keys never cross the public component boundary.
    variants: (variantMap.get(product.id) ?? [])
      .filter((variant) => !product.inventory_tracking || variant.stock > 0)
      .map((variant) => {
        const publicVariant = { ...variant };
        delete publicVariant.stock;
        delete publicVariant.image_id;
        return publicVariant;
      }),
  })).filter((product) => product.variants.length > 0);
}

export function lowestPublicPrice(product: { base_price_paise: number; variants: Array<{ price_paise: number }> }) {
  // Variant prices are authoritative at checkout. The base price can be stale
  // after a seller edits a generated variant, so never let it undercut the
  // first sellable variant with a misleading storefront estimate.
  return product.variants.length
    ? Math.min(...product.variants.map((variant) => variant.price_paise))
    : product.base_price_paise;
}
