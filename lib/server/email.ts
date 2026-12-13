import "server-only";

import { Resend } from "resend";

export function getEmailConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) throw new Error("Resend server configuration is missing");
  return { apiKey, from };
}

export function createResendClient() {
  return new Resend(getEmailConfig().apiKey);
}

export async function sendTransactionalEmail(input: {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
}) {
  const { from } = getEmailConfig();
  const resend = createResendClient();
  const response = await resend.emails.send({
    from,
    to: [input.to],
    subject: input.subject,
    text: input.text,
    ...(input.replyTo ? { replyTo: input.replyTo } : {}),
  });
  if (response.error) {
    // Provider error text may contain request details; the outbox stores only
    // this bounded message and never an API key or message body.
    throw new Error(`Resend delivery failed: ${String(response.error.message ?? "provider_error").slice(0, 300)}`);
  }
  return response.data?.id ?? null;
}

export function emailRetryDelaySeconds(attempt: number) {
  const safeAttempt = Math.max(0, Math.min(11, Math.floor(attempt)));
  return Math.min(86_400, Math.max(60, 2 ** safeAttempt * 60));
}
