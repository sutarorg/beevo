import { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";

type Params = { params: Promise<{ id: string }> };
export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const context = await getStoreContext({ requireActive: true });
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before viewing inventory.", 403, "email_not_verified");
    if (context.errorCode === "subscription_required") return jsonError("An active subscription is required for this workspace.", 402, "subscription_required");
    if (context.errorCode === "subscription_read_failed") return jsonError("We could not verify your subscription access.", 503, "subscription_read_failed");
    if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed");
    if (!context.store) return jsonError("Create your store before viewing inventory.", 404, context.errorCode ?? "store_missing");
    const { data: product } = await context.supabase.from("products").select("id").eq("id", id).eq("store_id", context.store.id).maybeSingle();
    if (!product) return jsonError("Product not found.", 404, "product_not_found");
    const { data: changes, error } = await context.supabase.from("inventory_changes").select("*").eq("product_id", id).eq("store_id", context.store.id).order("created_at", { ascending: false }).limit(200);
    if (error) return jsonError("We could not load inventory history.", 500, "inventory_read_failed");
    return jsonOk({ changes: changes ?? [] });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("inventory GET failed", error);
    return jsonError("We could not load inventory history.", 500, "inventory_read_failed");
  }
}
