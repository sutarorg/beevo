import "server-only";

/** A short, non-secret identifier that lets support correlate a safe response with server logs. */
export function createRequestId() {
  return crypto.randomUUID();
}

export function requestIdFrom(request?: Request) {
  const supplied = request?.headers.get("x-request-id")?.trim();
  return supplied && /^[A-Za-z0-9._:-]{1,96}$/.test(supplied) ? supplied : createRequestId();
}

/**
 * Keep operational logs structured and deliberately exclude request bodies,
 * cookies, tokens and provider payloads. Error messages are useful for
 * diagnosis, while the client receives only the stable public error contract.
 */
export function logServerError(event: string, requestId: string, error: unknown, context: Record<string, string | number | boolean | undefined> = {}) {
  const cause = error instanceof Error
    ? { name: error.name, message: error.message }
    : { name: "UnknownError", message: typeof error === "string" ? error : "non-error throwable" };
  console.error(JSON.stringify({ event, request_id: requestId, error: cause, ...context }));
}
