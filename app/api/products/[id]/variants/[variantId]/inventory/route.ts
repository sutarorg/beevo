import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { InputError, cleanText } from "@/lib/validation";
import { validateStock } from "@/lib/product-validation";

type Params = { params: Promise<{ id: string; variantId: string }> };
export async function POST(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id, variantId } = await params;
    const body = await request.json() as Record<string, unknown>;
    const context = await getStoreContext({ requireActive: true });
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before managing inventory.", 403, "email_not_verified");
    if (context.errorCode === "subscription_required") return jsonError("An active subscription is required for this workspace.", 402, "subscription_required");
    if (context.errorCode === "subscription_read_failed") return jsonError("We could not verify your subscription access.", 503, "subscription_read_failed");
    if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed");
    if (!context.store) return jsonError("Create your store before managing inventory.", 404, context.errorCode ?? "store_missing");
    const { data: variant } = await context.supabase.from("product_variants").select("id,product_id,stock").eq("id", variantId).eq("product_id", id).maybeSingle();
    if (!variant) return jsonError("Variant not found.", 404, "variant_not_found");
    let delta: number;
    if (body.delta !== undefined) {
      delta = Number(body.delta);
      if (!Number.isInteger(delta) || delta === 0) throw new InputError("Stock adjustment must be a non-zero whole number", "delta");
    } else if (body.stock !== undefined) {
      const target = validateStock(body.stock);
      delta = target - variant.stock;
      if (delta === 0) throw new InputError("Enter a stock change", "stock");
    } else throw new InputError("Enter a stock change or target stock", "delta");
    const reason = cleanText(body.reason, "Inventory reason", 1, 160);
    const { data: result, error } = await context.supabase.rpc("adjust_variant_inventory", { p_variant_id: variantId, p_delta: delta, p_reason: reason });
    if (error) return jsonError("We could not adjust inventory. Check the target stock and try again.", 400, "inventory_adjustment_failed");
    return jsonOk({ adjustment: Array.isArray(result) ? result[0] : result });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("inventory POST failed", error);
    return jsonError("We could not adjust inventory.", 500, "inventory_adjustment_failed");
  }
}
