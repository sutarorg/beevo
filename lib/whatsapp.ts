import { formatINR } from "@/lib/format";

export type WhatsAppOrderItem = {
  productName: string;
  variantSku?: string | null;
  optionValues?: Array<{ name?: string; value?: string }>;
  quantity: number;
  lineTotalPaise: number;
};

export type WhatsAppOrderSnapshot = {
  storeName: string;
  publicReference: string;
  customerName?: string | null;
  totalPaise: number;
  items: WhatsAppOrderItem[];
  whatsappPhone: string;
};

/**
 * The customer-controlled handoff is deliberately phrased as a request. It
 * never says the order was sent, delivered, read or confirmed.
 */
export function buildWhatsAppMessage(order: Omit<WhatsAppOrderSnapshot, "whatsappPhone">) {
  const itemLines = order.items.map((item) => {
    const options = (item.optionValues ?? []).map((option) => option.value).filter(Boolean).join(", ");
    const variant = item.variantSku ? ` (${item.variantSku})` : options ? ` (${options})` : "";
    return `${item.quantity} × ${item.productName}${variant} — ${formatINR(item.lineTotalPaise)}`;
  }).join("\n");
  return [
    `Hello, I would like to place an order with ${order.storeName}.`,
    order.customerName ? `My name is ${order.customerName}.` : "",
    "",
    `Order reference: ${order.publicReference}`,
    itemLines || "Items unavailable",
    "",
    `Total: ${formatINR(order.totalPaise)}`,
    "",
    "Please confirm availability and next steps. Opening WhatsApp does not confirm this order.",
  ].filter((line, index) => !(line === "" && index > 0 && index === 1)).join("\n");
}

export function normaliseWhatsAppPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  const indianDigits = digits.length === 10 && /^[6-9]\d{9}$/.test(digits) ? `91${digits}` : digits;
  if (!/^91[6-9]\d{9}$/.test(indianDigits)) throw new Error("Seller WhatsApp number is invalid");
  return indianDigits;
}

export function buildWhatsAppUrl(order: WhatsAppOrderSnapshot, message = buildWhatsAppMessage(order)) {
  return `https://wa.me/${normaliseWhatsAppPhone(order.whatsappPhone)}?text=${encodeURIComponent(message)}`;
}
