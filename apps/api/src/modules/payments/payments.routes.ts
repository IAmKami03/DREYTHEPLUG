import { Router } from "express";
import { logger } from "../../lib/logger.js";
import { handlePaystackWebhook } from "./paystack.service.js";

export function paymentsRouter(): Router {
  const router = Router();

  /**
   * Paystack webhook (set this URL in the Paystack dashboard). No cookies or
   * Origin: it's authenticated by the HMAC signature over the raw body.
   * 200 tells Paystack to stop retrying; errors return 5xx so it retries.
   */
  router.post("/payments/paystack/webhook", async (req, res) => {
    const outcome = await handlePaystackWebhook(
      req.rawBody,
      req.get("x-paystack-signature"),
      (req.body ?? {}) as Record<string, never>,
    );
    logger.info({ event: (req.body as { event?: string })?.event, outcome }, "Paystack webhook");
    res.json({ received: true });
  });

  return router;
}
