"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { IconArrowRight, IconBag, IconMinus, IconPlus, IconTrash } from "@/components/Icons";
import { formatINR } from "@/lib/format";

export type StoreCartItem = {
  productId: string;
  variantId: string;
  productSlug: string;
  productName: string;
  productType: "physical" | "digital" | "hybrid";
  variantLabel?: string;
  optionValueIds: string[];
  customInputs: Record<string, string>;
  quantity: number;
  /** Display hint only. The server re-reads the price before order creation. */
  displayUnitPricePaise: number;
};

type CartContextValue = {
  slug: string;
  items: StoreCartItem[];
  itemCount: number;
  addItem: (item: StoreCartItem) => void;
  updateQuantity: (key: string, quantity: number) => void;
  removeItem: (key: string) => void;
  clear: () => void;
  itemKey: (item: Pick<StoreCartItem, "productId" | "variantId" | "optionValueIds" | "customInputs">) => string;
};

const StoreCartContext = createContext<CartContextValue | null>(null);

function keyFor(item: Pick<StoreCartItem, "productId" | "variantId" | "optionValueIds" | "customInputs">) {
  return [item.productId, item.variantId, [...item.optionValueIds].sort().join(","), JSON.stringify(item.customInputs ?? {})].join("|");
}

function sanitiseStoredItem(value: unknown): StoreCartItem | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  if (typeof item.productId !== "string" || typeof item.variantId !== "string" || typeof item.productSlug !== "string" || typeof item.productName !== "string") return null;
  if (!['physical', 'digital', 'hybrid'].includes(String(item.productType))) return null;
  const quantity = Number(item.quantity);
  const price = Number(item.displayUnitPricePaise);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000 || !Number.isInteger(price) || price < 0) return null;
  const optionValueIds = Array.isArray(item.optionValueIds) ? item.optionValueIds.filter((id): id is string => typeof id === "string").slice(0, 5) : [];
  const customInputs: Record<string, string> = {};
  if (item.customInputs && typeof item.customInputs === "object" && !Array.isArray(item.customInputs)) {
    for (const [key, raw] of Object.entries(item.customInputs as Record<string, unknown>)) if (typeof raw === "string" && key.length <= 80 && raw.length <= 1000) customInputs[key] = raw;
  }
  return { productId: item.productId, variantId: item.variantId, productSlug: item.productSlug.slice(0, 80), productName: item.productName.slice(0, 160), productType: item.productType as StoreCartItem["productType"], variantLabel: typeof item.variantLabel === "string" ? item.variantLabel.slice(0, 300) : undefined, optionValueIds, customInputs, quantity, displayUnitPricePaise: price };
}

function getVisitorKey() {
  const existing = window.localStorage.getItem("beevo-anonymous-visitor");
  if (existing && /^[a-f0-9]{32}$/.test(existing)) return existing;
  const generated = Array.from(crypto.getRandomValues(new Uint8Array(16))).map((value) => value.toString(16).padStart(2, "0")).join("");
  window.localStorage.setItem("beevo-anonymous-visitor", generated);
  return generated;
}

export function sendStorefrontAnalytics(slug: string, eventType: string, productSlug?: string) {
  if (typeof window === "undefined") return;
  try {
    const visitorKey = getVisitorKey();
    void fetch(`/api/store/${encodeURIComponent(slug)}/analytics/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ eventType, visitorKey, ...(productSlug ? { productSlug } : {}) }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Analytics is optional and must never block browsing or checkout.
  }
}

export function StorefrontCartProvider({ slug, children }: { slug: string; children: React.ReactNode }) {
  const storageKey = `beevo-cart:${slug.toLowerCase()}`;
  const [items, setItems] = useState<StoreCartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(saved)) setItems(saved.map(sanitiseStoredItem).filter((item): item is StoreCartItem => item !== null));
    } catch {
      setItems([]);
    } finally {
      setHydrated(true);
    }
  }, [storageKey]);
  useEffect(() => {
    if (hydrated) window.localStorage.setItem(storageKey, JSON.stringify(items));
  }, [hydrated, items, storageKey]);

  const value = useMemo<CartContextValue>(() => {
    const addItem = (item: StoreCartItem) => {
      setItems((current) => {
        const key = keyFor(item);
        const existing = current.find((candidate) => keyFor(candidate) === key);
        if (existing) return current.map((candidate) => keyFor(candidate) === key ? { ...candidate, quantity: Math.min(1000, candidate.quantity + item.quantity) } : candidate);
        return [...current, { ...item, quantity: Math.min(1000, Math.max(1, item.quantity)) }];
      });
      sendStorefrontAnalytics(slug, "add_to_cart", item.productSlug);
    };
    const updateQuantity = (key: string, quantity: number) => setItems((current) => quantity < 1 ? current.filter((item) => keyFor(item) !== key) : current.map((item) => keyFor(item) === key ? { ...item, quantity: Math.min(1000, Math.floor(quantity)) } : item));
    const removeItem = (key: string) => setItems((current) => current.filter((item) => keyFor(item) !== key));
    return { slug, items, itemCount: items.reduce((total, item) => total + item.quantity, 0), addItem, updateQuantity, removeItem, clear: () => setItems([]), itemKey: keyFor };
  }, [items, slug]);
  return <StoreCartContext.Provider value={value}>{children}</StoreCartContext.Provider>;
}

export function useStoreCart() {
  const context = useContext(StoreCartContext);
  if (!context) throw new Error("useStoreCart must be used inside StorefrontCartProvider");
  return context;
}

export function StoreCartLink() {
  const { slug, itemCount } = useStoreCart();
  return <Link className="store-cart-link" href={`/store/${slug}/cart/`} aria-label={`Cart, ${itemCount} item${itemCount === 1 ? "" : "s"}`}><IconBag /><span>Cart</span>{itemCount > 0 && <b>{itemCount}</b>}</Link>;
}

export function StoreCartSummary({ checkoutHref }: { checkoutHref: string }) {
  const { slug, items, itemCount, itemKey, updateQuantity, removeItem } = useStoreCart();
  const displayTotal = items.reduce((total, item) => total + item.displayUnitPricePaise * item.quantity, 0);
  if (!items.length) return <div className="store-empty card"><IconBag /><h2 className="h-md">Your cart is empty.</h2><p className="lead">Choose a product from the catalogue to start an order.</p><Link className="btn btn-dark" href={`/store/${slug}/`}>Browse products <IconArrowRight /></Link></div>;
  return <div className="cart-layout"><div className="cart-lines">{items.map((item) => { const key = itemKey(item); return <article className="card cart-line" key={key}><div className="cart-line-copy"><span className="product-category">{item.productType}</span><h2>{item.productName}</h2>{item.variantLabel && <p>{item.variantLabel}</p>}<small>Price is checked again at checkout.</small></div><strong>{formatINR(item.displayUnitPricePaise * item.quantity)}</strong><div className="cart-line-actions"><div className="quantity-control"><button type="button" onClick={() => updateQuantity(key, item.quantity - 1)} aria-label={`Remove one ${item.productName}`}><IconMinus /></button><span>{item.quantity}</span><button type="button" onClick={() => updateQuantity(key, item.quantity + 1)} aria-label={`Add one ${item.productName}`}><IconPlus /></button></div><button className="icon-button danger" type="button" onClick={() => removeItem(key)} aria-label={`Remove ${item.productName}`}><IconTrash /></button></div></article>; })}</div><aside className="card cart-total"><span className="eyebrow">Order estimate</span><h2 className="h-md">{formatINR(displayTotal)}</h2><p>{itemCount} item{itemCount === 1 ? "" : "s"}. Final totals and availability are confirmed by BEEVO&apos;s server when you submit checkout.</p><Link className="btn btn-dark" href={checkoutHref}>Continue to checkout <IconArrowRight /></Link></aside></div>;
}
