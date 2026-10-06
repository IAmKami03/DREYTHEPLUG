import { Router } from "express";
import { z } from "zod";
import {
  cartItemsSchema,
  quoteRequestSchema,
  type CartItem,
  type CheckoutSettings,
  type QuoteRequest,
} from "@dtp/shared";
import { env } from "../../config/env.js";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enabledPaymentMethods, getSettings } from "../settings/settings.service.js";
import { CartModel } from "./cart.model.js";
import { DeliveryZoneModel, toDeliveryZone } from "./delivery-zone.model.js";
import { normaliseItems, priceCart } from "./pricing.js";

export function checkoutRouter(): Router {
  const router = Router();

  router.get("/checkout/settings", async (_req, res) => {
    const [settings, zones] = await Promise.all([
      getSettings(),
      DeliveryZoneModel.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }),
    ]);
    const body: CheckoutSettings = {
      currency: env.CURRENCY,
      paymentMethods: enabledPaymentMethods(settings),
      transferWindowHours: settings.transferWindowHours ?? 24,
      ...(settings.freeDeliveryThreshold != null
        ? { freeDeliveryThreshold: settings.freeDeliveryThreshold }
        : {}),
      pickup: {
        enabled: settings.pickup?.enabled ?? false,
        address: settings.pickup?.address ?? "",
        hours: settings.pickup?.hours ?? "",
      },
      zones: zones.map(toDeliveryZone),
    };
    res.json(body);
  });

  router.post("/checkout/quote", validate({ body: quoteRequestSchema }), async (req, res) => {
    const { items, ...options } = req.body as QuoteRequest;
    const { quote } = await priceCart(items, options, await getSettings());
    res.json(quote);
  });

  /* Saved cart for signed-in customers. */
  router.get("/cart", requireAuth, async (req, res) => {
    const cart = await CartModel.findOne({ user: req.auth!.sub }).lean();
    res.json({
      items: (cart?.items ?? []).map((i) => ({
        ...i,
        productId: i.productId.toString(),
        variantId: i.variantId.toString(),
      })),
    });
  });

  router.put(
    "/cart",
    requireAuth,
    validate({ body: z.object({ items: cartItemsSchema }) }),
    async (req, res) => {
      const items = normaliseItems((req.body as { items: CartItem[] }).items);
      await CartModel.updateOne({ user: req.auth!.sub }, { $set: { items } }, { upsert: true });
      res.json({ items });
    },
  );

  /** On sign-in: combine the guest cart from this browser with the saved one. */
  router.post(
    "/cart/merge",
    requireAuth,
    validate({ body: z.object({ items: cartItemsSchema }) }),
    async (req, res) => {
      const saved = await CartModel.findOne({ user: req.auth!.sub }).lean();
      const savedItems: CartItem[] = (saved?.items ?? []).map((i) => ({
        productId: i.productId.toString(),
        variantId: i.variantId.toString(),
        quantity: i.quantity,
      }));
      const items = normaliseItems([
        ...savedItems,
        ...(req.body as { items: CartItem[] }).items,
      ]).slice(0, 30);
      await CartModel.updateOne({ user: req.auth!.sub }, { $set: { items } }, { upsert: true });
      res.json({ items });
    },
  );

  return router;
}
