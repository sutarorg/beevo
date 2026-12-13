import { describe, expect, it } from "vitest";
import { buildWhatsAppMessage, buildWhatsAppUrl } from "@/lib/whatsapp";
import { validateCheckoutItems, validateDeliveryAddress, validateGuestCustomer, validateIdempotencyKey } from "@/lib/order-validation";
import { InputError } from "@/lib/validation";
import { lowestPublicPrice } from "@/lib/server/storefront";

const productId = "11111111-1111-4111-8111-111111111111";
const variantId = "22222222-2222-4222-8222-222222222222";

const item = { productId, variantId, quantity: 2, optionValueIds: [], customInputs: {} };

describe("Phase 4 guest checkout validation", () => {
  it("bounds quantities and accepts only UUID catalogue references", () => {
    expect(validateCheckoutItems([item])).toMatchObject([{ quantity: 2, productId, variantId }]);
    expect(() => validateCheckoutItems([{ ...item, quantity: 0 }])).toThrow(InputError);
    expect(() => validateCheckoutItems([{ ...item, quantity: 1001 }])).toThrow(/quantity/i);
    expect(() => validateCheckoutItems([{ ...item, productId: "seller-a" }])).toThrow(InputError);
  });

  it("normalises guest WhatsApp numbers and keeps delivery address conditional", () => {
    expect(validateGuestCustomer({ name: "Asha Rao", whatsappNumber: "09876543210" })).toMatchObject({ whatsappNumber: "+919876543210" });
    expect(() => validateGuestCustomer({ name: "Asha", whatsappNumber: "12345" })).toThrow(InputError);
    expect(validateDeliveryAddress({ line1: "12 Market Road", city: "Pune", state: "Maharashtra", postalCode: "411001" }, true)).toMatchObject({ postalCode: "411001" });
    expect(() => validateDeliveryAddress({ line1: "12", city: "Pune", state: "Maharashtra", postalCode: "41100" }, true)).toThrow(InputError);
  });

  it("requires a bounded idempotency key", () => {
    expect(validateIdempotencyKey("checkout-1234567890")).toBe("checkout-1234567890");
    expect(() => validateIdempotencyKey("short")).toThrow(InputError);
    expect(() => validateIdempotencyKey("checkout key with spaces")).toThrow(InputError);
  });

  it("uses sellable variant prices for public estimates", () => {
    expect(lowestPublicPrice({ base_price_paise: 0, variants: [{ price_paise: 12500 }] })).toBe(12500);
    expect(lowestPublicPrice({ base_price_paise: 9900, variants: [{ price_paise: 12500 }, { price_paise: 11000 }] })).toBe(11000);
  });
});

describe("truthful WhatsApp handoff", () => {
  const order = {
    storeName: "Asha Studio",
    publicReference: "BV-ABC123",
    customerName: "Asha Rao",
    totalPaise: 159900,
    whatsappPhone: "+919876543210",
    items: [{ productName: "Linen Tote", variantSku: "TOTE-NATURAL", quantity: 2, lineTotalPaise: 159900 }],
  };

  it("uses persisted-looking order references and does not claim confirmation or delivery", () => {
    const message = buildWhatsAppMessage(order);
    expect(message).toContain("BV-ABC123");
    expect(message).toContain("₹1,599");
    expect(message).toContain("Please confirm availability");
    expect(message.toLowerCase()).toContain("does not confirm");
    expect(message.toLowerCase()).not.toContain("delivered");
    expect(message.toLowerCase()).not.toContain("sent successfully");
  });

  it("encodes the customer-controlled wa.me URL", () => {
    const url = buildWhatsAppUrl(order);
    expect(url.startsWith("https://wa.me/919876543210?text=")).toBe(true);
    expect(url).toContain(encodeURIComponent("BV-ABC123"));
    expect(url).not.toContain(" ");
  });
});
