import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { isSupabaseConfigError, jsonError, jsonOk, requireSameOrigin } from "@/lib/http";
import { InputError, cleanText, validateEmail } from "@/lib/validation";

export const dynamic = "force-dynamic";

function requestFingerprint(request: NextRequest) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const address = forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
  const salt = process.env.CONTACT_RATE_LIMIT_SECRET?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!salt) throw new Error("Contact rate-limit configuration is missing");
  return crypto.createHmac("sha256", salt).update(address).digest("hex");
}

export async function POST(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    if (Number(request.headers.get("content-length") ?? 0) > 30_000) return jsonError("That message is too large.", 413, "payload_too_large");
    const body = await request.json() as Record<string, unknown>;
    // A filled honeypot is a bot signal. Return a generic success so it cannot
    // be used to probe the rate-limit or outbox implementation.
    if (typeof body.website === "string" && body.website.trim() !== "") return jsonOk({ ok: true, accepted: true });
    const name = cleanText(body.name, "Name", 2, 120);
    const email = validateEmail(body.email);
    const subject = body.subject === undefined || body.subject === "" ? "" : cleanText(body.subject, "Subject", 1, 160, false);
    const message = cleanText(body.message, "Message", 10, 5000);
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("create_contact_submission", {
      p_name: name,
      p_email: email,
      p_subject: subject,
      p_message: message,
      p_ip_hash: requestFingerprint(request),
      p_user_id: null,
      p_recipient: "tejassutar.business@gmail.com",
    });
    if (error) {
      if (error.code === "22023" && /too many/i.test(error.message)) return jsonError("Too many messages from this address. Try again later.", 429, "contact_rate_limited");
      if (error.code === "22023") return jsonError("Please check the contact form fields and try again.", 400, "contact_validation_failed");
      console.error("contact submission persistence failed", error);
      return jsonError("We could not save your message. Try again.", 503, "contact_submission_failed");
    }
    const row = Array.isArray(data) ? data[0] : data;
    return jsonOk({ ok: true, accepted: true, submissionId: row?.submission_id ?? null }, 201);
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, 400, "validation_error", error.field);
    if (error instanceof SyntaxError) return jsonError("Send a valid contact form.", 400, "invalid_json");
    if (isSupabaseConfigError(error)) return jsonError("Contact handling is not configured on this environment yet.", 503, "contact_not_configured");
    console.error("contact route failed", error);
    return jsonError("We could not save your message. Try again.", 503, "contact_submission_failed");
  }
}
