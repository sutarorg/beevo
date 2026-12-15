import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { InputError } from "@/lib/validation";
import { validateOptionName } from "@/lib/product-validation";

type Params = { params: Promise<{ id: string; optionId: string }> };
async function optionContext(productId: string, optionId: string) {
  const context = await getStoreContext({ requireActive: true });
  if (!context.user) return { context, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  if (context.errorCode === "email_not_verified") return { context, response: jsonError("Verify your email before managing products.", 403, "email_not_verified") };
  if (context.errorCode === "subscription_required") return { context, response: jsonError("An active subscription is required for this workspace.", 402, "subscription_required") };
  if (context.errorCode === "subscription_read_failed") return { context, response: jsonError("We could not verify your subscription access.", 503, "subscription_read_failed") };
  if (context.errorCode === "store_read_failed") return { context, response: jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed") };
  if (!context.store) return { context, response: jsonError("Create your store before managing products.", 404, context.errorCode ?? "store_missing") };
  const { data: option } = await context.supabase.from("product_options").select("id,product_id,name,is_active").eq("id", optionId).eq("product_id", productId).eq("is_active", true).maybeSingle();
  if (!option) return { context, response: jsonError("Option not found.", 404, "option_not_found") };
  const { data: product } = await context.supabase.from("products").select("id").eq("id", productId).eq("store_id", context.store.id).maybeSingle();
  if (!product) return { context, response: jsonError("Product not found.", 404, "product_not_found") };
  return { context, option, response: null };
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id, optionId } = await params; const result = await optionContext(id, optionId); if (result.response) return result.response;
    const body = await request.json() as Record<string, unknown>;
    const name = validateOptionName(body.name);
    const { data: option, error } = await result.context.supabase.from("product_options").update({ name }).eq("id", optionId).eq("product_id", id).select("*").single();
    if (error) {
      if (error.code === "23505") return jsonError("An option with that name already exists.", 409, "option_exists", "name");
      return jsonError("We could not update that option.", 400, "option_update_failed");
    }
    return jsonOk({ option });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    console.error("option PATCH failed", error);
    return jsonError("We could not update that option.", 500, "option_update_failed");
  }
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id, optionId } = await params; const result = await optionContext(id, optionId); if (result.response) return result.response;
    const { error } = await result.context.supabase.rpc("archive_product_option", { p_option_id: optionId });
    if (error) return jsonError("We could not archive that option.", 400, "option_archive_failed");
    return jsonOk({ ok: true, archived: true, productId: id });
  } catch (error) {
    console.error("option DELETE failed", error);
    return jsonError("We could not archive that option.", 500, "option_archive_failed");
  }
}
