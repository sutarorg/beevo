"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  IconArrowRight,
  IconCheck,
  IconImage,
  IconLoader,
  IconPackage,
  IconShield,
  IconUpload,
  IconX,
  IconZap,
} from "@/components/Icons";
import StorefrontProductPreview from "@/components/StorefrontProductPreview";
import { MAX_IMAGE_BYTES, MAX_PRODUCT_IMAGES } from "@/lib/products";

const initial = {
  name: "",
  slug: "",
  description: "",
  product_type: "physical",
  base_price: "",
  compare_at_price: "",
  sku: "",
  available: true,
  track_inventory: true,
  stock: "",
  storefront_template: "standard",
  cta_action: "add_to_cart",
  size_chart: "",
};
const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";

type ProductState = typeof initial;
type NewProductPreviewImage = { url: string; alt_text: string; is_primary: boolean; media_type: "image" };
type ProductResponse = { error?: { message?: string }; product?: { id?: string } };
type MediaResponse = { error?: { message?: string }; media?: Array<{ id?: string }> };

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
}

function paise(value: string) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.round(numeric * 100) : NaN;
}

function previewMoney(value: string) {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? `₹${numeric.toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : "₹—";
}

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ProductEditor() {
  const [state, setState] = useState(initial);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imageMessage, setImageMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [uploadedImageCount, setUploadedImageCount] = useState(0);
  const [uploadWarning, setUploadWarning] = useState<string | null>(null);
  const [previewMobile, setPreviewMobile] = useState(false);

  const imagePreviews = useMemo<NewProductPreviewImage[]>(() => imageFiles.map((file, index) => ({
    url: URL.createObjectURL(file),
    alt_text: file.name,
    is_primary: index === 0,
    media_type: "image",
  })), [imageFiles]);

  useEffect(() => () => {
    for (const preview of imagePreviews) URL.revokeObjectURL(preview.url);
  }, [imagePreviews]);

  function update(key: keyof ProductState, value: string | boolean) {
    setState((current) => ({ ...current, [key]: value }));
  }

  function selectImages(files: FileList | null) {
    const selected = Array.from(files ?? []);
    if (!selected.length) return;
    const availableSlots = Math.max(0, MAX_PRODUCT_IMAGES - imageFiles.length);
    const validSize = selected.filter((file) => file.size > 0 && file.size <= MAX_IMAGE_BYTES);
    const accepted = validSize.slice(0, availableSlots);
    const skippedForSize = selected.length - validSize.length;
    const skippedForLimit = Math.max(0, validSize.length - accepted.length);
    setImageFiles((current) => [...current, ...accepted]);
    if (!accepted.length) {
      setImageMessage(availableSlots === 0
        ? `You can add up to ${MAX_PRODUCT_IMAGES} images to a product.`
        : "Choose JPG, PNG or WebP images up to 6 MB each.");
    } else if (skippedForSize || skippedForLimit) {
      setImageMessage(`Added ${accepted.length} image${accepted.length === 1 ? "" : "s"}. ${skippedForSize + skippedForLimit} file${skippedForSize + skippedForLimit === 1 ? " was" : "s were"} skipped because of the size or ${MAX_PRODUCT_IMAGES}-image limit.`);
    } else {
      setImageMessage(`${accepted.length} image${accepted.length === 1 ? "" : "s"} ready to upload with this draft.`);
    }
  }

  function removeImage(index: number) {
    setImageFiles((current) => current.filter((_, currentIndex) => currentIndex !== index));
    setImageMessage("Image removed from the upload queue.");
  }

  async function uploadImages(productId: string) {
    if (!imageFiles.length) return { count: 0, warning: null as string | null };
    let uploadedCount = 0;
    // The shared media endpoint accepts at most ten files per request. Keep the
    // UI limit at the product-wide limit and upload in validated server batches.
    for (let start = 0; start < imageFiles.length; start += 10) {
      const form = new FormData();
      for (const file of imageFiles.slice(start, start + 10)) form.append("files", file);
      try {
        const response = await fetch(`/api/products/${encodeURIComponent(productId)}/media/`, {
          method: "POST",
          credentials: "same-origin",
          body: form,
        });
        const data = await response.json().catch(() => ({})) as MediaResponse;
        if (!response.ok) return { count: uploadedCount, warning: data.error?.message ?? "Images could not be uploaded." };
        uploadedCount += data.media?.length ?? imageFiles.slice(start, start + 10).length;
      } catch {
        return { count: uploadedCount, warning: "The draft was saved, but the image upload could not reach the server." };
      }
    }
    return { count: uploadedCount, warning: null };
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setUploadWarning(null);
    setUploadedImageCount(0);
    setSaving(true);
    try {
      let sizeChart: unknown = null;
      if (state.size_chart.trim()) {
        try {
          sizeChart = JSON.parse(state.size_chart);
        } catch {
          throw new Error("Size chart must be valid JSON, for example [{\"label\":\"S\",\"measurements\":{\"Chest\":\"36 in\"}}].");
        }
      }
      const response = await fetch("/api/products/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          name: state.name,
          slug: state.slug || slugify(state.name),
          description: state.description,
          productType: state.product_type,
          basePricePaise: paise(state.base_price),
          compareAtPricePaise: state.compare_at_price ? paise(state.compare_at_price) : undefined,
          sku: state.sku || undefined,
          available: state.available,
          inventoryTracking: state.track_inventory,
          initialStock: state.stock ? Number(state.stock) : undefined,
          storefrontTemplate: state.storefront_template,
          ctaAction: state.cta_action,
          sizeChart,
        }),
      });
      const data = await response.json().catch(() => ({})) as ProductResponse;
      if (!response.ok) throw new Error(data.error?.message ?? "Could not save product");
      const productId = data.product?.id;
      if (!productId) throw new Error("The draft was created, but its product ID could not be read.");

      const upload = await uploadImages(productId);
      setUploadedImageCount(upload.count);
      setUploadWarning(upload.warning);
      setSavedId(productId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save product");
    } finally {
      setSaving(false);
    }
  }

  if (savedId) {
    return <div className="card success-panel">
      <span className="feat-icon"><IconCheck /></span>
      <h2 className="h-md">Draft saved to your catalogue</h2>
      <p className="lead">
        {uploadedImageCount > 0
          ? `${uploadedImageCount} product image${uploadedImageCount === 1 ? " is" : "s are"} stored in private media storage.`
          : uploadWarning
            ? "Your product draft was saved, but the selected images still need to be uploaded."
            : "Now add real media, options, variants and inventory before you publish it."}
      </p>
      {uploadWarning && <div className="form-message error" role="alert">{uploadWarning} Open Product Studio to retry the upload.</div>}
      <div className="success-panel-actions">
        <Link className="btn btn-dark" href={`/dashboard/products/${savedId}/`}>Open Product Studio <IconArrowRight /></Link>
        <Link className="btn btn-ghost" href="/dashboard/products/">Back to products</Link>
      </div>
    </div>;
  }

  return <div className="product-studio">
    <div className="studio-head">
      <div>
        <span className="eyebrow"><IconZap /> Product Studio</span>
        <h1 className="h-lg" style={{ marginTop: 14 }}>Build a product customers can understand</h1>
        <p className="lead">Edit the saved product fields on the left and check the storefront experience on the right. This first save creates a draft only.</p>
      </div>
      <span className="studio-draft-pill"><span /> Draft until published</span>
    </div>
    <div className="studio-layout">
      <form className="card studio-form" onSubmit={submit}>
        <div className="studio-form-section">
          <div className="studio-section-title"><span>01</span><div><h2 className="h-md">Product identity</h2><p>These fields become part of your storefront and order snapshot.</p></div></div>
          <div className="form-grid">
            <label className="full">Name<input required value={state.name} onChange={(event) => update("name", event.target.value)} maxLength={160} placeholder="e.g. Handwoven cotton tote" /></label>
            <label>Product type<select value={state.product_type} onChange={(event) => update("product_type", event.target.value)}><option value="physical">Physical</option><option value="digital">Digital</option><option value="hybrid">Hybrid</option></select></label>
            <label>URL slug<input required value={state.slug} onChange={(event) => update("slug", slugify(event.target.value))} maxLength={80} placeholder={slugify(state.name) || "your-product"} /><small>Lowercase letters, numbers and hyphens.</small></label>
            <label className="full">Description<textarea value={state.description} onChange={(event) => update("description", event.target.value)} maxLength={5000} rows={6} placeholder="What makes this product useful, special or easy to choose?" /></label>
          </div>
          <div className="form-grid studio-controls">
            <label>Storefront template<select value={state.storefront_template} onChange={(event) => update("storefront_template", event.target.value)}><option value="standard">Standard</option><option value="gallery">Gallery-first</option><option value="minimal">Minimal</option></select><small>Allowlisted layouts only; no custom HTML.</small></label>
            <label>Customer CTA<select value={state.cta_action} onChange={(event) => update("cta_action", event.target.value)}><option value="add_to_cart">Add to cart</option><option value="whatsapp">Ask on WhatsApp</option></select><small>Rendered from a server-checked action.</small></label>
            <label className="full">Size chart <span className="optional">Optional JSON rows</span><textarea value={state.size_chart} onChange={(event) => update("size_chart", event.target.value)} rows={3} placeholder='[{"label":"S","measurements":{"Chest":"36 in"}}]' /><small>Measurement labels and values are validated before storage.</small></label>
          </div>
        </div>

        <div className="studio-form-section">
          <div className="studio-section-title"><span>02</span><div><h2 className="h-md">Price and availability</h2><p>Stored as integer paise and checked again server-side at checkout.</p></div></div>
          <div className="form-grid">
            <label>Price in INR<input required type="number" min="0" step="0.01" value={state.base_price} onChange={(event) => update("base_price", event.target.value)} placeholder="799" /><small>Use the amount customers should request.</small></label>
            <label>Compare-at price <span className="optional">Optional</span><input type="number" min="0" step="0.01" value={state.compare_at_price} onChange={(event) => update("compare_at_price", event.target.value)} placeholder="999" /></label>
            <label>SKU <span className="optional">Optional</span><input value={state.sku} onChange={(event) => update("sku", event.target.value)} maxLength={80} placeholder="TOTE-NATURAL" /></label>
            <label>Opening stock <span className="optional">Optional</span><input type="number" min="0" step="1" value={state.stock} onChange={(event) => update("stock", event.target.value)} disabled={!state.track_inventory} placeholder="0" /><small>Adjustments create inventory history.</small></label>
          </div>
          <div className="toggle-row"><label className="checkbox-label"><input type="checkbox" checked={state.track_inventory} onChange={(event) => update("track_inventory", event.target.checked)} /><span>Track inventory</span></label><label className="checkbox-label"><input type="checkbox" checked={state.available} onChange={(event) => update("available", event.target.checked)} /><span>Available when published</span></label></div>
        </div>

        <div className="studio-form-section">
          <div className="studio-section-title"><span>03</span><div><h2 className="h-md">Product images</h2><p>Choose the images customers should see first. They upload securely with the draft.</p></div></div>
          <div className="studio-image-upload">
            <label className="studio-image-dropzone" htmlFor="new-product-images">
              <IconUpload />
              <strong>{imageFiles.length ? `${imageFiles.length} image${imageFiles.length === 1 ? "" : "s"} selected` : "Choose product images"}</strong>
              <small>JPG, PNG or WebP · up to {MAX_PRODUCT_IMAGES} images · 6 MB each</small>
              <input id="new-product-images" type="file" accept={IMAGE_ACCEPT} multiple onChange={(event) => { selectImages(event.target.files); event.currentTarget.value = ""; }} />
            </label>
            <div className="studio-image-upload-meta"><span><IconImage /> {imageFiles.length}/{MAX_PRODUCT_IMAGES} selected</span><small>Images upload after the draft is created and remain private behind server-side access checks.</small></div>
            {imageMessage && <p className="studio-image-message" role="status">{imageMessage}</p>}
            {imageFiles.length > 0 && <div className="studio-image-grid">{imageFiles.map((file, index) => <div className="studio-image-tile" key={`${file.name}-${file.lastModified}-${index}`}><img src={imagePreviews[index]?.url} alt={file.name} /><span className="studio-image-primary">{index === 0 ? "Primary" : `Image ${index + 1}`}</span><button type="button" className="studio-image-remove" aria-label={`Remove ${file.name}`} onClick={() => removeImage(index)}><IconX /></button><small title={file.name}>{file.name} · {formatBytes(file.size)}</small></div>)}</div>}
          </div>
        </div>

        <div className="studio-next-step"><IconPackage /><span><strong>Next after saving</strong><small>{imageFiles.length ? "Selected images will upload to private media storage. You can add more media, options, variants and inventory in Product Studio." : "You can upload a private gallery, choose a primary image, generate variants and add inventory in Product Studio."}</small></span></div>
        <div className="studio-upload-note"><IconShield /><span>New image uploads use the server-side Cloudflare R2 media path when R2 is configured; storage keys never reach the browser.</span></div>
        {error && <div className="form-message error" role="alert">{error}</div>}
        <div className="form-actions"><Link className="btn btn-ghost" href="/dashboard/products/">Cancel</Link><button className="btn btn-lime" disabled={saving}>{saving ? <><IconLoader /> Saving…</> : <>Save draft <IconArrowRight /></>}</button></div>
      </form>
      <aside className="studio-preview-panel">
        <div className="studio-preview-head"><div><span className="overview-card-label">Live preview</span><h2 className="h-md">Storefront product page</h2></div><div className="preview-toggle" role="group" aria-label="Preview size"><button type="button" className={!previewMobile ? "active" : ""} onClick={() => setPreviewMobile(false)}>Desktop</button><button type="button" className={previewMobile ? "active" : ""} onClick={() => setPreviewMobile(true)}>Mobile</button></div></div>
        <StorefrontProductPreview product={{ name: state.name, description: state.description, product_type: state.product_type, pricePaise: state.base_price.trim() ? paise(state.base_price) : null, compareAtPricePaise: state.compare_at_price.trim() ? paise(state.compare_at_price) : null, slug: state.slug, storefront_template: state.storefront_template, cta_action: state.cta_action, available: state.available, inventory: state.track_inventory ? (state.stock.trim() ? Number(state.stock) : 0) : null, images: imagePreviews }} mobile={previewMobile} />
        <p className="studio-preview-disclaimer"><IconCheck /> Preview uses only the fields you have entered and the images selected above. It is not a published storefront and contains no fabricated ratings, stock urgency or reviews.</p>
      </aside>
    </div>
  </div>;
}
