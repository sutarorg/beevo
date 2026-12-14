import "server-only";

/** A short, non-secret identifier that lets support correlate a safe response with server logs. */
export function createRequestId() {
  return crypto.randomUUID();
}

export function requestIdFrom(request?: Request) {
  const supplied = request?.headers.get("x-request-id")?.trim();
  return supplied && /^[A-Za-z0-9._:-]{1,96}$/.test(supplied) ? supplied : createRequestId();
}

type ProviderError = {
  name?: unknown;
  message?: unknown;
  code?: unknown;
  details?: unknown;
  hint?: unknown;
  status?: unknown;
  statusCode?: unknown;
};

function boundedText(value: unknown, max = 512) {
  if (typeof value !== "string") return undefined;
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, max);
}

/**
 * Extract only safe, bounded provider diagnostics. Supabase/PostgREST errors
 * are deliberately handled structurally because they are not always Error
 * instances in mocked or edge-runtime responses.
 */
export function safeProviderError(error: unknown) {
  const candidate = (error && typeof error === "object" ? error : {}) as ProviderError;
  const fallbackMessage = error instanceof Error ? error.message : typeof error === "string" ? error : undefined;
  const status = typeof candidate.status === "number"
    ? candidate.status
    : typeof candidate.statusCode === "number"
      ? candidate.statusCode
      : undefined;
  return {
    name: boundedText(candidate.name) ?? (error instanceof Error ? error.name : "ProviderError"),
    message: boundedText(candidate.message) ?? boundedText(fallbackMessage) ?? "Unknown provider error",
    code: boundedText(candidate.code, 64),
    details: boundedText(candidate.details),
    hint: boundedText(candidate.hint),
    ...(status === undefined ? {} : { status }),
  };
}

/**
 * Keep operational logs structured and deliberately exclude request bodies,
 * cookies, tokens and provider payloads. Supabase codes/details/hints are
 * useful for diagnosis but are bounded and never returned to the browser.
 */
export function logServerError(event: string, requestId: string, error: unknown, context: Record<string, string | number | boolean | undefined> = {}) {
  console.error(JSON.stringify({
    event,
    request_id: requestId,
    error: safeProviderError(error),
    ...context,
  }));
}
