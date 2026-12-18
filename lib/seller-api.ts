export type ApiError = { code?: string; message?: string; field?: string };

export class SellerApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly code?: string, public readonly field?: string) {
    super(message);
    this.name = "SellerApiError";
  }
}

/** Cookie-authenticated dashboard requests stay same-origin and never accept tenant IDs from UI state. */
export async function sellerFetch<T>(input: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(input, { ...init, headers, credentials: "same-origin", cache: "no-store" });
  const payload = await response.json().catch(() => ({} as Record<string, unknown>));
  if (!response.ok) {
    const error = payload && typeof payload === "object" && "error" in payload ? payload.error as ApiError : null;
    throw new SellerApiError(error?.message ?? "We could not complete that request.", response.status, error?.code, error?.field);
  }
  return payload as T;
}

export function money(paise: number | null | undefined) {
  const amount = Number(paise ?? 0);
  if (!Number.isInteger(amount)) return "—";
  return `₹${(amount / 100).toLocaleString("en-IN", { maximumFractionDigits: amount % 100 === 0 ? 0 : 2 })}`;
}

export function dateTime(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function dateOnly(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(date);
}

export function toDateTimeLocal(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function localDateToIso(value: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export type StoreSummary = { id: string; name: string; slug: string; lifecycle_status?: string; is_published?: boolean };
export type MeResponse = {
  user: { id: string; email: string | null; emailConfirmedAt: string | null };
  profile: { id: string; email: string; full_name: string | null; whatsapp_number: string | null; created_at: string; updated_at: string; avatar_url: string | null } | null;
  store: StoreSummary | null;
};

export type ProductImage = { id: string; signed_url?: string | null; storage_path?: string; original_filename?: string; mime_type?: string; media_type?: string; is_primary?: boolean; sort_order?: number; alt_text?: string | null };
export type ProductVariant = { id: string; sku?: string | null; price_paise: number; compare_at_price_paise?: number | null; stock: number; available?: boolean; is_active?: boolean; is_default?: boolean; option_value_ids?: string[] };
export type ProductOption = { id: string; name: string; sort_order?: number; values?: Array<{ id: string; value: string; sort_order?: number; is_active?: boolean }> };
export type Product = {
  id: string; name: string; slug: string; description?: string | null; product_type: "physical" | "digital" | "hybrid"; category_id?: string | null; category?: { id: string; name: string } | null;
  base_price_paise: number; compare_at_price_paise?: number | null; sku?: string | null; inventory_tracking: boolean; available: boolean; publication_status: "draft" | "published" | "archived";
  storefront_template?: string; cta_action?: string; size_chart?: unknown[] | null; images?: ProductImage[]; options?: ProductOption[]; variants?: ProductVariant[]; attributes?: Array<{ id: string; key: string; value: string; is_public?: boolean }>; input_fields?: Array<{ id: string; name: string; field_type: string; options?: string[]; is_required: boolean; is_active: boolean }>;
  updated_at?: string; created_at?: string;
};

export type OrderSummary = { id: string; reference: string; status: string; subtotalPaise: number; totalPaise: number; discountPaise: number; couponCode: string | null; fulfilmentType: string; customerName: string; customerPhone: string; customerEmail: string | null; createdAt: string; updatedAt: string };
export type OrderDetail = { id: string; store_id: string; public_reference: string; status: string; total_paise: number; subtotal_paise: number; discount_paise?: number | null; coupon_code_snapshot?: string | null; fulfilment_type: string; currency: string; customer_name_snapshot: string; customer_phone_snapshot: string; customer_email_snapshot: string | null; customer_notes_snapshot: string | null; delivery_address_snapshot: Record<string, unknown> | null; created_at: string; updated_at: string; confirmed_at: string | null };

export const statusLabel = (status: string) => status.charAt(0) + status.slice(1).toLowerCase();
export const publicStoreUrl = (slug: string) => `/store/${encodeURIComponent(slug)}/`;
export const publicProductUrl = (slug: string, productSlug: string) => `/store/${encodeURIComponent(slug)}/products/${encodeURIComponent(productSlug)}/`;

export function responseError(error: unknown) {
  return error instanceof SellerApiError ? error.message : error instanceof Error ? error.message : "Something went wrong. Try again.";
}
