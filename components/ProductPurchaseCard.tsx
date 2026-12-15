"use client";

import { useMemo, useState } from "react";
import { IconCheck, IconMessage, IconMinus, IconPlus, IconShoppingBag } from "@/components/Icons";
import { useStoreCart } from "@/components/StorefrontCart";
import { formatINR } from "@/lib/format";

type Option = { id: string; name: string; values: Array<{ id: string; value: string }> };
type Variant = { id: string; sku?: string | null; price_paise: number; compare_at_price_paise?: number | null; stock?: number; option_value_ids: string[] };
type InputField = { id: string; name: string; field_type: "text" | "textarea" | "number" | "select"; options: string[]; is_required: boolean };

type Props = {
  slug: string;
  product: { id: string; slug: string; name: string; product_type: "physical" | "digital" | "hybrid"; inventory_tracking: boolean };
  options: Option[];
  variants: Variant[];
  inputFields: InputField[];
  ctaAction?: "add_to_cart" | "whatsapp";
  whatsappNumber?: string;
};

export default function ProductPurchaseCard({ slug, product, options, variants, inputFields, ctaAction = "add_to_cart", whatsappNumber = "" }: Props) {
  const { addItem } = useStoreCart();
  const firstValues = Object.fromEntries(options.map((option) => [option.id, option.values[0]?.id ?? ""]));
  const [selected, setSelected] = useState<Record<string, string>>(firstValues);
  const [quantity, setQuantity] = useState(1);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [added, setAdded] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const selectedIds = options.map((option) => selected[option.id]).filter(Boolean);
  const variant = useMemo(() => variants.find((candidate) => candidate.option_value_ids.length === selectedIds.length && candidate.option_value_ids.every((id) => selectedIds.includes(id))) ?? null, [selectedIds, variants]);
  const variantLabel = options.map((option) => { const value = option.values.find((candidate) => candidate.id === selected[option.id]); return value ? `${option.name}: ${value.value}` : null; }).filter(Boolean).join(" · ");

  function addToCart() {
    setMessage(null);
    if (!variant) { setMessage("Choose one value for each option."); return; }
    for (const field of inputFields) if (field.is_required && !inputs[field.name]?.trim()) { setMessage(`${field.name} is required.`); return; }
    addItem({
      productId: product.id,
      variantId: variant.id,
      productSlug: product.slug,
      productName: product.name,
      productType: product.product_type,
      variantLabel,
      optionValueIds: selectedIds,
      customInputs: inputs,
      quantity,
      displayUnitPricePaise: variant.price_paise,
    });
    setAdded(true);
  }

  function askOnWhatsApp() {
    setMessage(null);
    if (!variant) { setMessage("Choose one value for each option."); return; }
    for (const field of inputFields) if (field.is_required && !inputs[field.name]?.trim()) { setMessage(`${field.name} is required.`); return; }
    const details = [variantLabel, `${quantity} item${quantity === 1 ? "" : "s"}`, ...Object.entries(inputs).filter(([, value]) => value.trim()).map(([key, value]) => `${key}: ${value}`)].filter(Boolean).join(" · ");
    const text = `Hi, I would like to ask about ${product.name}${details ? ` (${details})` : ""}.`;
    if (!whatsappNumber) { setMessage("The seller has not configured WhatsApp yet."); return; }
    window.open(`https://wa.me/${whatsappNumber.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }

  return <div className="card purchase-card"><div className="purchase-price"><strong>{variant ? formatINR(variant.price_paise) : "Price unavailable"}</strong>{variant?.compare_at_price_paise && variant.compare_at_price_paise > variant.price_paise && <del>{formatINR(variant.compare_at_price_paise)}</del>}</div>{options.length > 0 && <div className="purchase-options">{options.map((option) => <label key={option.id}>{option.name}<select value={selected[option.id] ?? ""} onChange={(event) => setSelected((current) => ({ ...current, [option.id]: event.target.value }))}>{option.values.map((value) => <option key={value.id} value={value.id}>{value.value}</option>)}</select></label>)}</div>}{inputFields.length > 0 && <div className="purchase-inputs"><span className="product-category">A few details for the seller</span>{inputFields.map((field) => <label key={field.id}>{field.name}{field.field_type === "textarea" ? <textarea value={inputs[field.name] ?? ""} onChange={(event) => setInputs((current) => ({ ...current, [field.name]: event.target.value }))} maxLength={1000} /> : field.field_type === "select" ? <select value={inputs[field.name] ?? ""} onChange={(event) => setInputs((current) => ({ ...current, [field.name]: event.target.value }))}><option value="">Choose an option</option>{field.options.map((value) => <option key={value} value={value}>{value}</option>)}</select> : <input type={field.field_type === "number" ? "number" : "text"} value={inputs[field.name] ?? ""} onChange={(event) => setInputs((current) => ({ ...current, [field.name]: event.target.value }))} maxLength={1000} />}</label>)}</div>}<div className="purchase-actions"><div className="quantity-control"><button type="button" onClick={() => setQuantity((current) => Math.max(1, current - 1))} aria-label="Decrease quantity"><IconMinus /></button><span>{quantity}</span><button type="button" onClick={() => setQuantity((current) => Math.min(1000, current + 1))} aria-label="Increase quantity"><IconPlus /></button></div><button className="btn btn-dark" type="button" onClick={ctaAction === "whatsapp" ? askOnWhatsApp : addToCart}>{ctaAction === "whatsapp" ? <IconMessage /> : <IconShoppingBag />} {ctaAction === "whatsapp" ? "Ask on WhatsApp" : "Add to cart"}</button></div>{message && <p className="form-message error" role="alert">{message}</p>}{added && <p className="purchase-added" role="status"><IconCheck /> Added to your cart. <a href={`/store/${slug}/cart/`}>View cart</a></p>}<small className="purchase-note">{ctaAction === "whatsapp" ? "Your message opens WhatsApp; the seller confirms availability and price there." : "Availability and price are checked again before an order is created. No stock is reserved by adding to cart."}</small></div>;
}
