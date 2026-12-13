import { InputError, cleanText, normalizeIndianPhone, validateEmail } from "@/lib/validation";
import { optionalUuid } from "@/lib/product-validation";

export type CheckoutItemInput = {
  productId: string;
  variantId: string;
  quantity: number;
  optionValueIds: string[];
  customInputs: Record<string, string>;
};

export type DeliveryAddress = {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  landmark?: string;
};

export type GuestCustomerInput = {
  name: string;
  whatsappNumber: string;
  email?: string;
  notes?: string;
  deliveryAddress?: DeliveryAddress | null;
};

const MAX_CART_LINES = 50;
const MAX_QUANTITY = 1000;
const UUID_FIELD_NAMES = new Set(["productId", "variantId"]);

export function validateCheckoutItem(value: unknown): CheckoutItemInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new InputError("Invalid cart item", "items");
  const row = value as Record<string, unknown>;
  const productId = optionalUuid(row.productId, "productId");
  const variantId = optionalUuid(row.variantId, "variantId");
  if (!productId || !variantId) throw new InputError("Choose a valid product variant", "items");
  const quantity = typeof row.quantity === "number" ? row.quantity : Number(row.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) throw new InputError("Quantity must be between 1 and 1,000", "quantity");

  const optionValueIdsRaw = row.optionValueIds === undefined ? [] : row.optionValueIds;
  if (!Array.isArray(optionValueIdsRaw) || optionValueIdsRaw.length > 5) throw new InputError("Choose valid product options", "optionValueIds");
  const optionValueIds = optionValueIdsRaw.map((id) => {
    const checked = optionalUuid(id, "optionValueIds");
    if (!checked) throw new InputError("Choose valid product options", "optionValueIds");
    return checked;
  });
  if (new Set(optionValueIds).size !== optionValueIds.length) throw new InputError("Choose each product option only once", "optionValueIds");

  const customInputsRaw = row.customInputs === undefined ? {} : row.customInputs;
  if (!customInputsRaw || typeof customInputsRaw !== "object" || Array.isArray(customInputsRaw)) throw new InputError("Invalid custom product inputs", "customInputs");
  const customInputs: Record<string, string> = {};
  for (const [key, raw] of Object.entries(customInputsRaw as Record<string, unknown>)) {
    const cleanKey = cleanText(key, "Custom input name", 1, 80);
    if (typeof raw !== "string") throw new InputError(`Enter a valid value for ${cleanKey}`, "customInputs");
    const cleanValue = raw.trim();
    if (cleanValue.length > 1000) throw new InputError(`The ${cleanKey} value is too long`, "customInputs");
    customInputs[cleanKey] = cleanValue;
  }
  return { productId, variantId, quantity, optionValueIds, customInputs };
}

export function validateCheckoutItems(value: unknown): CheckoutItemInput[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_CART_LINES) throw new InputError("Add at least one item and no more than 50 items", "items");
  return value.map(validateCheckoutItem);
}

export function validateDeliveryAddress(value: unknown, required = false): DeliveryAddress | null {
  if (value === undefined || value === null || value === "") {
    if (required) throw new InputError("A delivery address is required for physical products", "deliveryAddress");
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new InputError("Enter a valid delivery address", "deliveryAddress");
  const row = value as Record<string, unknown>;
  const line1 = cleanText(row.line1, "Address line 1", 3, 200);
  const city = cleanText(row.city, "City", 2, 80);
  const state = cleanText(row.state, "State", 2, 80);
  const postalCode = cleanText(row.postalCode, "PIN code", 6, 6);
  if (!/^\d{6}$/.test(postalCode)) throw new InputError("PIN code must be 6 digits", "postalCode");
  const line2 = row.line2 === undefined || row.line2 === "" ? undefined : cleanText(row.line2, "Address line 2", 1, 200);
  const landmark = row.landmark === undefined || row.landmark === "" ? undefined : cleanText(row.landmark, "Landmark", 1, 120);
  return { line1, ...(line2 ? { line2 } : {}), city, state, postalCode, ...(landmark ? { landmark } : {}) };
}

export function validateGuestCustomer(value: unknown): GuestCustomerInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new InputError("Customer details are required", "customer");
  const row = value as Record<string, unknown>;
  const name = cleanText(row.name, "Name", 2, 120);
  const whatsappNumber = normalizeIndianPhone(row.whatsappNumber, "WhatsApp number");
  let email: string | undefined;
  if (row.email !== undefined && row.email !== null && String(row.email).trim() !== "") email = validateEmail(row.email);
  const notes = row.notes === undefined || row.notes === "" ? undefined : cleanText(row.notes, "Notes", 1, 1000, false);
  const deliveryAddress = validateDeliveryAddress(row.deliveryAddress, false);
  return { name, whatsappNumber, ...(email ? { email } : {}), ...(notes ? { notes } : {}), ...(deliveryAddress ? { deliveryAddress } : {}) };
}

export function validateIdempotencyKey(value: unknown) {
  if (typeof value !== "string" || value.length < 16 || value.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(value)) {
    throw new InputError("Checkout request key is invalid", "idempotencyKey");
  }
  return value;
}

export function validateAnalyticsVisitorKey(value: unknown) {
  if (typeof value !== "string" || !/^[a-f0-9]{16,64}$/.test(value)) throw new InputError("Invalid analytics visitor key", "visitorKey");
  return value;
}

export const CHECKOUT_MAX_QUANTITY = MAX_QUANTITY;
export const CHECKOUT_MAX_CART_LINES = MAX_CART_LINES;

// Kept as a small exported assertion for route tests and reviewers: only these
// two browser identifiers are accepted as catalogue references.
export function isCatalogueReferenceField(value: string) {
  return UUID_FIELD_NAMES.has(value);
}
