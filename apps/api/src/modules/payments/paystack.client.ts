import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";

/**
 * Minimal Paystack REST client (https://paystack.com/docs/api/). Amounts are
 * in the currency's subunit (kobo), the same unit we store.
 */

export class PaystackError extends AppError {
  constructor(message: string, status = 502) {
    super(status, "PAYSTACK_ERROR", message);
  }
}

interface Envelope<T> {
  status: boolean;
  message: string;
  data: T;
}

async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  if (!env.PAYSTACK_SECRET_KEY) throw new PaystackError("Paystack isn't configured.", 503);
  let res: Response;
  try {
    res = await fetch(`${env.PAYSTACK_BASE_URL.replace(/\/$/, "")}${path}`, {
      method: init.method ?? "GET",
      headers: {
        authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
        accept: "application/json",
        ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
      },
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new PaystackError("We couldn't reach Paystack. Please try again in a moment.");
  }
  const body = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!res.ok || !body?.status) {
    throw new PaystackError(
      body?.message ?? `Paystack returned ${res.status}`,
      res.status >= 500 ? 502 : 400,
    );
  }
  return body.data;
}

export interface InitializeInput {
  email: string;
  amount: number;
  currency: string;
  reference: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
}

export async function initializeTransaction(input: InitializeInput) {
  const data = await call<{ authorization_url: string; access_code: string; reference: string }>(
    "/transaction/initialize",
    {
      method: "POST",
      body: {
        email: input.email,
        amount: String(input.amount),
        currency: input.currency,
        reference: input.reference,
        callback_url: input.callbackUrl,
        metadata: JSON.stringify(input.metadata),
      },
    },
  );
  return { authorizationUrl: data.authorization_url, reference: data.reference };
}

export interface VerifiedTransaction {
  id: number;
  status: string;
  reference: string;
  amount: number;
  currency: string;
  channel?: string;
  paidAt?: string;
}

export async function verifyTransaction(reference: string): Promise<VerifiedTransaction> {
  const d = await call<{
    id: number;
    status: string;
    reference: string;
    amount: number;
    currency: string;
    channel?: string;
    paid_at?: string | null;
  }>(`/transaction/verify/${encodeURIComponent(reference)}`);
  return {
    id: d.id,
    status: d.status,
    reference: d.reference,
    amount: d.amount,
    currency: d.currency,
    ...(d.channel ? { channel: d.channel } : {}),
    ...(d.paid_at ? { paidAt: d.paid_at } : {}),
  };
}

export async function createRefund(input: {
  transaction: string;
  amount: number;
  customerNote: string;
  merchantNote: string;
}) {
  const d = await call<{ id: number; status: string }>("/refund", {
    method: "POST",
    body: {
      transaction: input.transaction,
      amount: input.amount,
      customer_note: input.customerNote,
      merchant_note: input.merchantNote,
    },
  });
  return { id: String(d.id), status: d.status };
}

/** x-paystack-signature is an HMAC-SHA512 of the raw request body, keyed with the secret key. */
export function signatureIsValid(rawBody: Buffer | undefined, signature: string | undefined) {
  if (!rawBody || !signature || !env.PAYSTACK_SECRET_KEY) return false;
  const expected = createHmac("sha512", env.PAYSTACK_SECRET_KEY).update(rawBody).digest();
  const given = Buffer.from(signature, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
