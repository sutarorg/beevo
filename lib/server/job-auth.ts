import "server-only";

import crypto from "node:crypto";
import type { NextRequest } from "next/server";

function safeEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function isProtectedJobRequest(request: NextRequest) {
  const configured = process.env.JOB_RUNNER_TOKEN?.trim() || process.env.CRON_SECRET?.trim();
  if (!configured) return false;
  const authorization = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  const headerToken = request.headers.get("x-beevo-job-token")?.trim();
  return Boolean((authorization && safeEqual(authorization, configured)) || (headerToken && safeEqual(headerToken, configured)));
}

export function jobRunKey(request: NextRequest, jobName: string) {
  const supplied = request.headers.get("x-job-run-id")?.trim();
  if (supplied && /^[A-Za-z0-9._:-]{8,120}$/.test(supplied)) return `${jobName}:${supplied}`;
  return `${jobName}:${new Date().toISOString().slice(0, 13)}`;
}
