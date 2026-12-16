import { NextRequest } from "next/server";
import { getAdminContext, adminErrorResponse, isAdminConfigurationError } from "@/lib/server/admin";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { InputError, cleanText, validatePlanId } from "@/lib/validation";
import { optionalUuid } from "@/lib/product-validation";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const result = await getAdminContext();
    if (result.error) {
      const error = adminErrorResponse(result.error);
      return jsonError(error.message, error.status, error.code);
    }
    const body = await request.json() as Record<string, unknown>;
    const action = body.action;
    const storeId = optionalUuid(body.storeId, "storeId");
    if (!storeId) throw new InputError("Choose a valid store", "storeId");
    const reason = cleanText(body.reason, "Reason", 5, 500);
    const { admin, user } = result.context;

    if (action === "set_lifecycle") {
      if (typeof body.status !== "string") throw new InputError("Choose a lifecycle status", "status");
      const { data, error } = await admin.rpc("admin_set_store_lifecycle", {
        p_store_id: storeId,
        p_next_status: body.status,
        p_actor_id: user.id,
        p_reason: reason,
      });
      if (error) {
        const lower = error.message.toLowerCase();
        if (error.code === "42501" || lower.includes("subscription") || lower.includes("authorization")) return jsonError("The lifecycle intervention is not allowed.", 403, "admin_action_denied");
        if (isAdminConfigurationError(error)) return jsonError("Admin actions are not configured. Apply the admin registry migrations and verify the server service-role key.", 503, "admin_not_configured");
        if (error.code === "P0002") return jsonError("Store not found.", 404, "store_not_found");
        return jsonError("The lifecycle intervention could not be applied.", 400, "admin_action_failed");
      }
      return jsonOk({ ok: true, action, status: data });
    }

    if (action === "extend_subscription") {
      const planId = validatePlanId(body.planId);
      const { data, error } = await admin.rpc("admin_extend_subscription", {
        p_store_id: storeId,
        p_plan_id: planId,
        p_actor_id: user.id,
        p_reason: reason,
      });
      if (error) {
        if (error.code === "42501") return jsonError("The subscription intervention is not allowed.", 403, "admin_action_denied");
        if (isAdminConfigurationError(error)) return jsonError("Admin actions are not configured. Apply the admin registry migrations and verify the server service-role key.", 503, "admin_not_configured");
        if (error.code === "P0002") return jsonError("Store not found.", 404, "store_not_found");
        return jsonError("The subscription intervention could not be applied.", 400, "admin_action_failed");
      }
      const row = Array.isArray(data) ? data[0] : data;
      return jsonOk({ ok: true, action, subscriptionId: row?.subscription_id, currentPeriodEnd: row?.current_period_end });
    }

    throw new InputError("Choose a supported admin action", "action");
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof SyntaxError) return jsonError("Send a valid admin action.", 400, "invalid_json");
    console.error("admin action route failed", error);
    return jsonError("The admin action could not be applied.", 500, "admin_action_failed");
  }
}
