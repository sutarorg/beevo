import { InputError, cleanText, rupeesToPaise, slugifyStoreName } from "@/lib/validation";
import { MAX_PRODUCT_PRICE_PAISE, MAX_STOCK, MAX_VARIANTS, OPTION_FIELD_TYPES, PRODUCT_TYPES, type AttributeInput, type OptionInput, type ProductType } from "@/lib/products";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function optionalUuid(value: unknown, field: string) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !UUID_RE.test(value)) throw new InputError(`Invalid ${field}`, field);
  return value;
}

export function validateProductType(value: unknown): ProductType {
  if (typeof value !== "string" || !PRODUCT_TYPES.includes(value as ProductType)) throw new InputError("Choose a valid product type", "productType");
  return value as ProductType;
}

export function validateProductSlug(value: unknown, fallbackName?: string) {
  const source = typeof value === "string" && value.trim() ? value : fallbackName ? slugifyStoreName(fallbackName) : "";
  const slug = source.toLowerCase().trim();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) throw new InputError("Use lowercase letters, numbers and single hyphens for the product URL", "slug");
  return slug;
}

export function validatePricePaise(value: unknown, field = "Price") {
  const paise = typeof value === "number" && Number.isInteger(value) ? value : rupeesToPaise(value);
  if (!Number.isSafeInteger(paise) || paise < 0 || paise > MAX_PRODUCT_PRICE_PAISE) throw new InputError(`${field} must be between ₹0 and the allowed maximum`, field);
  return paise;
}

export function optionalPricePaise(value: unknown, field = "Compare-at price") {
  if (value === undefined || value === null || value === "") return null;
  return validatePricePaise(value, field);
}

export function validateStock(value: unknown) {
  const stock = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(stock) || stock < 0 || stock > MAX_STOCK) throw new InputError("Stock must be a whole number from 0 to the maximum", "stock");
  return stock;
}

export function optionalSku(value: unknown) {
  if (value === undefined || value === null || value === "") return null;
  return cleanText(value, "SKU", 1, 100);
}

export function validateOptionName(value: unknown) {
  return cleanText(value, "Option name", 1, 80);
}

export function validateOptionValue(value: unknown) {
  return cleanText(value, "Option value", 1, 80);
}

export function validateOptions(input: unknown): OptionInput[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input) || input.length > 5) throw new InputError("Add up to five product options", "options");
  const names = new Set<string>();
  return input.map((raw) => {
    if (!raw || typeof raw !== "object") throw new InputError("Invalid option", "options");
    const row = raw as Record<string, unknown>;
    const name = validateOptionName(row.name);
    const normalizedName = name.toLocaleLowerCase();
    if (names.has(normalizedName)) throw new InputError("Option names must be unique", "options");
    names.add(normalizedName);
    if (!Array.isArray(row.values) || row.values.length < 1 || row.values.length > 30) throw new InputError("Each option needs 1–30 values", "options");
    const values = row.values.map(validateOptionValue);
    const seen = new Set<string>();
    for (const value of values) {
      const normalized = value.toLocaleLowerCase();
      if (seen.has(normalized)) throw new InputError("Option values must be unique", "options");
      seen.add(normalized);
    }
    return { name, values };
  });
}

export function validateAttributes(input: unknown): AttributeInput[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input) || input.length > 30) throw new InputError("Add up to 30 product attributes", "attributes");
  const seen = new Set<string>();
  return input.map((raw) => {
    if (!raw || typeof raw !== "object") throw new InputError("Invalid attribute", "attributes");
    const row = raw as Record<string, unknown>;
    const key = cleanText(row.key, "Attribute name", 1, 80);
    const value = cleanText(row.value, "Attribute value", 1, 1000);
    if (seen.has(key.toLocaleLowerCase())) throw new InputError("Attribute names must be unique", "attributes");
    seen.add(key.toLocaleLowerCase());
    return { key, value, isPublic: row.isPublic !== false };
  });
}

export function validateFieldType(value: unknown) {
  if (typeof value !== "string" || !OPTION_FIELD_TYPES.includes(value as (typeof OPTION_FIELD_TYPES)[number])) throw new InputError("Invalid customer input field type", "fieldType");
  return value;
}

export function validateMaxVariants(options: OptionInput[]) {
  const count = options.reduce((total, option) => total * option.values.length, 1);
  if (count > MAX_VARIANTS) throw new InputError(`Those options would create ${count} variants. Use no more than ${MAX_VARIANTS}`, "options");
  return count;
}

export function validateStorefrontTemplate(value: unknown) {
  if (value === undefined || value === null || value === "") return "standard" as const;
  if (typeof value !== "string" || !["standard", "gallery", "minimal"].includes(value)) throw new InputError("Choose a valid storefront template", "storefrontTemplate");
  return value as "standard" | "gallery" | "minimal";
}

export function validateCtaAction(value: unknown) {
  if (value === undefined || value === null || value === "") return "add_to_cart" as const;
  if (typeof value !== "string" || !["add_to_cart", "whatsapp"].includes(value)) throw new InputError("Choose a valid product CTA", "ctaAction");
  return value as "add_to_cart" | "whatsapp";
}

export function validateSizeChart(value: unknown) {
  if (value === undefined || value === null || value === "") return null;
  if (!Array.isArray(value) || value.length > 50) throw new InputError("Size chart must contain up to 50 rows", "sizeChart");
  return value.map((raw, index) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new InputError(`Size chart row ${index + 1} is invalid`, "sizeChart");
    const row = raw as Record<string, unknown>;
    const label = cleanText(row.label, "Size label", 1, 40);
    const measurements = row.measurements;
    if (!measurements || typeof measurements !== "object" || Array.isArray(measurements)) throw new InputError(`Size chart row ${index + 1} needs measurements`, "sizeChart");
    const safeMeasurements: Record<string, string> = {};
    for (const [key, measurement] of Object.entries(measurements as Record<string, unknown>)) {
      if (!/^[a-zA-Z0-9 _-]{1,40}$/.test(key) || typeof measurement !== "string" || measurement.trim().length > 40) throw new InputError("Size chart measurements are invalid", "sizeChart");
      safeMeasurements[key.trim()] = measurement.trim();
    }
    if (!Object.keys(safeMeasurements).length) throw new InputError(`Size chart row ${index + 1} needs measurements`, "sizeChart");
    return { label, measurements: safeMeasurements };
  });
}
