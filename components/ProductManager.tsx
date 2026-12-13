"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { IconArchive, IconArrowRight, IconCheck, IconPackage, IconPlus, IconSearch, IconTag, IconZap } from "@/components/Icons";

type Product = { id: string; name: string; slug: string; product_type: string; publication_status: string; base_price_paise: number; available: boolean; variants?: unknown[]; images?: unknown[]; category?: { name?: string } | null };
type Category = { id: string; name: string; slug: string; publication_status: string; sort_order: number };

function money(paise: number) { return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`; }

export default function ProductManager() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  async function load() {
    setLoading(true);
    try {
      const [productsResponse, categoriesResponse] = await Promise.all([fetch("/api/products/", { credentials: "same-origin" }), fetch("/api/categories/", { credentials: "same-origin" })]);
      const productsData = await productsResponse.json().catch(() => ({})); const categoriesData = await categoriesResponse.json().catch(() => ({}));
      if (!productsResponse.ok) throw new Error(productsData.error?.message ?? "Could not load products");
      setProducts(productsData.products ?? []); setCategories(categoriesData.categories ?? []);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not load products"); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  async function changePublication(product: Product, status: string) {
    setMessage(null);
    const response = await fetch(`/api/products/${product.id}/publication/`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ status }) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) setMessage(data.error?.message ?? "Could not update publication."); else await load();
  }
  const visible = products.filter((product) => (filter === "all" || product.publication_status === filter) && product.name.toLowerCase().includes(search.toLowerCase()));
  return <div className="product-workspace">
    <div className="workspace-head"><div><span className="eyebrow"><IconZap /> Catalogue</span><h1 className="h-lg" style={{ marginTop: 14 }}>Your products</h1><p className="lead">Add products, build variants, upload real seller media and keep inventory current.</p></div><div className="workspace-actions"><Link className="btn btn-lime" href="/dashboard/products/new/"><IconPlus /> Add product</Link><Link className="btn btn-ghost" href="/dashboard/categories/"><IconTag /> Categories</Link></div></div>
    {message && <div className="form-message error" role="alert"><span>{message}</span></div>}
    <div className="workspace-toolbar"><label className="search-field"><IconSearch /><span className="sr-only">Search products</span><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products" /></label><div className="filter-tabs" role="tablist">{["all", "draft", "published", "archived"].map((value) => <button key={value} type="button" className={filter === value ? "active" : ""} onClick={() => setFilter(value)}>{value}</button>)}</div></div>
    {loading ? <div className="workspace-empty">Loading products…</div> : visible.length === 0 ? <div className="workspace-empty card"><span className="feat-icon"><IconPackage /></span><h2 className="h-md">{products.length ? "No products match that filter." : "Your catalogue starts here."}</h2><p className="lead">{products.length ? "Try a different status or search term." : "Add a product with a price, then generate the variants your customers can buy."}</p>{!products.length && <Link className="btn btn-dark" href="/dashboard/products/new/">Add your first product <IconArrowRight /></Link>}</div> : <div className="product-grid">{visible.map((product) => <article className="card product-card" key={product.id}><div className="product-card-top"><span className={`status status-${product.publication_status}`}>{product.publication_status}</span><span className="product-type">{product.product_type}</span></div><div className="product-placeholder"><IconPackage /></div><div className="product-card-body"><p className="product-category">{product.category?.name ?? "Uncategorised"}</p><h2>{product.name}</h2><p className="product-price">{money(product.base_price_paise)}</p><p className="product-meta">{product.variants?.length ?? 0} variants · {product.images?.length ?? 0} images</p><div className="product-card-actions"><Link className="read-more" href={`/dashboard/products/${product.id}/`}>Edit <IconArrowRight /></Link>{product.publication_status === "published" ? <button className="text-button" type="button" onClick={() => changePublication(product, "draft")}>Unpublish</button> : product.publication_status !== "archived" ? <button className="text-button" type="button" onClick={() => changePublication(product, "published")}>Publish</button> : <button className="text-button" type="button" onClick={() => changePublication(product, "draft")}>Restore</button>}</div></div></article>)}</div>}
    <p className="workspace-note"><IconArchive /> Archive instead of delete when a product has history. Product/order snapshots are designed to preserve past records.</p>
  </div>;
}
