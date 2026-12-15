import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { getStoreContext } from "@/lib/server/store";
import { InputError, cleanText } from "@/lib/validation";
import { validateProductSlug } from "@/lib/product-validation";

type Params = { params: Promise<{ id: string }> };
async function categoryContext(id: string) {
  const context = await getStoreContext({ requireActive: true });
  if (!context.user) return { context, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  if (context.errorCode === "email_not_verified") return { context, response: jsonError("Verify your email before managing categories.", 403, "email_not_verified") };
  if (context.errorCode === "subscription_required") return { context, response: jsonError("An active subscription is required for this workspace.", 402, "subscription_required") };
  if (context.errorCode === "subscription_read_failed") return { context, response: jsonError("We could not verify your subscription access.", 503, "subscription_read_failed") };
  if (context.errorCode === "store_read_failed") return { context, response: jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed") };
  if (!context.store) return { context, response: jsonError("Create your store first.", 404, context.errorCode ?? "store_missing") };
  const { data: category } = await context.supabase.from("categories").select("*").eq("id", id).eq("store_id", context.store.id).maybeSingle();
  if (!category) return { context, response: jsonError("Category not found.", 404, "category_not_found") };
  return { context, category, response: null };
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id } = await params; const result = await categoryContext(id); if (result.response) return result.response;
    const body = await request.json() as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    let nextStatus: "draft" | "published" | "archived" | null = null;
    if (body.name !== undefined) updates.name = cleanText(body.name, "Category name", 1, 120);
    if (body.slug !== undefined || body.name !== undefined) updates.slug = validateProductSlug(body.slug, String(body.name ?? result.category.name));
    if (body.sortOrder !== undefined) { const sort = Number(body.sortOrder); if (!Number.isInteger(sort) || sort < 0) throw new InputError("Sort order must be a non-negative whole number", "sortOrder"); updates.sort_order = sort; }
    if (body.status !== undefined) {
      if (!["draft", "published", "archived"].includes(String(body.status))) throw new InputError("Category status must be draft, published or archived", "status");
      nextStatus = body.status as "draft" | "published" | "archived";
    }
    if (!Object.keys(updates).length && !nextStatus) throw new InputError("Add a category field to update");
    if (Object.keys(updates).length) {
      const { error } = await result.context.supabase.from("categories").update(updates).eq("id", id).eq("store_id", result.context.store!.id);
      if (error) {
        if (error.code === "23505") return jsonError("A category with that URL already exists.", 409, "category_slug_exists", "slug");
        return jsonError("We could not update that category.", 400, "category_update_failed");
      }
    }
    if (nextStatus) {
      const { error } = await result.context.supabase.rpc("set_category_publication", { p_category_id: id, p_status: nextStatus });
      if (error) return jsonError("We could not change category publication.", 400, "category_publication_failed");
    }
    const { data: category, error } = await result.context.supabase.from("categories").select("*").eq("id", id).eq("store_id", result.context.store!.id).single();
    if (error || !category) return jsonError("We could not read the updated category.", 500, "category_read_failed");
    return jsonOk({ category });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    console.error("category PATCH failed", error);
    return jsonError("We could not update that category.", 500, "category_update_failed");
  }
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const csrfError = requireSameOrigin(request); if (csrfError) return csrfError;
  try {
    const { id } = await params; const result = await categoryContext(id); if (result.response) return result.response;
    const { error } = await result.context.supabase.rpc("archive_category", { p_category_id: id });
    if (error) return jsonError("We could not archive that category.", 400, "category_archive_failed");
    return jsonOk({ ok: true, archived: true });
  } catch (error) { console.error("category DELETE failed", error); return jsonError("We could not archive that category.", 500, "category_archive_failed"); }
}
