"use client";

import { useEffect, useMemo, useState } from "react";
import StorefrontProductPreview, { type StorefrontPreviewMedia, type StorefrontPreviewOption, type StorefrontPreviewProduct } from "@/components/StorefrontProductPreview";
import { IconCheck, IconImage, IconLoader, IconShield, IconUpload, IconX } from "@/components/Icons";
import { MAX_PRODUCT_IMAGES } from "@/lib/products";

export type StudioMedia = StorefrontPreviewMedia & {
  id: string;
  signed_url?: string | null;
  original_filename?: string | null;
  is_primary?: boolean;
};

export type StudioProduct = {
  id: string;
  name: string;
  description?: string | null;
  product_type: "physical" | "digital" | "hybrid" | string;
  price_paise: number | null;
  compare_at_price_paise?: number | null;
  is_published?: boolean;
  available?: boolean;
  slug?: string | null;
  storefront_template?: string | null;
  cta_action?: string | null;
  media?: StudioMedia[];
  options?: StorefrontPreviewOption[];
  inventory?: number | null;
};

type SaveState = "idle" | "saving" | "saved" | "error";

function mediaForPreview(media: StudioMedia): StorefrontPreviewMedia {
  return { ...media, url: media.url ?? media.signed_url ?? null };
}

function toPreview(product: StudioProduct, media: StudioMedia[], template: string, cta: string): StorefrontPreviewProduct {
  return {
    name: product.name,
    description: product.description,
    product_type: product.product_type,
    pricePaise: product.price_paise,
    compareAtPricePaise: product.compare_at_price_paise,
    storefront_template: template,
    cta_action: cta,
    available: product.available !== false && (product.inventory === null || product.inventory === undefined || product.inventory > 0),
    slug: product.slug,
    images: media.map(mediaForPreview),
    options: product.options,
  };
}

function mediaSignature(media: StudioMedia[]) {
  return media.map((item) => `${item.id}:${item.signed_url ?? item.url ?? ""}`).join("|");
}

/**
 * Product Studio keeps new files in a local staged queue until the seller
 * explicitly saves the presentation. The private media endpoint is called
 * only from that save operation; deleting an existing asset is staged too.
 * Media and presentation operations are server-validated in sequence, so a
 * partial failure is reported rather than presented as an atomic save.
 */
export default function ProductStudio({ product }: { product: StudioProduct }) {
  const serverMedia = product.media ?? [];
  const serverMediaKey = mediaSignature(serverMedia);
  const [template, setTemplate] = useState(product.storefront_template || "standard");
  const [cta, setCta] = useState(product.cta_action || "add_to_cart");
  const [committedMedia, setCommittedMedia] = useState<StudioMedia[]>(serverMedia);
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");

  // Refresh server-owned media after the parent product manager reloads. Local
  // staged files are never replaced by an unrelated parent render.
  useEffect(() => {
    if (stagedFiles.length || removedIds.length) return;
    setTemplate(product.storefront_template || "standard");
    setCta(product.cta_action || "add_to_cart");
    setCommittedMedia(serverMedia);
  // serverMediaKey is the stable change signal for signed URL refreshes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id, product.storefront_template, product.cta_action, serverMediaKey]);

  const stagedPreviewMedia = useMemo<StudioMedia[]>(() => stagedFiles.map((file, index) => ({
    id: `staged-${index}-${file.name}`,
    url: URL.createObjectURL(file),
    media_type: file.type.startsWith("video/") ? "video" : "image",
    alt_text: file.name,
  })), [stagedFiles]);

  useEffect(() => () => {
    for (const item of stagedPreviewMedia) if (item.url) URL.revokeObjectURL(item.url);
  }, [stagedPreviewMedia]);

  const visibleCommittedMedia = committedMedia.filter((item) => !removedIds.includes(item.id));
  const preview = useMemo(() => toPreview(product, [...stagedPreviewMedia, ...visibleCommittedMedia], template, cta), [product, stagedPreviewMedia, visibleCommittedMedia, template, cta]);

  function selectFiles(files: FileList | null) {
    const nextFiles = Array.from(files ?? []);
    if (!nextFiles.length) return;
    const availableSlots = Math.max(0, MAX_PRODUCT_IMAGES - visibleCommittedMedia.length - stagedFiles.length);
    if (availableSlots === 0) {
      setMessage(`A product can have up to ${MAX_PRODUCT_IMAGES} media files. Remove one before staging another.`);
      return;
    }
    const accepted = nextFiles.slice(0, availableSlots);
    setStagedFiles((current) => [...current, ...accepted]);
    setSaveState("idle");
    setMessage(accepted.length < nextFiles.length ? `Only ${accepted.length} file${accepted.length === 1 ? " was" : "s were"} staged because this product can have ${MAX_PRODUCT_IMAGES} media files.` : "Media staged locally. Save presentation to upload it securely.");
  }

  async function savePresentation() {
    if (saveState === "saving") return;
    setSaveState("saving");
    setMessage(null);
    try {
      const response = await fetch(`/api/products/${product.id}/`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ storefront_template: template, cta_action: cta }),
      });
      const data = await response.json().catch(() => ({})) as { error?: { message?: string } };
      if (!response.ok) throw new Error(data.error?.message || "Could not save storefront presentation.");

      let remainingRemovedIds = [...removedIds];
      for (const mediaId of removedIds) {
        const deleteResponse = await fetch(`/api/products/${product.id}/media/${mediaId}/`, { method: "DELETE", credentials: "same-origin" });
        const deleteData = await deleteResponse.json().catch(() => ({})) as { error?: { message?: string } };
        if (!deleteResponse.ok) {
          setRemovedIds(remainingRemovedIds);
          throw new Error(deleteData.error?.message || "Could not remove staged media.");
        }
        remainingRemovedIds = remainingRemovedIds.filter((id) => id !== mediaId);
        setRemovedIds(remainingRemovedIds);
        // Keep the local library truthful if a later deletion or upload fails.
        setCommittedMedia((current) => current.filter((item) => item.id !== mediaId));
      }

      let uploaded: StudioMedia[] = [];
      if (stagedFiles.length) {
        const form = new FormData();
        for (const file of stagedFiles) form.append("files", file);
        const uploadResponse = await fetch(`/api/products/${product.id}/media/`, { method: "POST", credentials: "same-origin", body: form });
        const uploadData = await uploadResponse.json().catch(() => ({})) as { media?: StudioMedia[]; error?: { message?: string } };
        if (!uploadResponse.ok) throw new Error(uploadData.error?.message || "Could not upload staged media.");
        uploaded = uploadData.media ?? [];
      }

      setCommittedMedia([...visibleCommittedMedia, ...uploaded]);
      setRemovedIds([]);
      setStagedFiles([]);
      setSaveState("saved");
      setMessage("Presentation saved. New media is private until the server-side storefront eligibility check passes.");
    } catch (error) {
      setSaveState("error");
      setMessage(error instanceof Error ? error.message : "Could not save storefront presentation.");
    }
  }

  function removeCommitted(id: string) {
    setRemovedIds((current) => [...new Set([...current, id])]);
    setSaveState("idle");
    setMessage("Media removal staged. Save presentation to delete it from the private library.");
  }

  function removeStaged(index: number) {
    setStagedFiles((current) => current.filter((_, itemIndex) => itemIndex !== index));
    setSaveState("idle");
    setMessage("Staged media removed from the preview. Nothing was uploaded.");
  }

  const allMedia = [...stagedPreviewMedia, ...visibleCommittedMedia];
  return <section className="product-studio product-studio-detail" aria-label="Product Studio">
    <div className="studio-toolbar"><div><span className="eyebrow"><IconShield /> Product Studio</span><h2 className="h-md">Shape the product page</h2><p className="muted">Stage media and presentation choices, then save them through server-validated endpoints. The preview shows only real saved fields and selected files.</p></div><div className="studio-save-actions"><span className={`studio-save-state is-${saveState}`}>{saveState === "saving" ? <><IconLoader /> Saving</> : saveState === "saved" ? <><IconCheck /> Saved</> : "Staged changes"}</span><button className="btn btn-dark" type="button" onClick={() => void savePresentation()} disabled={saveState === "saving"}>{saveState === "saved" ? "Save again" : "Save presentation"}</button></div></div>
    {message && <div className={`form-message ${saveState === "error" ? "error" : "success"}`} role="status">{message}</div>}
    <div className="studio-grid">
      <div className="studio-controls">
        <div className="studio-control-card"><div className="studio-card-head"><div><span className="overview-card-label">Presentation</span><h3>Storefront template</h3></div><IconCheck /></div><div className="studio-option-list">{[["standard", "Standard", "Balanced product and purchase layout"], ["gallery", "Gallery", "Media-forward product detail"], ["minimal", "Minimal", "Compact copy-first presentation"]].map(([value, label, description]) => <button className={template === value ? "is-selected" : ""} type="button" key={value} onClick={() => { setTemplate(value); setSaveState("idle"); }}><span><strong>{label}</strong><small>{description}</small></span>{template === value && <IconCheck />}</button>)}</div></div>
        <div className="studio-control-card"><div className="studio-card-head"><div><span className="overview-card-label">Conversion</span><h3>Primary action</h3></div><IconShield /></div><label className="field-label" htmlFor="studio-cta">Customer action</label><select id="studio-cta" value={cta} onChange={(event) => { setCta(event.target.value); setSaveState("idle"); }}><option value="add_to_cart">Add to cart</option><option value="whatsapp">Ask on WhatsApp</option></select><p className="field-help">This changes the visual action only. Cart totals and WhatsApp handoffs remain server-validated.</p></div>
        <div className="studio-control-card"><div className="studio-card-head"><div><span className="overview-card-label">Media</span><h3>Stage product media</h3></div><IconImage /></div><label className="studio-dropzone" htmlFor={`studio-media-${product.id}`}><IconUpload /><strong>{stagedFiles.length ? `${stagedFiles.length} file${stagedFiles.length === 1 ? "" : "s"} staged` : "Add an image or video"}</strong><small>Nothing uploads until you save. Private type, size and ownership checks still run on the server.</small><input id={`studio-media-${product.id}`} type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" multiple onChange={(event) => { selectFiles(event.target.files); event.currentTarget.value = ""; }} /></label>{allMedia.length > 0 ? <div className="studio-media-list">{stagedFiles.map((file, index) => <div className="studio-media-item is-staged" key={`staged-${index}-${file.name}`}><span><b>Staged</b> · {file.name}</span><button type="button" aria-label={`Remove staged media ${index + 1}`} onClick={() => removeStaged(index)}><IconX /></button></div>)}{visibleCommittedMedia.map((item) => <div className="studio-media-item" key={item.id}><span>{item.media_type === "video" ? "Video" : "Image"} · {item.original_filename || "Saved media"}</span><button type="button" aria-label={`Stage removal of ${item.original_filename || "media"}`} onClick={() => removeCommitted(item.id)}><IconX /></button></div>)}</div> : <div className="studio-empty-media"><IconImage /><span>No media staged or saved yet. The preview stays honest and empty.</span></div>}</div>
      </div>
      <div className="studio-preview-panel"><div className="studio-preview-head"><div><span className="overview-card-label">Staged composition preview</span><h3>What shoppers will see</h3></div><div className="segmented-control" role="group" aria-label="Preview size"><button type="button" className={previewMode === "desktop" ? "is-active" : ""} onClick={() => setPreviewMode("desktop")}>Desktop</button><button type="button" className={previewMode === "mobile" ? "is-active" : ""} onClick={() => setPreviewMode("mobile")}>Mobile</button></div></div><StorefrontProductPreview product={preview} mobile={previewMode === "mobile"} /><p className="studio-preview-disclaimer"><IconShield /> This is a staged preview. Payment, inventory, public media delivery and cart state are enforced again by server-side storefront routes.</p></div>
    </div>
  </section>;
}
