import { createHmac, randomInt } from "node:crypto";
import type { Server } from "node:http";
import express from "express";

/**
 * A stand-in for Paystack's API and hosted checkout, for automated tests and
 * the E2E stack only (real Paystack can't call a webhook on localhost).
 * It mirrors the parts we use: initialize, verify, refund, a checkout page,
 * and signed charge.success webhooks.
 */

interface FakeTransaction {
  id: number;
  reference: string;
  amount: number;
  currency: string;
  email: string;
  status: "abandoned" | "success" | "failed";
  callbackUrl: string;
  channel: string;
  paidAt?: string;
  refunded: boolean;
}

export interface FakePaystack {
  url: string;
  transactions: Map<string, FakeTransaction>;
  /** Simulates the customer paying (optionally a different amount). */
  pay(
    reference: string,
    overrides?: Partial<Pick<FakeTransaction, "amount" | "currency">>,
  ): FakeTransaction;
  /** A webhook body and a valid signature for it. */
  signed(payload: unknown): { body: string; signature: string };
  close(): Promise<void>;
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function startFakePaystack(opts: {
  port: number;
  secretKey: string;
  /** Where to POST charge.success when someone pays on the checkout page. */
  webhookUrl?: string;
}): Promise<FakePaystack> {
  if (process.env.NODE_ENV === "production")
    throw new Error("fake Paystack can't run in production");
  const transactions = new Map<string, FakeTransaction>();
  const base = `http://127.0.0.1:${opts.port}`;
  const sign = (body: string) => createHmac("sha512", opts.secretKey).update(body).digest("hex");

  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));

  const authed: express.RequestHandler = (req, res, next) => {
    if (req.get("authorization") !== `Bearer ${opts.secretKey}`) {
      res.status(401).json({ status: false, message: "Invalid key" });
      return;
    }
    next();
  };

  app.post("/transaction/initialize", authed, (req, res) => {
    const b = req.body as Record<string, string>;
    if (!b.email || !b.amount || !b.reference) {
      res.status(400).json({ status: false, message: "Missing params" });
      return;
    }
    if (transactions.has(b.reference)) {
      res.status(400).json({ status: false, message: "Duplicate Transaction Reference" });
      return;
    }
    transactions.set(b.reference, {
      id: randomInt(1_000_000_000),
      reference: b.reference,
      amount: Number(b.amount),
      currency: b.currency ?? "NGN",
      email: b.email,
      status: "abandoned",
      callbackUrl: b.callback_url ?? "",
      channel: "card",
      refunded: false,
    });
    res.json({
      status: true,
      message: "Authorization URL created",
      data: {
        authorization_url: `${base}/checkout/${encodeURIComponent(b.reference)}`,
        access_code: "fake",
        reference: b.reference,
      },
    });
  });

  app.get("/transaction/verify/:reference", authed, (req, res) => {
    const tx = transactions.get(req.params.reference as string);
    if (!tx) {
      res.status(400).json({ status: false, message: "Transaction reference not found" });
      return;
    }
    res.json({
      status: true,
      message: "Verification successful",
      data: {
        id: tx.id,
        status: tx.status,
        reference: tx.reference,
        amount: tx.amount,
        currency: tx.currency,
        channel: tx.channel,
        paid_at: tx.paidAt ?? null,
      },
    });
  });

  app.post("/refund", authed, (req, res) => {
    const b = req.body as { transaction?: string };
    const tx = b.transaction ? transactions.get(b.transaction) : undefined;
    if (!tx || tx.status !== "success") {
      res.status(400).json({ status: false, message: "Transaction not found or not successful" });
      return;
    }
    if (tx.refunded) {
      res.status(400).json({ status: false, message: "Transaction has been fully reversed" });
      return;
    }
    tx.refunded = true;
    res.json({
      status: true,
      message: "Refund has been queued for processing",
      data: { id: randomInt(1_000_000), status: "pending", amount: tx.amount },
    });
  });

  // Hosted checkout stand-in.
  app.get("/checkout/:reference", (req, res) => {
    const tx = transactions.get(req.params.reference as string);
    if (!tx) {
      res.status(404).send("Unknown transaction");
      return;
    }
    res.type("html").send(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Test Paystack checkout</title></head>
<body style="font-family:sans-serif;padding:24px;max-width:420px;margin:auto">
<h1>Test Paystack checkout</h1>
<p>Paying <strong>${escape(tx.currency)} ${(tx.amount / 100).toLocaleString("en-NG")}</strong> as ${escape(tx.email)}</p>
<form method="post" action="/checkout/${encodeURIComponent(tx.reference)}/pay"><button type="submit">Pay now</button></form>
</body></html>`);
  });

  app.post("/checkout/:reference/pay", async (req, res) => {
    const tx = transactions.get(req.params.reference as string);
    if (!tx) {
      res.status(404).send("Unknown transaction");
      return;
    }
    fake.pay(tx.reference);
    if (opts.webhookUrl) {
      const { body, signature } = fake.signed({
        event: "charge.success",
        data: {
          id: tx.id,
          reference: tx.reference,
          amount: tx.amount,
          currency: tx.currency,
          status: "success",
        },
      });
      await fetch(opts.webhookUrl, {
        method: "POST",
        headers: { "content-type": "application/json", "x-paystack-signature": signature },
        body,
      }).catch(() => undefined);
    }
    const back = new URL(tx.callbackUrl);
    back.searchParams.set("trxref", tx.reference);
    back.searchParams.set("reference", tx.reference);
    res.redirect(303, back.toString());
  });

  const server: Server = await new Promise((resolve) => {
    const s = app.listen(opts.port, "127.0.0.1", () => resolve(s));
  });

  const fake: FakePaystack = {
    url: base,
    transactions,
    pay(reference, overrides = {}) {
      const tx = transactions.get(reference);
      if (!tx) throw new Error(`unknown reference ${reference}`);
      Object.assign(tx, { status: "success", paidAt: new Date().toISOString() }, overrides);
      return tx;
    },
    signed(payload) {
      const body = JSON.stringify(payload);
      return { body, signature: sign(body) };
    },
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
  return fake;
}
