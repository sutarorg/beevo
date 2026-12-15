import { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { readProductGraph } from "@/lib/server/products";

type Params = { params: Promise<{ id: string }> };
export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const context = await getStoreContext({ requireActive: true });
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before managing products.", 403, "email_not_verified");
    if (context.errorCode === "subscription_required") return jsonError("An active subscription is required for this workspace.", 402, "subscription_required");
    if (context.errorCode === "subscription_read_failed") return jsonError("We could not verify your subscription access.", 503, "subscription_read_failed");
    if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed");
    if (!context.store) return jsonError("Create your store before managing products.", 404, context.errorCode ?? "store_missing");
    const graph = await readProductGraph(context.supabase, context.store.id, id);
    if (!graph) return jsonError("Product not found.", 404, "product_not_found");
    return jsonOk({ variants: graph.variants, options: graph.options });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("variants GET failed", error);
    return jsonError("We could not load product variants.", 500, "variant_read_failed");
  }
}
