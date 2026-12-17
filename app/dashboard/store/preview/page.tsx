import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import StorePreview from "@/components/StorePreview";
import { createSignedMediaUrl } from "@/lib/server/media-storage";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { requireActiveSellerWorkspace } from "@/lib/server/seller-access";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Store preview | Dashboard", robots: { index: false, follow: false } };

export default async function StorePreviewPage() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  const context = await requireActiveSellerWorkspace("/dashboard/store/preview/");
  const [{ data: store, error: storeError }, { data: settings }, { data: products, error: productError }, { data: categories }] = await Promise.all([
    context.supabase.from("stores").select("id,name,slug,business_name,description,whatsapp_number,contact_email,contact_phone,logo_storage_bucket,logo_path,lifecycle_status,is_published").eq("id", context.store.id).maybeSingle(),
    context.supabase.from("storefront_settings").select("announcement,tagline,show_announcement").eq("store_id", context.store.id).maybeSingle(),
    context.supabase.from("products").select("id,name,slug,description,product_type,base_price_paise,publication_status,available,category_id,updated_at").eq("store_id", context.store.id).neq("publication_status", "archived").order("updated_at", { ascending: false }).limit(24),
    context.supabase.from("categories").select("id,name").eq("store_id", context.store.id),
  ]);
  if (storeError || productError || !store) notFound();
  const productIds = (products ?? []).map((product) => product.id);
  const { data: images } = productIds.length ? await context.supabase.from("product_images").select("product_id,storage_bucket,storage_path,is_primary,sort_order").in("product_id", productIds).order("sort_order") : { data: [] };
  const imageUrls = new Map<string, string>();
  await Promise.all((images ?? []).map(async (image) => {
    if (imageUrls.has(image.product_id)) return;
    try {
      const signed = await createSignedMediaUrl(context.supabase, image.storage_bucket, image.storage_path, 900);
      if (signed) imageUrls.set(image.product_id, signed);
    } catch {
      // A preview can still show truthful metadata when storage is unavailable.
    }
  }));
  const categoryMap = new Map((categories ?? []).map((category) => [category.id, category.name]));
  let logoUrl: string | null = null;
  if (store.logo_storage_bucket && store.logo_path) {
    try { logoUrl = await createSignedMediaUrl(context.supabase, store.logo_storage_bucket, store.logo_path, 900); } catch { logoUrl = null; }
  }
  return <section className="section dashboard-section"><div className="wrap"><StorePreview store={{ name: store.name, slug: store.slug, businessName: store.business_name, description: store.description, whatsappNumber: store.whatsapp_number, contactEmail: store.contact_email, contactPhone: store.contact_phone, isPublished: store.is_published, lifecycleStatus: store.lifecycle_status, logoUrl }} settings={{ announcement: settings?.announcement ?? "", tagline: settings?.tagline ?? "", showAnnouncement: settings?.show_announcement !== false }} products={(products ?? []).map((product) => ({ id: product.id, name: product.name, slug: product.slug, description: product.description, product_type: product.product_type, base_price_paise: product.base_price_paise, publication_status: product.publication_status, available: product.available, imageUrl: imageUrls.get(product.id) ?? null, categoryName: product.category_id ? categoryMap.get(product.category_id) ?? null : null }))} /></div></section>;
}
