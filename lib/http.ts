import { NextResponse, type NextRequest } from "next/server";
import { getSiteUrl } from "@/lib/supabase/config";

export function jsonError(message: string, status: number, code = "request_error", field?: string) {
  return NextResponse.json({ error: { code, message, ...(field ? { field } : {}) } }, { status });
}

export function jsonOk<T extends Record<string, unknown>>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

/** Cookie-auth mutations must come from the same origin. */
export function hasSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const requestOrigin = new URL(request.url).origin;
  const configuredOrigin = getSiteUrl(request.url);
  return origin === requestOrigin || origin === configuredOrigin;
}

export function requireSameOrigin(request: NextRequest) {
  return hasSameOrigin(request) ? null : jsonError("This request could not be verified. Refresh the page and try again.", 403, "csrf_check_failed");
}

export function isSupabaseConfigError(error: unknown) {
  return error instanceof Error && error.message.toLowerCase().includes("supabase");
}
