import { NextRequest } from "next/server";
import { getStoreContext } from "@/lib/server/store";
import { isSupabaseConfigError, jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { InputError } from "@/lib/validation";
import { validatePricePaise } from "@/lib/product-validation";

type Props = { params: Promise<{ id: string }> };

function uuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function mapCoupon(row: Record<string, unknown>) {
  return { id: row.id, code: row.code, discountType: row.discount_type, discountValue: row.discount_value, minimumSubtotalPaise: row.minimum_subtotal_paise, maxRedemptions: row.max_redemptions, redemptionCount: row.redemption_count, startsAt: row.starts_at, expiresAt: row.expires_at, isActive: row.is_active, createdAt: row.created_at, updatedAt: row.updated_at };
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

async function contextFor(id: string) {
  const context = await getStoreContext({ requireActive: true });
  if (!context.user) return { context, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  if (context.errorCode === "email_not_verified") return { context, response: jsonError("Verify your email before managing discounts.", 403, "email_not_verified") };
  if (context.errorCode === "subscription_required") return { context, response: jsonError("An active subscription is required for this workspace.", 402, "subscription_required") };
  if (context.errorCode === "subscription_read_failed") return { context, response: jsonError("We could not verify your subscription access.", 503, "subscription_read_failed") };
  if (context.errorCode === "store_read_failed") return { context, response: jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed") };
  if (!context.store) return { context, response: jsonError("Create your store before managing discounts.", 404, context.errorCode ?? "store_missing") };
  if (!uuid(id)) return { context, response: jsonError("Discount not found.", 404, "discount_not_found") };
  const { data: discount, error } = await context.supabase.from("store_coupons").select("*").eq("id", id).eq("store_id", context.store.id).maybeSingle();
  if (error) return { context, response: jsonError("We could not load that discount.", 500, "discount_read_failed") };
  if (!discount) return { context, response: jsonError("Discount not found.", 404, "discount_not_found") };
  return { context, discount, response: null };
}

export async function PATCH(request: NextRequest, { params }: Props) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const { id } = await params;
    const result = await contextFor(id);
    if (result.response) return result.response;
    const body = await request.json() as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (body.isActive !== undefined) {
      if (typeof body.isActive !== "boolean") throw new InputError("Active state must be true or false", "isActive");
      updates.is_active = body.isActive;
    }
    if (body.expiresAt !== undefined) updates.expires_at = dateValue(body.expiresAt, "Expiry date");
    if (body.startsAt !== undefined) updates.starts_at = dateValue(body.startsAt, "Start date");
    if (body.maxRedemptions !== undefined) updates.max_redemptions = integer(body.maxRedemptions, "Maximum redemptions", 1, 1000000000, true);
    if (body.minimumSubtotalPaise !== undefined) updates.minimum_subtotal_paise = body.minimumSubtotalPaise === "" ? 0 : validatePricePaise(body.minimumSubtotalPaise, "Minimum subtotal");
    const start = updates.starts_at !== undefined ? updates.starts_at : result.discount.starts_at;
    const end = updates.expires_at !== undefined ? updates.expires_at : result.discount.expires_at;
    if (start && end && Date.parse(String(end)) <= Date.parse(String(start))) throw new InputError("Expiry must be after the start date", "expiresAt");
    if (!Object.keys(updates).length) throw new InputError("Add a discount field to update");
    const { data, error } = await result.context.supabase.from("store_coupons").update(updates).eq("id", id).eq("store_id", result.context.store!.id).select("*").single();
    if (error) return jsonError("We could not update that discount.", 400, "discount_update_failed");
    return jsonOk({ discount: mapCoupon(data as unknown as Record<string, unknown>) });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof SyntaxError) return jsonError("Send a valid discount update.", 400, "invalid_json");
    if (isSupabaseConfigError(error)) return jsonError("Discounts are not configured on this environment yet.", 503, "discounts_not_configured");
    console.error("discount PATCH failed", error);
    return jsonError("We could not update that discount.", 500, "discount_update_failed");
  }
}

export async function DELETE(request: NextRequest, { params }: Props) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const { id } = await params;
    const result = await contextFor(id);
    if (result.response) return result.response;
    const { error } = await result.context.supabase.from("store_coupons").update({ is_active: false }).eq("id", id).eq("store_id", result.context.store!.id);
    if (error) return jsonError("We could not archive that discount.", 400, "discount_archive_failed");
    return jsonOk({ ok: true, archived: true });
  } catch (error) {
    if (isSupabaseConfigError(error)) return jsonError("Discounts are not configured on this environment yet.", 503, "discounts_not_configured");
    console.error("discount DELETE failed", error);
    return jsonError("We could not archive that discount.", 500, "discount_archive_failed");
  }
}
