import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { validateCheckoutItems, validateGuestCustomer, validateIdempotencyKey } from "@/lib/order-validation";
import { InputError } from "@/lib/validation";
import { isSupabaseConfigError, jsonError, jsonOk, requireSameOrigin } from "@/lib/http";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, { params }: Props) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const { slug } = await params;
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new InputError("Send a valid checkout request.");
    const body = parsed as Record<string, unknown>;
    const items = validateCheckoutItems(body.items);
    const customer = validateGuestCustomer(body.customer);
    const idempotencyKey = validateIdempotencyKey(body.idempotencyKey);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("create_guest_order", {
      p_store_slug: slug,
      p_items: items,
      p_customer: customer,
      p_idempotency_key: idempotencyKey,
    });
    if (error) {
      const lower = error.message.toLowerCase();
      if (error.code === "42501" && lower.includes("store")) return jsonError("This store is not available for orders.", 404, "store_unavailable");
      if (error.code === "23505") return jsonError("This checkout request was already used with different details.", 409, "idempotency_conflict");
      if (error.code === "22023" || error.code === "22P02") return jsonError("Please review the items and customer details.", 400, "order_validation_failed");
      if (lower.includes("insufficient inventory") || lower.includes("no longer available")) return jsonError("One of these items is no longer available. Review your cart and try again.", 409, "catalogue_changed");
      console.error("guest order RPC failed", error);
      return jsonError("We could not create the order. Try again.", 500, "order_create_failed");
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return jsonError("We could not create the order. Try again.", 500, "order_create_failed");
    const whatsappUrl = buildWhatsAppUrl({
      storeName: "the store",
      publicReference: row.public_reference,
      totalPaise: Number(row.total_paise),
      items: [],
      whatsappPhone: row.whatsapp_phone,
    }, row.whatsapp_message);
    const confirmationPath = `/store/${encodeURIComponent(slug.toLowerCase())}/order-confirmation/${encodeURIComponent(row.public_reference)}?token=${encodeURIComponent(row.confirmation_token)}`;
    return jsonOk({
      ok: true,
      order: {
        reference: row.public_reference,
        status: row.status,
        subtotalPaise: row.subtotal_paise,
        totalPaise: row.total_paise,
        fulfilmentType: row.fulfilment_type,
      },
      confirmationPath,
      whatsappUrl,
      whatsappMessage: row.whatsapp_message,
      customerMustPressSend: true,
    }, 201);
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof SyntaxError) return jsonError("Send a valid checkout request.", 400, "invalid_json");
    if (isSupabaseConfigError(error)) return jsonError("Ordering is not configured on this environment yet.", 503, "orders_not_configured");
    console.error("guest order route failed", error);
    return jsonError("We could not create the order. Try again.", 500, "order_create_failed");
  }
}
