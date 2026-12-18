import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";

const missingSchemaCodes = new Set(["42P01", "42703", "PGRST204", "PGRST205"]);
function mapPreferences(row: Record<string, unknown> | null) {
  return { orderUpdates: row?.order_updates !== false, lowStock: row?.low_stock !== false, marketing: row?.marketing === true };
}
function schemaUnavailable(error: { code?: string } | null) { return Boolean(error && missingSchemaCodes.has(error.code ?? "")); }

async function currentUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { supabase, user: null, response: jsonError("You must be logged in.", 401, "unauthenticated") };
  return { supabase, user: data.user, response: null };
}

export async function GET() {
  try {
    const result = await currentUser();
    if (result.response || !result.user) return result.response;
    const { data, error } = await result.supabase.from("seller_notification_preferences").select("order_updates,low_stock,marketing").eq("user_id", result.user.id).maybeSingle();
    if (error && !schemaUnavailable(error)) return jsonError("We could not load notification preferences.", 500, "notification_preferences_read_failed");
    if (error && schemaUnavailable(error)) return jsonError("Notification preferences are not available until the latest database migration is applied.", 503, "notification_preferences_not_configured");
    return jsonOk({ preferences: mapPreferences(data as Record<string, unknown> | null) });
  } catch (error) { console.error("notification preferences GET failed", error); return jsonError("We could not load notification preferences.", 500, "notification_preferences_read_failed"); }
}

export async function PATCH(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const body = await request.json() as Record<string, unknown>;
    if (typeof body.orderUpdates !== "boolean" || typeof body.lowStock !== "boolean" || typeof body.marketing !== "boolean") return jsonError("Send all notification preferences as booleans.", 400, "validation_error");
    const result = await currentUser();
    if (result.response || !result.user) return result.response;
    const { data, error } = await result.supabase.from("seller_notification_preferences").upsert({ user_id: result.user.id, order_updates: body.orderUpdates, low_stock: body.lowStock, marketing: body.marketing }, { onConflict: "user_id" }).select("order_updates,low_stock,marketing").single();
    if (error) {
      if (schemaUnavailable(error)) return jsonError("Notification preferences are not available until the latest database migration is applied.", 503, "notification_preferences_not_configured");
      return jsonError("We could not save notification preferences.", 400, "notification_preferences_save_failed");
    }
    return jsonOk({ preferences: mapPreferences(data as Record<string, unknown>) });
  } catch (error) { if (error instanceof SyntaxError) return jsonError("Send valid notification preferences.", 400, "invalid_json"); console.error("notification preferences PATCH failed", error); return jsonError("We could not save notification preferences.", 500, "notification_preferences_save_failed"); }
}
