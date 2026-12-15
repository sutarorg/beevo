"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { IconArchive, IconArrowRight, IconCheck, IconFilter, IconImage, IconPackage, IconPlus, IconSearch, IconTag, IconX, IconZap } from "@/components/Icons";

type ProductImage = { id: string; signed_url?: string | null; is_primary?: boolean; original_filename?: string | null };
type Product = { id: string; name: string; slug: string; product_type: string; publication_status: string; base_price_paise: number; available: boolean; updated_at?: string; variants?: unknown[]; images?: ProductImage[]; category?: { name?: string } | null };
function money(paise: number) { return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`; }
const PAGE_SIZE = 12;

export default function ProductManager() {
  const [products, setProducts] = useState<Product[]>([]);
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("recent");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  async function load() {
    setLoading(true); setMessage(null);
    try {
      const response = await fetch("/api/products/", { credentials: "same-origin" });
      const productsData = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(productsData.error?.message ?? "Could not load products");
      setProducts(productsData.products ?? []); setSelected([]);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not load products"); } finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => { setPage(1); }, [filter, search, sort]);
  async function changePublication(product: Product, status: string) {
    setMessage(null);
    const response = await fetch(`/api/products/${product.id}/publication/`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ status }) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) setMessage(data.error?.message ?? "Could not update publication."); else await load();
  }
  async function bulkChange(status: string) {
    if (!selected.length) return;
    setSaving(true); setMessage(null);
    const failures: string[] = [];
    for (const id of selected) {
      const response = await fetch(`/api/products/${id}/publication/`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ status }) });
      if (!response.ok) failures.push(id);
    }
    setSaving(false); await load(); if (failures.length) setMessage(`${failures.length} product${failures.length === 1 ? "" : "s"} could not be updated.`);
  }
  const visible = useMemo(() => products.filter((product) => (filter === "all" || product.publication_status === filter) && product.name.toLowerCase().includes(search.toLowerCase())).sort((a, b) => sort === "name" ? a.name.localeCompare(b.name) : sort === "price-high" ? b.base_price_paise - a.base_price_paise : sort === "price-low" ? a.base_price_paise - b.base_price_paise : new Date(b.updated_at ?? 0).getTime() - new Date(a.updated_at ?? 0).getTime()), [products, filter, search, sort]);
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const pageProducts = visible.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pageSelected = pageProducts.length > 0 && pageProducts.every((product) => selected.includes(product.id));
  function selectPage() { setSelected((current) => pageSelected ? current.filter((id) => !pageProducts.some((product) => product.id === id)) : [...new Set([...current, ...pageProducts.map((product) => product.id)])]); }
  return <div className="product-workspace">
    <div className="workspace-head"><div><span className="eyebrow"><IconZap /> Catalogue operations</span><h1 className="h-lg" style={{ marginTop: 14 }}>Products</h1><p className="lead">A working catalogue for real products, private media, variants and publish control.</p></div><div className="workspace-actions"><Link className="btn btn-lime" href="/dashboard/products/new/"><IconPlus /> Add product</Link><Link className="btn btn-ghost" href="/dashboard/categories/"><IconTag /> Categories</Link></div></div>
    {message && <div className="form-message error" role="alert">{message}</div>}
    <div className="catalogue-summary"><div><strong>{products.length}</strong><span>Total products</span></div><div><strong>{products.filter((product) => product.publication_status === "published").length}</strong><span>Published</span></div><div><strong>{products.filter((product) => product.publication_status === "draft").length}</strong><span>Drafts</span></div><div><strong>{products.filter((product) => product.images?.some((image) => image.is_primary)).length}</strong><span>With primary image</span></div></div>
    <div className="catalogue-toolbar"><label className="search-field"><IconSearch /><span className="sr-only">Search products</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or URL slug" /></label><div className="catalogue-toolbar-controls"><div className="filter-tabs" role="tablist" aria-label="Filter products">{["all", "draft", "published", "archived"].map((value) => <button key={value} type="button" className={filter === value ? "active" : ""} onClick={() => setFilter(value)} aria-selected={filter === value}>{value}</button>)}</div><label className="catalogue-select"><IconFilter /><span className="sr-only">Sort products</span><select value={sort} onChange={(event) => setSort(event.target.value)}><option value="recent">Recently updated</option><option value="name">Name A–Z</option><option value="price-high">Price high to low</option><option value="price-low">Price low to high</option></select></label></div></div>
    {selected.length > 0 && <div className="bulk-toolbar"><span><strong>{selected.length}</strong> selected</span><button className="btn btn-dark" type="button" disabled={saving} onClick={() => bulkChange("published")}>{saving ? "Updating…" : "Publish selected"}</button><button className="btn btn-ghost" type="button" disabled={saving} onClick={() => bulkChange("draft")}>Move to drafts</button><button className="icon-button" type="button" onClick={() => setSelected([])} aria-label="Clear selection"><IconX /></button></div>}
    {loading ? <div className="workspace-empty">Loading catalogue…</div> : visible.length === 0 ? <div className="workspace-empty card"><span className="feat-icon"><IconPackage /></span><h2 className="h-md">{products.length ? "No products match those filters." : "Your catalogue starts here."}</h2><p className="lead">{products.length ? "Try a different status, search or sort order." : "Add a product with a price, then build the variants your customers can buy."}</p>{!products.length && <Link className="btn btn-dark" href="/dashboard/products/new/">Add your first product <IconArrowRight /></Link>}</div> : <>
      <div className="catalogue-table-wrap"><table className="catalogue-table"><thead><tr><th><input type="checkbox" aria-label="Select visible products" checked={pageSelected} onChange={selectPage} /></th><th>Product</th><th>Price</th><th>Status</th><th>Inventory graph</th><th /></tr></thead><tbody>{pageProducts.map((product) => { const primary = product.images?.find((image) => image.is_primary) ?? product.images?.[0]; return <tr key={product.id}><td><input type="checkbox" aria-label={`Select ${product.name}`} checked={selected.includes(product.id)} onChange={() => setSelected((current) => current.includes(product.id) ? current.filter((id) => id !== product.id) : [...current, product.id])} /></td><td><div className="catalogue-product-cell">{primary?.signed_url ? <img src={primary.signed_url} alt="" /> : <span className="catalogue-image-fallback"><IconImage /></span>}<span><strong>{product.name}</strong><small>{product.category?.name ?? "Uncategorised"} · /{product.slug}</small></span></div></td><td><strong>{money(product.base_price_paise)}</strong><small>{product.product_type}</small></td><td><span className={`status status-${product.publication_status}`}>{product.publication_status}</span><small>{product.available ? "Available" : "Unavailable"}</small></td><td><span>{product.variants?.length ?? 0} variant{product.variants?.length === 1 ? "" : "s"}</span><small>{product.images?.length ?? 0} private image{product.images?.length === 1 ? "" : "s"}</small></td><td><div className="catalogue-row-actions"><Link className="read-more" href={`/dashboard/products/${product.id}/`}>Edit <IconArrowRight /></Link>{product.publication_status === "published" ? <button className="text-button" type="button" onClick={() => changePublication(product, "draft")}>Unpublish</button> : product.publication_status !== "archived" ? <button className="text-button" type="button" onClick={() => changePublication(product, "published")}>Publish</button> : <button className="text-button" type="button" onClick={() => changePublication(product, "draft")}>Restore</button>}</div></td></tr>; })}</tbody></table></div>
      <div className="catalogue-pagination"><span>Showing {((page - 1) * PAGE_SIZE) + 1}–{Math.min(page * PAGE_SIZE, visible.length)} of {visible.length}</span><div><button className="btn btn-ghost" type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button><strong>Page {page} of {pageCount}</strong><button className="btn btn-ghost" type="button" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)}>Next</button></div></div>
    </>}
    <p className="workspace-note"><IconArchive /> Archive instead of delete when a product has history. Order snapshots preserve past records; signed media URLs remain private and short-lived.</p>
  </div>;
}
