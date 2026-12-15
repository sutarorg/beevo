import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { MAX_VARIANTS } from "@/lib/products";

type Params = { params: Promise<{ id: string }> };
export async function POST(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id } = await params;
    const context = await getStoreContext({ requireActive: true });
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before managing products.", 403, "email_not_verified");
    if (context.errorCode === "subscription_required") return jsonError("An active subscription is required for this workspace.", 402, "subscription_required");
    if (context.errorCode === "subscription_read_failed") return jsonError("We could not verify your subscription access.", 503, "subscription_read_failed");
    if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed");
    if (!context.store) return jsonError("Create your store before managing products.", 404, context.errorCode ?? "store_missing");
    const { data: product } = await context.supabase.from("products").select("id").eq("id", id).eq("store_id", context.store.id).maybeSingle();
    if (!product) return jsonError("Product not found.", 404, "product_not_found");
    const { data: options } = await context.supabase.from("product_options").select("id,product_option_values(id,is_active)").eq("product_id", id).eq("is_active", true);
    const combinations = (options ?? []).reduce((total: number, option: any) => total * (option.product_option_values?.filter((value: any) => value.is_active).length ?? 0), 1);
    if ((options?.length ?? 0) > 0 && combinations > MAX_VARIANTS) return jsonError(`Those options would create ${combinations} variants. Use no more than ${MAX_VARIANTS}.`, 400, "variant_limit");
    const { data: variants, error } = await context.supabase.rpc("generate_product_variants", { p_product_id: id });
    if (error) return jsonError("We could not generate variants. Review the active options and try again.", 400, "variant_generation_failed");
    return jsonOk({ variants });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("variant generation failed", error);
    return jsonError("We could not generate variants.", 500, "variant_generation_failed");
  }
}
