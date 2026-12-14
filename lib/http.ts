import { NextResponse, type NextRequest } from "next/server";
import { getSiteUrl } from "@/lib/supabase/config";
import { createRequestId } from "@/lib/observability";

export function jsonError(message: string, status: number, code = "request_error", field?: string, requestId = createRequestId()) {
  if (status >= 500) console.error(JSON.stringify({ event: "api_error_response", request_id: requestId, code, status }));
  return NextResponse.json(
    { error: { code, message, ...(field ? { field } : {}), request_id: requestId } },
    { status, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
  );
}

export function jsonOk<T extends Record<string, unknown>>(data: T, status = 200, requestId?: string) {
  return NextResponse.json(data, {
    status,
    headers: {
      "cache-control": "no-store",
      ...(requestId ? { "x-request-id": requestId } : {}),
    },
  });
}

/** Cookie-auth mutations must come from the same origin. */
export function hasSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const requestOrigin = new URL(request.url).origin;
  const configuredOrigin = getSiteUrl(request.url);
  return origin === requestOrigin || origin === configuredOrigin;
}

export function requireSameOrigin(request: NextRequest, requestId = createRequestId()) {
  return hasSameOrigin(request) ? null : jsonError("This request could not be verified. Refresh the page and try again.", 403, "csrf_check_failed", undefined, requestId);
}

export function isSupabaseConfigError(error: unknown) {
  return error instanceof Error && error.message.toLowerCase().includes("supabase");
}
