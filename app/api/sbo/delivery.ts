import { createHash } from "node:crypto";

export function mailbox(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 254 &&
    /^[a-z0-9_+.'%-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value)
  );
}

const production = () =>
  process.env.SBO_SUPABASE_URL === "https://cnwoqciqawlxfaakckfs.supabase.co" &&
  process.env.SBO_APP_ORIGIN === "https://orders.superstart.it" &&
  process.env.VERCEL_ENV === "production" &&
  process.env.SBO_MAIL_AUTOMATIC_ENABLED === "false";

export const authDelivery = () =>
  production() &&
  process.env.SBO_MAIL_MODE === "manual" &&
  process.env.SBO_AUTH_MAIL_ENABLED === "true";

export function manualDelivery(demo: boolean) {
  const from = process.env.SBO_MAIL_FROM || "";
  const address = from.match(/^[^<>\r\n]+<([^<>]+)>$/)?.[1] ?? from;
  return (
    production() &&
    demo === false &&
    process.env.SBO_MAIL_MODE === "manual" &&
    process.env.SBO_MAIL_ENABLED === "true" &&
    !!process.env.SBO_RESEND_API_KEY?.trim() &&
    mailbox(address) &&
    !address.endsWith(".invalid") &&
    mailbox(process.env.SBO_MAIL_REPLY_TO)
  );
}

export const fingerprint = (values: unknown[]) =>
  createHash("sha256")
    .update(
      JSON.stringify([
        ...values,
        process.env.SBO_MAIL_FROM,
        process.env.SBO_MAIL_REPLY_TO,
      ]),
    )
    .digest("hex");

export async function deliver(
  demo: boolean,
  key: string,
  recipient: string,
  message: {
    subject: string;
    html?: string;
    text?: string;
    attachments?: { filename: string; content: string }[];
  },
) {
  if (
    !manualDelivery(demo) ||
    !mailbox(recipient) ||
    /\.(invalid|test|localhost|example)$/i.test(recipient) ||
    /[\r\n]/.test(message.subject)
  )
    throw Error();
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    headers: {
      Authorization: "Bearer " + process.env.SBO_RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify({
      ...message,
      from: process.env.SBO_MAIL_FROM,
      reply_to: process.env.SBO_MAIL_REPLY_TO,
      to: [recipient],
    }),
  });
  if (!res.ok) throw Error();
  const receipt = (await res.json()).id;
  if (typeof receipt !== "string" || !receipt) throw Error();
  return receipt;
}
