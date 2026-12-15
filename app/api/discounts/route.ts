import { NextRequest } from "next/server";
import { getStoreContext } from "@/lib/server/store";
import { isSupabaseConfigError, jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { InputError } from "@/lib/validation";
import { validatePricePaise } from "@/lib/product-validation";

export const dynamic = "force-dynamic";

function contextError(context: Awaited<ReturnType<typeof getStoreContext>>, action: string) {
  if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
  if (context.errorCode === "email_not_verified") return jsonError(`Verify your email before ${action}.`, 403, "email_not_verified");
  if (context.errorCode === "subscription_required") return jsonError("An active subscription is required for this workspace.", 402, "subscription_required");
  if (context.errorCode === "subscription_read_failed") return jsonError("We could not verify your subscription access.", 503, "subscription_read_failed");
  if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed");
  if (!context.store) return jsonError(`Create your store before ${action}.`, 404, context.errorCode ?? "store_missing");
  return null;
}

function code(value: unknown) {
  if (typeof value !== "string") throw new InputError("Discount code is required", "code");
  const normalized = value.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(normalized)) throw new InputError("Use 3–40 letters, numbers, underscores or hyphens", "code");
  return normalized;
}

function integer(value: unknown, field: string, min: number, max: number, optional = false) {
  if ((value === undefined || value === null || value === "") && optional) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) throw new InputError(`${field} must be a whole number between ${min} and ${max}`, field);
  return parsed;
}

function dateValue(value: unknown, field: string) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) throw new InputError(`${field} must be a valid date`, field);
  return new Date(value).toISOString();
}

function mapCoupon(row: Record<string, unknown>) {
  return {
    id: row.id,
    code: row.code,
    discountType: row.discount_type,
    discountValue: row.discount_value,
    minimumSubtotalPaise: row.minimum_subtotal_paise,
    maxRedemptions: row.max_redemptions,
    redemptionCount: row.redemption_count,
    startsAt: row.starts_at,
    expiresAt: row.expires_at,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function GET() {
  try {
    const context = await getStoreContext({ requireActive: true });
    const failure = contextError(context, "manage discounts");
    if (failure) return failure;
    const { data, error } = await context.supabase.from("store_coupons").select("*").eq("store_id", context.store!.id).order("created_at", { ascending: false });
    if (error) return jsonError("We could not load discounts.", 500, "discount_read_failed");
    return jsonOk({ discounts: (data ?? []).map((row) => mapCoupon(row as unknown as Record<string, unknown>)) });
  } catch (error) {
    if (isSupabaseConfigError(error)) return jsonError("Discounts are not configured on this environment yet.", 503, "discounts_not_configured");
    console.error("discount GET failed", error);
    return jsonError("We could not load discounts.", 500, "discount_read_failed");
  }
}

export async function POST(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const body = await request.json() as Record<string, unknown>;
    const context = await getStoreContext({ requireActive: true });
    const failure = contextError(context, "create discounts");
    if (failure) return failure;
    const discountCode = code(body.code);
    const discountType = body.discountType === "fixed" ? "fixed" : body.discountType === "percentage" ? "percentage" : null;
    if (!discountType) throw new InputError("Choose a percentage or fixed discount", "discountType");
    const discountValue = integer(body.discountValue, "Discount value", 1, discountType === "percentage" ? 100 : 2000000000);
    const minimumSubtotalPaise = body.minimumSubtotalPaise === undefined || body.minimumSubtotalPaise === "" ? 0 : validatePricePaise(body.minimumSubtotalPaise, "Minimum subtotal");
    const maxRedemptions = integer(body.maxRedemptions, "Maximum redemptions", 1, 1000000000, true);
    const startsAt = dateValue(body.startsAt, "Start date");
    const expiresAt = dateValue(body.expiresAt, "Expiry date");
    if (startsAt && expiresAt && Date.parse(expiresAt) <= Date.parse(startsAt)) throw new InputError("Expiry must be after the start date", "expiresAt");
    const { data, error } = await context.supabase.from("store_coupons").insert({
      store_id: context.store!.id,
      code: discountCode,
      discount_type: discountType,
      discount_value: discountValue,
      minimum_subtotal_paise: minimumSubtotalPaise,
      max_redemptions: maxRedemptions,
      starts_at: startsAt,
      expires_at: expiresAt,
      is_active: true,
    }).select("*").single();
    if (error) {
      if (error.code === "23505") return jsonError("That discount code already exists in your store.", 409, "discount_code_exists", "code");
      return jsonError("We could not create that discount.", 400, "discount_create_failed");
    }
    return jsonOk({ discount: mapCoupon(data as unknown as Record<string, unknown>) }, 201);
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof SyntaxError) return jsonError("Send a valid discount.", 400, "invalid_json");
    if (isSupabaseConfigError(error)) return jsonError("Discounts are not configured on this environment yet.", 503, "discounts_not_configured");
    console.error("discount POST failed", error);
    return jsonError("We could not create that discount.", 500, "discount_create_failed");
  }
}
