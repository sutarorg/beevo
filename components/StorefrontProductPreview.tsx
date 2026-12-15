import { IconImage, IconMessage, IconShoppingBag, IconStore } from "@/components/Icons";
import { formatINR } from "@/lib/format";

export type StorefrontPreviewMedia = {
  id?: string;
  url?: string | null;
  signed_url?: string | null;
  image_url?: string | null;
  media_url?: string | null;
  media_type?: "image" | "video" | null;
  is_primary?: boolean;
  alt_text?: string | null;
};

export type StorefrontPreviewOption = { name: string; values: string[] };

export type StorefrontPreviewProduct = {
  name: string;
  description?: string | null;
  product_type: "physical" | "digital" | "hybrid" | string;
  pricePaise: number | null;
  compareAtPricePaise?: number | null;
  storefront_template?: "standard" | "gallery" | "minimal" | string | null;
  cta_action?: "add_to_cart" | "whatsapp" | string | null;
  available?: boolean;
  inventory?: number | null;
  slug?: string | null;
  images?: StorefrontPreviewMedia[];
  options?: StorefrontPreviewOption[];
};

function mediaUrl(media: StorefrontPreviewMedia) {
  return media.url ?? media.signed_url ?? media.image_url ?? media.media_url ?? null;
}

/**
 * Shared, data-honest media treatment for Product Studio previews. The public
 * storefront still uses its optimized server-side image components; this
 * preview intentionally accepts local object URLs for staged files.
 */
export function StorefrontProductMedia({ product, compact = false }: { product: Pick<StorefrontPreviewProduct, "name" | "images">; compact?: boolean }) {
  const primary = product.images?.find((media) => media.is_primary) ?? product.images?.[0];
  if (!primary || !mediaUrl(primary)) {
    return <div className={`storefront-shared-media ${compact ? "is-compact" : ""} is-empty`}><IconImage /><span>No product media selected</span></div>;
  }
  return <div className={`storefront-shared-media ${compact ? "is-compact" : ""}`}>
    {primary.media_type === "video" ? <video src={mediaUrl(primary) ?? undefined} controls={!compact} muted={compact} playsInline preload="metadata" aria-label={`${product.name} product video`} /> : <img src={mediaUrl(primary) ?? undefined} alt={primary.alt_text || `${product.name} product image`} />}
  </div>;
}

export default function StorefrontProductPreview({ product, mobile = false, showAction = true }: { product: StorefrontPreviewProduct; mobile?: boolean; showAction?: boolean }) {
  const hasPrice = product.pricePaise !== null && Number.isFinite(product.pricePaise);
  const productAvailable = product.available !== false && (product.inventory === null || product.inventory === undefined || product.inventory > 0);
  const ctaIsWhatsApp = product.cta_action === "whatsapp";
  const media = product.images ?? [];
  return <div className={`studio-preview-device ${mobile ? "is-mobile" : "is-desktop"} product-template-${product.storefront_template ?? "standard"}`}>
    <div className="studio-preview-browser"><span /><span /><span /><small>{product.slug ? `beevo.in/store/your-store/${product.slug}` : "your-store.beevo.in/product"}</small></div>
    <div className="studio-preview-storebar"><IconStore /><strong>your store</strong><span>Products</span><span>About</span></div>
    <div className="studio-preview-product">
      <div className="studio-preview-image"><StorefrontProductMedia product={{ name: product.name || "Your product", images: media }} compact /></div>
      <div className="studio-preview-copy">
        <span className="product-category">{product.product_type || "physical"} product</span>
        <h3>{product.name || "Your product name"}</h3>
        <strong>{hasPrice ? formatINR(product.pricePaise as number) : "Price will appear here"}</strong>
        {product.compareAtPricePaise && hasPrice && product.compareAtPricePaise > (product.pricePaise as number) && <del>{formatINR(product.compareAtPricePaise)}</del>}
        <p>{product.description || "Your saved product description appears here."}</p>
        {product.options?.length ? <div className="studio-preview-select">{product.options.map((option) => <span key={option.name}>{option.name}: <i>{option.values[0] ?? "Choose"}</i></span>)}</div> : <div className="studio-preview-select"><span>Options</span><i>No options configured</i></div>}
        {showAction && <button className="btn btn-dark" type="button" disabled={!productAvailable || !hasPrice}>{ctaIsWhatsApp ? <IconMessage /> : <IconShoppingBag />} {ctaIsWhatsApp ? "Ask on WhatsApp" : !productAvailable ? "Unavailable" : "Add to cart"}</button>}
        <small className="studio-preview-note">Final price, option combination and availability are checked again by the server.</small>
      </div>
    </div>
  </div>;
}
