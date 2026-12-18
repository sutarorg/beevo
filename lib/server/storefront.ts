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
  logo_path?: string | null;
  logo_storage_bucket?: string | null;
};

type PublicProductRow = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  product_type: string;
  base_price_paise: number;
  compare_at_price_paise: number | null;
  inventory_tracking: boolean;
  available: boolean;
  category_id: string | null;
  storefront_template?: "standard" | "gallery" | "minimal" | null;
  cta_action?: "add_to_cart" | "whatsapp" | null;
  size_chart?: Array<{ label: string; measurements: Record<string, string> }> | null;
};

type PublicVariantRow = {
  id: string;
  product_id: string;
  sku: string | null;
  price_paise: number;
  compare_at_price_paise: number | null;
  stock: number;
  available: boolean;
  is_active: boolean;
  is_default: boolean;
};

type PublicImageRow = {
  id: string;
  product_id: string;
  sort_order: number;
  is_primary: boolean;
  media_type?: "image" | "video" | null;
  mime_type: string | null;
  width: number | null;
  height: number | null;
  alt_text?: string | null;
};

export type PublicProductImage = PublicImageRow & { image_url: string; media_url: string };

/**
 * Resolve only an eligible public store. The explicit RPC check matters when a
 * seller's browser session is present: member RLS can see its own unpublished
 * rows, but a public route must never render them.
 */
export async function getEligiblePublicStore(supabase: SupabaseClient, slug: string) {
  let { data: store, error } = await supabase
    .from("stores")
    .select("id,name,business_name,description,slug,whatsapp_number,contact_email,contact_phone,lifecycle_status,is_published,logo_path,logo_storage_bucket")
    .eq("slug", slug.toLowerCase())
    .maybeSingle();
  // Keep storefront reads compatible during an additive migration rollout. The
  // logo columns are optional; an old database still renders the BEEVO mark.
  if (error) {
    const legacy = await supabase
      .from("stores")
      .select("id,name,business_name,description,slug,whatsapp_number,contact_email,contact_phone,lifecycle_status,is_published")
      .eq("slug", slug.toLowerCase())
      .maybeSingle();
    store = legacy.data ? { ...legacy.data, logo_path: null, logo_storage_bucket: null } : null;
    error = legacy.error;
  }
  if (error || !store) return null;
  const { data: eligible, error: eligibilityError } = await supabase.rpc("is_public_store", { target_store_id: store.id });
  if (eligibilityError || !eligible) return null;
  return store as PublicStore;
}

export async function getPublicStorefrontSettings(supabase: SupabaseClient, storeId: string) {
  const { data, error } = await supabase
    .from("storefront_settings")
    .select("announcement,tagline,show_announcement,shipping_policy,return_policy,terms_policy")
    .eq("store_id", storeId)
    .maybeSingle();
  if (!error) return data ?? { announcement: null, tagline: null, show_announcement: false, shipping_policy: null, return_policy: null, terms_policy: null };
  // During an additive rollout, preserve the legacy announcement instead of
  // making a published store silently lose its existing banner.
  const legacy = await supabase
    .from("storefront_settings")
    .select("announcement")
    .eq("store_id", storeId)
    .maybeSingle();
  if (!legacy.error) return { announcement: legacy.data?.announcement ?? null, tagline: null, show_announcement: true, shipping_policy: null, return_policy: null, terms_policy: null };
  return { announcement: null, tagline: null, show_announcement: false, shipping_policy: null, return_policy: null, terms_policy: null };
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
    .select("id,name,slug,description,product_type,base_price_paise,compare_at_price_paise,inventory_tracking,available,category_id,storefront_template,cta_action,size_chart")
    .eq("store_id", storeId)
    .eq("publication_status", "published")
    .eq("is_active", true)
    .eq("available", true)
    .is("archived_at", null)
    .order("created_at", { ascending: false });
  if (options.categoryId) query = query.eq("category_id", options.categoryId);
  if (options.productSlug) query = query.eq("slug", options.productSlug.toLowerCase());
  const { data, error } = await query;
  if (error) throw error;
  const products = (data ?? []) as PublicProductRow[];
  if (!products.length) return [];
  const productIds = products.map((product) => product.id);
  const [{ data: variantData, error: variantsError }, { data: imageData, error: imagesError }] = await Promise.all([
    supabase
      .from("product_variants")
      .select("id,product_id,sku,price_paise,compare_at_price_paise,stock,available,is_active,is_default,image_id")
      .in("product_id", productIds)
      .eq("is_active", true)
      .eq("available", true)
      .order("is_default", { ascending: false }),
    // The RPC intentionally returns metadata only. It cannot expose the
    // private Storage path, and it re-checks the full public eligibility gate.
    supabase.rpc("get_public_product_images", { target_product_ids: productIds }),
  ]);
  if (variantsError) throw variantsError;
  const variants = (variantData ?? []) as PublicVariantRow[];
  // A missing/temporarily unavailable image RPC must fail closed to the icon
  // fallback, not take the entire public catalogue down.
  const images = (imagesError ? [] : imageData ?? []) as PublicImageRow[];
  const variantMap = new Map<string, PublicVariantRow[]>();
  for (const variant of variants) variantMap.set(variant.product_id, [...(variantMap.get(variant.product_id) ?? []), variant]);
  const imageMap = new Map<string, PublicProductImage[]>();
  for (const image of images) {
    imageMap.set(image.product_id, [...(imageMap.get(image.product_id) ?? []), {
      ...image,
      image_url: `/api/storefront/${image.media_type === "video" ? "media" : "images"}/${image.id}/`,
      media_url: `/api/storefront/media/${image.id}/`,
    }]);
  }
  return products.map((product) => ({
    ...product,
    // Stock is used only for the public sellability gate. Exact inventory and
    // private media foreign keys never cross the public component boundary.
    variants: (variantMap.get(product.id) ?? [])
      .filter((variant) => !product.inventory_tracking || variant.stock > 0)
      .map((variant) => ({
        id: variant.id,
        product_id: variant.product_id,
        sku: variant.sku,
        price_paise: variant.price_paise,
        compare_at_price_paise: variant.compare_at_price_paise,
        available: variant.available,
        is_active: variant.is_active,
        is_default: variant.is_default,
      })),
    images: imageMap.get(product.id) ?? [],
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
