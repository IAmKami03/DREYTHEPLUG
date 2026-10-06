import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";

export interface EmailAttachment {
  name: string;
  /** Base64-encoded file content. */
  content: string;
}

export interface EmailMessage {
  to: { email: string; name?: string } | { email: string; name?: string }[];
  subject: string;
  html: string;
  text?: string;
  attachments?: EmailAttachment[];
  tags?: string[];
}

const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

/** Messages captured during tests instead of being sent. */
export const testOutbox: EmailMessage[] = [];

/**
 * Sends a transactional email through Brevo. Without BREVO_API_KEY (local dev)
 * the email is logged instead; in tests it is pushed to `testOutbox`.
 * Never throws: email failure must not break the request that triggered it.
 */
export async function sendEmail(message: EmailMessage): Promise<boolean> {
  if (env.isTest) {
    testOutbox.push(message);
    return true;
  }

  if (!env.BREVO_API_KEY) {
    logger.info(
      { to: message.to, subject: message.subject, text: message.text },
      "Email not sent (BREVO_API_KEY not set)",
    );
    return false;
  }

  try {
    const res = await fetch(BREVO_URL, {
      method: "POST",
      headers: {
        "api-key": env.BREVO_API_KEY,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: { email: env.EMAIL_FROM_ADDRESS, name: env.EMAIL_FROM_NAME },
        to: Array.isArray(message.to) ? message.to : [message.to],
        subject: message.subject,
        htmlContent: message.html,
        ...(message.text ? { textContent: message.text } : {}),
        ...(message.attachments?.length ? { attachment: message.attachments } : {}),
        ...(message.tags?.length ? { tags: message.tags } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      logger.error({ status: res.status, body: await res.text() }, "Brevo rejected email");
      return false;
    }
    return true;
  } catch (err) {
    logger.error({ err }, "Failed to send email");
    return false;
  }
}
