import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { InputError } from "@/lib/validation";
import { optionalUuid } from "@/lib/product-validation";

export async function PATCH(request: NextRequest) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const body = await request.json() as Record<string, unknown>;
    if (!Array.isArray(body.categoryIds) || body.categoryIds.length > 200) throw new InputError("Send an ordered list of category IDs", "categoryIds");
    const ids = body.categoryIds.map((id) => optionalUuid(id, "categoryId"));
    if (ids.some((id): id is null => id === null) || new Set(ids).size !== ids.length) throw new InputError("Category IDs must be unique", "categoryIds");
    const context = await getStoreContext({ requireActive: true });
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before managing categories.", 403, "email_not_verified");
    if (context.errorCode === "subscription_required") return jsonError("An active subscription is required for this workspace.", 402, "subscription_required");
    if (context.errorCode === "subscription_read_failed") return jsonError("We could not verify your subscription access.", 503, "subscription_read_failed");
    if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed");
    if (!context.store) return jsonError("Create your store first.", 404, context.errorCode ?? "store_missing");
    const { error } = await context.supabase.rpc("reorder_categories", { p_store_id: context.store.id, p_category_ids: ids });
    if (error) return jsonError("We could not reorder categories.", 400, "category_reorder_failed");
    return jsonOk({ ok: true });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    console.error("category reorder failed", error);
    return jsonError("We could not reorder categories.", 500, "category_reorder_failed");
  }
}
