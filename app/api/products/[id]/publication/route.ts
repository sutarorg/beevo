import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { InputError } from "@/lib/validation";
import { PRODUCT_STATUSES } from "@/lib/products";

type Params = { params: Promise<{ id: string }> };
export async function PATCH(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id } = await params;
    const body = await request.json() as Record<string, unknown>;
    if (typeof body.status !== "string" || !PRODUCT_STATUSES.includes(body.status as (typeof PRODUCT_STATUSES)[number])) throw new InputError("Choose draft, published or archived", "status");
    const context = await getStoreContext();
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before managing products.", 403, "email_not_verified");
    if (!context.store) return jsonError("Create your store before managing products.", 404, context.errorCode ?? "store_missing");
    const { data: product } = await context.supabase.from("products").select("id").eq("id", id).eq("store_id", context.store.id).maybeSingle();
    if (!product) return jsonError("Product not found.", 404, "product_not_found");
    const { data: status, error } = await context.supabase.rpc("set_product_publication", { p_product_id: id, p_status: body.status });
    if (error) return jsonError(error.message.toLowerCase().includes("variant") ? "Publish requires an available sellable variant." : "We could not change product publication.", 400, "publication_update_failed");
    return jsonOk({ ok: true, status });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("product publication failed", error);
    return jsonError("We could not change product publication.", 500, "publication_update_failed");
  }
}
