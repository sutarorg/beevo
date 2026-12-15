import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { validateAttributes } from "@/lib/product-validation";
import { InputError } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };
async function productContext(id: string) {
  const context = await getStoreContext({ requireActive: true });
  if (!context.user) return { context, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  if (context.errorCode === "email_not_verified") return { context, response: jsonError("Verify your email before managing products.", 403, "email_not_verified") };
  if (context.errorCode === "subscription_required") return { context, response: jsonError("An active subscription is required for this workspace.", 402, "subscription_required") };
  if (context.errorCode === "subscription_read_failed") return { context, response: jsonError("We could not verify your subscription access.", 503, "subscription_read_failed") };
  if (context.errorCode === "store_read_failed") return { context, response: jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed") };
  if (!context.store) return { context, response: jsonError("Create your store first.", 404, context.errorCode ?? "store_missing") };
  const { data: product } = await context.supabase.from("products").select("id").eq("id", id).eq("store_id", context.store.id).maybeSingle();
  if (!product) return { context, response: jsonError("Product not found.", 404, "product_not_found") };
  return { context, response: null };
}

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const { id } = await params; const result = await productContext(id); if (result.response) return result.response;
    const { data: attributes, error } = await result.context.supabase.from("product_attributes").select("*").eq("product_id", id).order("id");
    if (error) return jsonError("We could not load attributes.", 500, "attribute_read_failed");
    return jsonOk({ attributes: attributes ?? [] });
  } catch (error) { console.error("attributes GET failed", error); return jsonError("We could not load attributes.", 500, "attribute_read_failed"); }
}

export async function PUT(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id } = await params; const result = await productContext(id); if (result.response) return result.response;
    const body = await request.json() as Record<string, unknown>;
    const attributes = validateAttributes(body.attributes);
    const { error } = await result.context.supabase.rpc("replace_product_attributes", { p_product_id: id, p_attributes: attributes });
    if (error) {
      if (error.code === "23505") return jsonError("Attribute names must be unique.", 409, "attribute_exists", "attributes");
      return jsonError("We could not save product attributes.", 400, "attribute_save_failed");
    }
    return jsonOk({ ok: true, attributes });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    console.error("attributes PUT failed", error);
    return jsonError("We could not save product attributes.", 500, "attribute_save_failed");
  }
}
