import { NextRequest } from "next/server";
import { getStoreContext } from "@/lib/server/store";
import { isSupabaseConfigError, jsonError, jsonOk } from "@/lib/http";

type Props = { params: Promise<{ id: string }> };
function uuid(value: string) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }

export async function GET(_request: NextRequest, { params }: Props) {
  try {
    const { id } = await params;
    if (!uuid(id)) return jsonError("Discount not found.", 404, "discount_not_found");
    const context = await getStoreContext({ requireActive: true });
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before viewing discount usage.", 403, "email_not_verified");
    if (context.errorCode === "subscription_required") return jsonError("An active subscription is required for this workspace.", 402, "subscription_required");
    if (context.errorCode === "subscription_read_failed") return jsonError("We could not verify your subscription access.", 503, "subscription_read_failed");
    if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed");
    if (!context.store) return jsonError("Create your store before viewing discount usage.", 404, context.errorCode ?? "store_missing");
    const { data: discount, error: discountError } = await context.supabase.from("store_coupons").select("id").eq("id", id).eq("store_id", context.store.id).maybeSingle();
    if (discountError) return jsonError("We could not load that discount.", 500, "discount_read_failed");
    if (!discount) return jsonError("Discount not found.", 404, "discount_not_found");
    const { data: usage, error } = await context.supabase.from("coupon_redemptions").select("id,order_id,discount_paise,created_at").eq("coupon_id", id).eq("store_id", context.store.id).order("created_at", { ascending: false });
    if (error) return jsonError("We could not load discount usage.", 500, "discount_usage_read_failed");
    return jsonOk({ usage: usage ?? [] });
  } catch (error) {
    if (isSupabaseConfigError(error)) return jsonError("Discount reporting is not configured on this environment yet.", 503, "discounts_not_configured");
    console.error("discount usage GET failed", error);
    return jsonError("We could not load discount usage.", 500, "discount_usage_read_failed");
  }
}
