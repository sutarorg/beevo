import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigError, jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { InputError } from "@/lib/validation";
import { validateAnalyticsVisitorKey } from "@/lib/order-validation";

type Props = { params: Promise<{ slug: string }> };
// order_created is written only inside create_guest_order; it is not a
// client-assertable event.
const EVENT_TYPES = new Set(["store_view", "product_view", "add_to_cart", "checkout_started", "whatsapp_opened"]);

export async function POST(request: NextRequest, { params }: Props) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const { slug } = await params;
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new InputError("Send a valid analytics event.");
    const body = parsed as Record<string, unknown>;
    if (typeof body.eventType !== "string" || !EVENT_TYPES.has(body.eventType)) throw new InputError("Unsupported analytics event", "eventType");
    const visitorKey = validateAnalyticsVisitorKey(body.visitorKey);
    const metadata: Record<string, string> = {};
    if (typeof body.productSlug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(body.productSlug) && body.productSlug.length <= 80) metadata.product_slug = body.productSlug;
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("record_public_analytics_event", {
      p_store_slug: slug,
      p_event_type: body.eventType,
      p_visitor_key: visitorKey,
      p_metadata: metadata,
    });
    if (error) {
      if (error.code === "22023") return jsonError("Analytics event was not accepted.", 400, "analytics_validation_failed");
      console.error("public analytics RPC failed", error);
      return jsonError("Analytics event was not accepted.", 500, "analytics_failed");
    }
    return jsonOk({ accepted: data === true || (Array.isArray(data) && data[0] === true) });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof SyntaxError) return jsonError("Send a valid analytics event.", 400, "invalid_json");
    if (isSupabaseConfigError(error)) return jsonError("Analytics is not configured on this environment yet.", 503, "analytics_not_configured");
    console.error("public analytics route failed", error);
    return jsonError("Analytics event was not accepted.", 500, "analytics_failed");
  }
}
