import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { InputError, cleanText } from "@/lib/validation";
import { validateProductSlug } from "@/lib/product-validation";
import { slugifyStoreName } from "@/lib/validation";

function categorySlug(value: unknown, name: string) {
  const source = typeof value === "string" && value.trim() ? value : slugifyStoreName(name);
  return validateProductSlug(source, name);
}

export async function GET() {
  try {
    const context = await getStoreContext({ requireActive: true });
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before managing categories.", 403, "email_not_verified");
    if (context.errorCode === "subscription_required") return jsonError("An active subscription is required for this workspace.", 402, "subscription_required");
    if (context.errorCode === "subscription_read_failed") return jsonError("We could not verify your subscription access.", 503, "subscription_read_failed");
    if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed");
    if (!context.store) return jsonError("Create your store before managing categories.", 404, context.errorCode ?? "store_missing");
    const { data: categories, error } = await context.supabase.from("categories").select("*").eq("store_id", context.store.id).order("sort_order").order("created_at");
    if (error) return jsonError("We could not load your categories.", 500, "category_read_failed");
    return jsonOk({ categories: categories ?? [] });
  } catch (error) { console.error("categories GET failed", error); return jsonError("We could not load your categories.", 500, "category_read_failed"); }
}

export async function POST(request: NextRequest) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const body = await request.json() as Record<string, unknown>;
    const context = await getStoreContext({ requireActive: true });
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before managing categories.", 403, "email_not_verified");
    if (context.errorCode === "subscription_required") return jsonError("An active subscription is required for this workspace.", 402, "subscription_required");
    if (context.errorCode === "subscription_read_failed") return jsonError("We could not verify your subscription access.", 503, "subscription_read_failed");
    if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed");
    if (!context.store) return jsonError("Create your store before managing categories.", 404, context.errorCode ?? "store_missing");
    const name = cleanText(body.name, "Category name", 1, 120);
    const slug = categorySlug(body.slug, name);
    const requestedStatus = body.status === undefined ? "published" : body.status;
    if (requestedStatus !== "draft" && requestedStatus !== "published") throw new InputError("New categories can be draft or published", "status");
    const { count } = await context.supabase.from("categories").select("id", { count: "exact", head: true }).eq("store_id", context.store.id);
    const { data: category, error } = await context.supabase.from("categories").insert({ store_id: context.store.id, name, slug, sort_order: count ?? 0, publication_status: requestedStatus }).select("*").single();
    if (error) {
      if (error.code === "23505") return jsonError("A category with that URL already exists.", 409, "category_slug_exists", "slug");
      return jsonError("We could not create that category.", 400, "category_create_failed");
    }
    return jsonOk({ category }, 201);
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    console.error("categories POST failed", error);
    return jsonError("We could not create that category.", 500, "category_create_failed");
  }
}
