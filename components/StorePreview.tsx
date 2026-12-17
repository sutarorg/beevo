"use client";

import Link from "next/link";
import { useState } from "react";
import { IconArrowLeft, IconArrowUpRight, IconCheck, IconCopy, IconGlobe, IconPackage, IconShield, IconStore } from "@/components/Icons";
import { formatINR } from "@/lib/format";
import { SITE } from "@/lib/site";
import { StatusBadge } from "@/components/dashboard/DashboardPrimitives";

type PreviewProduct = { id: string; name: string; slug: string; description: string | null; product_type: string; base_price_paise: number; publication_status: string; available: boolean; imageUrl: string | null; categoryName: string | null };
type PreviewProps = { store: { name: string; slug: string; businessName: string | null; description: string | null; whatsappNumber: string; contactEmail: string | null; contactPhone: string | null; isPublished: boolean; lifecycleStatus: string; logoUrl: string | null }; settings: { announcement: string; tagline: string; showAnnouncement: boolean }; products: PreviewProduct[] };

export default function StorePreview({ store, settings, products }: PreviewProps) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const publicUrl = `${SITE.domain}/store/${store.slug}/`;
  async function copyUrl() {
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
      setCopyError(true);
    }
  }
  return <div className="store-preview-workspace">
    <div className="dashboard-page-header"><div className="dashboard-page-heading"><Link className="dashboard-back-button" href="/dashboard/store/"><IconArrowLeft /> Back to store editor</Link><span className="dashboard-eyebrow"><IconGlobe /> Protected owner preview</span><h1>Storefront preview</h1><p>Review the saved store identity and catalogue before sharing. This preview is private to your seller workspace and does not change publication status.</p></div><div className="dashboard-page-actions">{store.isPublished ? <Link className="btn btn-lime" href={`/store/${store.slug}/`} target="_blank" rel="noreferrer"><IconArrowUpRight /> Open public store</Link> : <span className="dashboard-header-note"><IconShield /> Store is not public yet</span>}</div></div>
    <div className="store-preview-toolbar card"><div><span className="dashboard-eyebrow">Public URL</span><strong>{publicUrl}</strong><small>Share this only when your store is published and your catalogue is ready.</small>{copyError && <small className="store-preview-copy-error" role="alert">Your browser blocked clipboard access. Copy the URL above manually.</small>}</div><button className="btn btn-ghost" type="button" onClick={() => void copyUrl()}><IconCopy /> {copied ? "Copied" : "Copy URL"}</button></div>
    <div className="store-preview-browser card"><div className="store-preview-browser-bar"><i /><i /><i /><span>{publicUrl.replace("https://", "")}</span><StatusBadge status={store.lifecycleStatus} /></div><section className="store-preview-hero"><div className="store-preview-brand">{store.logoUrl ? <img src={store.logoUrl} alt={`${store.name} logo`} /> : <span><IconStore /></span>}<div><span className="dashboard-eyebrow">BEEVO storefront</span><h2>{store.name}</h2><p>{settings.tagline || store.description || `Welcome to ${store.name}.`}</p></div></div>{settings.showAnnouncement && settings.announcement && <div className="store-preview-announcement">{settings.announcement}</div>}</section><section className="store-preview-catalogue"><div className="store-preview-catalogue-heading"><div><span className="dashboard-eyebrow">Saved catalogue</span><h2>Available products</h2></div><span>{products.filter((product) => product.publication_status === "published" && product.available).length} available</span></div>{products.length ? <div className="store-preview-product-grid">{products.map((product) => <article className="store-preview-product" key={product.id}><div className="store-preview-product-media">{product.imageUrl ? <img src={product.imageUrl} alt={`${product.name} product image`} /> : <IconPackage />}</div><div><span>{product.categoryName || product.product_type}</span><h3>{product.name}</h3><p>{product.description || "No product description saved."}</p><strong>{formatINR(product.base_price_paise)}</strong><small><StatusBadge status={product.publication_status} /> {product.available ? "Available" : "Unavailable"}</small></div></article>)}</div> : <div className="store-preview-empty"><IconPackage /><h3>No products saved yet</h3><p>Add products in your catalogue to see them here.</p><Link className="btn btn-dark" href="/dashboard/products/new/">Add a product</Link></div>}</section><footer className="store-preview-footer"><span>{store.contactPhone || store.contactEmail || "Seller contact details appear here"}</span><span><IconShield /> Server-backed preview</span></footer></div>
    <p className="dashboard-truth-note"><IconCheck /> This preview is generated from saved store data. Unpublished products remain visible only to you here; the public storefront continues to use its existing eligibility checks.</p>
  </div>;
}
