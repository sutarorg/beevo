import { NextRequest } from "next/server";
import { getStoreContext } from "@/lib/server/store";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { InputError } from "@/lib/validation";

const STATUSES = new Set(["setup_incomplete", "unpublished", "published", "paused", "subscription_expired", "suspended"]);

export async function PATCH(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const body = await request.json() as Record<string, unknown>;
    if (typeof body.status !== "string" || !STATUSES.has(body.status)) throw new InputError("Choose a valid store status", "status");

    const context = await getStoreContext({ requireActive: true });
    if (!context.user) return jsonError("You must be logged in.", 401, "unauthenticated");
    if (context.errorCode === "email_not_verified") return jsonError("Verify your email before changing your store.", 403, "email_not_verified");
    if (context.errorCode === "subscription_required") return jsonError("An active subscription is required for this workspace.", 402, "subscription_required");
    if (context.errorCode === "subscription_read_failed") return jsonError("We could not verify your subscription access.", 503, "subscription_read_failed");
    if (context.errorCode === "store_read_failed") return jsonError("We could not load your store to verify workspace access.", 503, "store_read_failed");
    if (!context.store) return jsonError("Create your store before changing its status.", 404, context.errorCode ?? "store_missing");

    const { data: status, error } = await context.supabase.rpc("transition_store_lifecycle", { p_store_id: context.store.id, p_next_status: body.status });
    if (error) {
      const lower = error.message.toLowerCase();
      if (error.code === "42501" || lower.includes("subscription") || lower.includes("transition")) return jsonError("Store status cannot be changed until its lifecycle requirements are met.", 403, "lifecycle_transition_denied");
      return jsonError("We could not change the store status.", 400, "lifecycle_transition_failed");
    }
    return jsonOk({ ok: true, status });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("lifecycle route failed", error);
    return jsonError("Something went wrong while changing the store status.", 500, "lifecycle_transition_failed");
  }
}
