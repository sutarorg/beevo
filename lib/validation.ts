import { PLANS } from "@/lib/site";

export class InputError extends Error {
  constructor(message: string, public readonly field?: string) {
    super(message);
    this.name = "InputError";
  }
}

export const RESERVED_SLUGS = new Set([
  "about", "acceptable-use", "api", "auth", "blog", "contact", "dashboard",
  "features", "forgot-password", "how-it-works", "login", "onboarding",
  "pricing", "privacy", "refund-policy", "reset-password", "robots", "s",
  "signup", "store", "terms", "use-cases", "verify-email",
]);

export function cleanText(value: unknown, field: string, min: number, max: number, required = true) {
  if (typeof value !== "string") {
    if (!required && (value === undefined || value === null || value === "")) return "";
    throw new InputError(`${field} is required`, field);
  }
  const clean = value.trim();
  if (!required && clean === "") return "";
  if (clean.length < min || clean.length > max) {
    throw new InputError(`${field} must be between ${min} and ${max} characters`, field);
  }
  return clean;
}

export function validateEmail(value: unknown) {
  const email = cleanText(value, "Email", 3, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InputError("Enter a valid email address", "email");
  return email;
}

export function validatePassword(value: unknown) {
  if (typeof value !== "string" || value.length < 8 || value.length > 72) {
    throw new InputError("Password must be 8–72 characters", "password");
  }
  return value;
}

/** Normalise Indian seller numbers before they reach the database. */
export function normalizeIndianPhone(value: unknown, field = "WhatsApp number") {
  const raw = cleanText(value, field, 10, 18).replace(/[\s()-]/g, "");
  const digits = raw.startsWith("+91") ? raw.slice(3) : raw.startsWith("91") && raw.length === 12 ? raw.slice(2) : raw.startsWith("0") ? raw.slice(1) : raw;
  if (!/^[6-9]\d{9}$/.test(digits)) throw new InputError(`${field} must be a valid Indian mobile number`, field);
  return `+91${digits}`;
}

export function slugifyStoreName(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

export function validateStoreSlug(value: unknown) {
  const slug = cleanText(value, "Store URL", 3, 60).toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new InputError("Store URL can use lowercase letters, numbers and single hyphens", "slug");
  }
  if (RESERVED_SLUGS.has(slug)) throw new InputError("That store URL is reserved. Choose another one", "slug");
  return slug;
}

export function validateCategory(value: unknown) {
  return cleanText(value, "Business category", 2, 80);
}

export function validatePlanId(value: unknown) {
  if (typeof value !== "string" || !PLANS.some((plan) => plan.id === value)) {
    throw new InputError("Select a valid BEEVO plan", "plan");
  }
  return value;
}

export function rupeesToPaise(value: unknown) {
  const raw = typeof value === "number" ? String(value) : typeof value === "string" ? value.trim() : "";
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(raw)) throw new InputError("Enter a valid product price", "productPrice");
  const [rupees, decimals = ""] = raw.split(".");
  const paise = Number(rupees) * 100 + Number((decimals + "00").slice(0, 2));
  if (!Number.isSafeInteger(paise) || paise < 0 || paise > 2_000_000_000) throw new InputError("Enter a valid product price", "productPrice");
  return paise;
}

export type FirstProduct = { product_type: "physical" | "digital" | "hybrid"; name: string; description: string; price_paise: number };

export function validateFirstProduct(input: unknown, optional = true): FirstProduct | null {
  if (input === undefined || input === null || input === "") {
    if (optional) return null;
    throw new InputError("Add a product or choose to skip", "productName");
  }
  if (!input || typeof input !== "object") throw new InputError("Invalid product details", "productName");
  const data = input as Record<string, unknown>;
  const name = cleanText(data.name, "Product name", 2, 120);
  const description = cleanText(data.description, "Product description", 0, 1000, false);
  const productType = data.product_type === "digital" ? "digital" : data.product_type === "hybrid" ? "hybrid" : data.product_type === "physical" ? "physical" : null;
  if (!productType) throw new InputError("Choose a product type", "productType");
  return { product_type: productType, name, description, price_paise: rupeesToPaise(data.price) };
}

export function safeNextPath(value: unknown, fallback = "/onboarding/") {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  return value;
}
