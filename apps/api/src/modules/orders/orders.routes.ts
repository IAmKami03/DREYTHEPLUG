import { Router, type Request, type RequestHandler } from "express";
import multer from "multer";
import { z } from "zod";
import {
  orderReferenceSchema,
  placeOrderSchema,
  trackOrderSchema,
  type OrderView,
  type PlaceOrderInput,
} from "@dtp/shared";
import { badRequest, AppError } from "../../lib/errors.js";
import { optionalAuth, requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { env } from "../../config/env.js";
import { startPaystackPayment } from "../payments/paystack.service.js";
import { buildReceiptPdf } from "../receipts/receipt-pdf.js";
import { getSettings } from "../settings/settings.service.js";
import { PROOF_MAX_BYTES, sniffProofType, storeTransferProof } from "../uploads/proof-storage.js";
import { trackOrder } from "./fulfilment.service.js";
import { toOrder, toTrackedOrder } from "./order.mapper.js";
import { OrderModel, type OrderDoc } from "./order.model.js";
import {
  assertAcceptsProof,
  attachTransferProof,
  bankAccountsOf,
  businessInfo,
  getOrderForViewer,
  placeOrder,
} from "./order.service.js";

const refParams = z.object({ ref: orderReferenceSchema });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: PROOF_MAX_BYTES, files: 1, fields: 5 },
});

/** Guests prove ownership with the token from their confirmation link/email. */
function viewerOf(req: Request) {
  const header = req.get("x-order-token");
  const query = typeof req.query.token === "string" ? req.query.token : undefined;
  const token = header ?? query;
  return {
    ...(req.auth?.sub ? { userId: req.auth.sub } : {}),
    ...(token ? { token } : {}),
    isStaff: req.auth?.role === "staff" || req.auth?.role === "admin",
  };
}

async function orderView(order: OrderDoc): Promise<OrderView> {
  const awaiting = ["awaiting_payment", "proof_uploaded"].includes(order.paymentStatus);
  return {
    order: toOrder(order),
    ...(order.paymentMethod === "bank_transfer" && awaiting
      ? { bankAccounts: bankAccountsOf(await getSettings()) }
      : {}),
    ...(order.paymentMethod === "paystack" ? { cardPaymentAvailable: env.paystackReady } : {}),
  };
}

export function ordersRouter(checkoutLimiter: RequestHandler): Router {
  const router = Router();

  router.post(
    "/orders",
    checkoutLimiter,
    optionalAuth,
    validate({ body: placeOrderSchema }),
    async (req, res) => {
      const placed = await placeOrder(
        req.body as PlaceOrderInput & { items: never },
        req.auth?.sub,
      );
      res.status(201).json(placed);
    },
  );

  router.get(
    "/orders/mine",
    requireAuth,
    validate({ query: z.object({ page: z.coerce.number().int().min(1).default(1) }) }),
    async (req, res) => {
      const { page } = req.query as unknown as { page: number };
      const filter = { user: req.auth!.sub };
      const [docs, total] = await Promise.all([
        OrderModel.find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * 10)
          .limit(10),
        OrderModel.countDocuments(filter),
      ]);
      res.json({
        items: docs.map(toOrder),
        page,
        limit: 10,
        total,
        totalPages: Math.max(1, Math.ceil(total / 10)),
      });
    },
  );

  // Guests look up progress with the reference and the email used at checkout.
  router.post(
    "/orders/track",
    checkoutLimiter,
    validate({ body: trackOrderSchema }),
    async (req, res) => {
      const { reference, email } = req.body as z.output<typeof trackOrderSchema>;
      const order = await trackOrder(reference, email);
      res.set("Cache-Control", "no-store").json({ order: toTrackedOrder(order) });
    },
  );

  router.get("/orders/:ref", optionalAuth, validate({ params: refParams }), async (req, res) => {
    const order = await getOrderForViewer(req.params.ref as string, viewerOf(req));
    res.set("Cache-Control", "no-store").json(await orderView(order));
  });

  router.post(
    "/orders/:ref/transfer-proof",
    checkoutLimiter,
    optionalAuth,
    validate({ params: refParams }),
    // Check access before accepting the file, so strangers can't make us buffer uploads.
    async (req, res, next) => {
      const order = await getOrderForViewer(req.params.ref as string, viewerOf(req));
      assertAcceptsProof(order);
      res.locals.order = order;
      next();
    },
    upload.single("file"),
    async (req, res) => {
      const order = res.locals.order as OrderDoc;
      const file = req.file;
      if (!file) throw badRequest("Choose a file to upload.", { file: "Choose a file" });
      const type = sniffProofType(file.buffer);
      if (!type) {
        throw new AppError(415, "UNSUPPORTED_FILE", "Upload a JPG, PNG, WebP or PDF file.", {
          file: "Upload a JPG, PNG, WebP or PDF file",
        });
      }
      const stored = await storeTransferProof(file.buffer, type, order.reference);
      const updated = await attachTransferProof(order, { ...stored, contentType: type });
      res.json(await orderView(updated));
    },
  );

  // Starts (or restarts) a card payment and returns Paystack's checkout URL.
  router.post(
    "/orders/:ref/paystack",
    checkoutLimiter,
    optionalAuth,
    validate({ params: refParams }),
    async (req, res) => {
      const order = await getOrderForViewer(req.params.ref as string, viewerOf(req));
      res.set("Cache-Control", "no-store").json(await startPaystackPayment(order));
    },
  );

  router.get(
    "/orders/:ref/receipt.pdf",
    optionalAuth,
    validate({ params: refParams }),
    async (req, res) => {
      const order = await getOrderForViewer(req.params.ref as string, viewerOf(req));
      if (order.paymentStatus !== "paid")
        throw badRequest("A receipt is available once payment is confirmed.");
      const pdf = await buildReceiptPdf(order, businessInfo(await getSettings()));
      res
        .type("application/pdf")
        .set("Cache-Control", "private, no-store")
        .attachment(`${order.receipt?.number ?? order.reference}.pdf`)
        .send(pdf);
    },
  );

  return router;
}
