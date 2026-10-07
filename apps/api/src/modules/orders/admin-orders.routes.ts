import { Router } from "express";
import type { QueryFilter } from "mongoose";
import { z } from "zod";
import {
  adminOrderQuerySchema,
  couponInputSchema,
  deliveryZoneInputSchema,
  fulfilmentUpdateSchema,
  objectIdSchema,
  orderNoteSchema,
  refundSchema,
  type AdminOrderQuery,
  type CouponInputParsed,
  type DeliveryZoneInput,
} from "@dtp/shared";
import { badRequest, conflict, notFound } from "../../lib/errors.js";
import { adminOnly } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { escapeRegex } from "../catalog/search.js";
import { CouponModel, toCoupon } from "../checkout/coupon.model.js";
import { DeliveryZoneModel, toDeliveryZone } from "../checkout/delivery-zone.model.js";
import { UserModel } from "../users/user.model.js";
import { transferProofUrl } from "../uploads/proof-storage.js";
import { toAdminOrder } from "./order.mapper.js";
import { type Order, OrderModel } from "./order.model.js";
import { addOrderNote, refundOrder, updateFulfilment } from "./fulfilment.service.js";
import { cancelUnpaidOrder, expireOverdueOrders, markOrderPaid } from "./order.service.js";

const idParams = z.object({ id: objectIdSchema });

export async function staffName(userId: string): Promise<string> {
  const u = await UserModel.findById(userId, { name: 1, email: 1 }).lean();
  return u ? `${u.name} <${u.email}>` : userId;
}

/** Mounted under /admin (staff or admin). */
export function adminOrdersRouter(): Router {
  const router = Router();

  /* Orders */
  router.get("/orders", validate({ query: adminOrderQuerySchema }), async (req, res) => {
    const q = req.query as unknown as AdminOrderQuery;
    await expireOverdueOrders();
    const filter: QueryFilter<Order> = {};
    if (q.paymentStatus) filter.paymentStatus = q.paymentStatus;
    if (q.fulfilmentStatus) filter.fulfilmentStatus = q.fulfilmentStatus;
    if (q.q) {
      const re = new RegExp(escapeRegex(q.q), "i");
      filter.$or = [
        { reference: re },
        { "customer.name": re },
        { "customer.email": re },
        { "customer.phone": re },
      ];
    }
    const [docs, total] = await Promise.all([
      OrderModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((q.page - 1) * q.limit)
        .limit(q.limit),
      OrderModel.countDocuments(filter),
    ]);
    res.json({
      items: docs.map(toAdminOrder),
      page: q.page,
      limit: q.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / q.limit)),
    });
  });

  router.get("/orders/:id", validate({ params: idParams }), async (req, res) => {
    const order = await OrderModel.findById(req.params.id);
    if (!order) throw notFound("Order not found");
    await expireOverdueOrders({ _id: order._id });
    res.json(toAdminOrder((await OrderModel.findById(req.params.id))!));
  });

  router.get("/orders/:id/transfer-proof", validate({ params: idParams }), async (req, res) => {
    const order = await OrderModel.findById(req.params.id);
    if (!order?.transferProof?.publicId) throw notFound("No proof uploaded for this order");
    res.set("Cache-Control", "no-store").json(
      transferProofUrl({
        publicId: order.transferProof.publicId,
        resourceType: order.transferProof.resourceType ?? "image",
        format: order.transferProof.format ?? "jpg",
      }),
    );
  });

  router.post(
    "/orders/:id/confirm-payment",
    validate({ params: idParams, body: z.object({ note: z.string().trim().max(300).optional() }) }),
    async (req, res) => {
      const existing = await OrderModel.findById(req.params.id, { paymentMethod: 1 });
      if (!existing) throw notFound("Order not found");
      if (existing.paymentMethod !== "bank_transfer") {
        throw badRequest("Card payments are confirmed automatically by Paystack.");
      }
      const { note } = req.body as { note?: string };
      const order = await markOrderPaid(req.params.id as string, {
        by: await staffName(req.auth!.sub),
        message: note ? `Bank transfer confirmed: ${note}` : "Bank transfer confirmed",
      });
      res.json(toAdminOrder(order));
    },
  );

  router.post(
    "/orders/:id/cancel",
    validate({
      params: idParams,
      body: z.object({ reason: z.string().trim().min(3, "Give a reason").max(300) }),
    }),
    async (req, res) => {
      const order = await cancelUnpaidOrder(req.params.id as string, {
        by: await staffName(req.auth!.sub),
        reason: (req.body as { reason: string }).reason,
      });
      res.json(toAdminOrder(order));
    },
  );

  router.post(
    "/orders/:id/fulfilment",
    validate({ params: idParams, body: fulfilmentUpdateSchema }),
    async (req, res) => {
      const order = await updateFulfilment(
        req.params.id as string,
        req.body as z.output<typeof fulfilmentUpdateSchema>,
        await staffName(req.auth!.sub),
      );
      res.json(toAdminOrder(order));
    },
  );

  // Money goes back to the customer, so only admins can record a refund.
  router.post(
    "/orders/:id/refund",
    adminOnly,
    validate({ params: idParams, body: refundSchema }),
    async (req, res) => {
      const order = await refundOrder(
        req.params.id as string,
        req.body as z.output<typeof refundSchema>,
        await staffName(req.auth!.sub),
      );
      res.json(toAdminOrder(order));
    },
  );

  router.post(
    "/orders/:id/notes",
    validate({ params: idParams, body: orderNoteSchema }),
    async (req, res) => {
      const order = await addOrderNote(
        req.params.id as string,
        (req.body as { message: string }).message,
        await staffName(req.auth!.sub),
      );
      res.json(toAdminOrder(order));
    },
  );

  /* Delivery zones */
  router.get("/delivery-zones", async (_req, res) => {
    const zones = await DeliveryZoneModel.find().sort({ sortOrder: 1, name: 1 });
    res.json({ items: zones.map(toDeliveryZone) });
  });
  router.post("/delivery-zones", validate({ body: deliveryZoneInputSchema }), async (req, res) => {
    res
      .status(201)
      .json(toDeliveryZone(await DeliveryZoneModel.create(req.body as DeliveryZoneInput)));
  });
  router.put(
    "/delivery-zones/:id",
    validate({ params: idParams, body: deliveryZoneInputSchema }),
    async (req, res) => {
      const zone = await DeliveryZoneModel.findByIdAndUpdate(
        req.params.id,
        req.body as DeliveryZoneInput,
        { returnDocument: "after" },
      );
      if (!zone) throw notFound();
      res.json(toDeliveryZone(zone));
    },
  );
  router.delete("/delivery-zones/:id", validate({ params: idParams }), async (req, res) => {
    const res2 = await DeliveryZoneModel.deleteOne({ _id: req.params.id });
    if (res2.deletedCount === 0) throw notFound();
    res.status(204).end();
  });

  /* Coupons */
  router.get("/coupons", async (_req, res) => {
    const coupons = await CouponModel.find().sort({ createdAt: -1 });
    res.json({ items: coupons.map(toCoupon) });
  });
  router.post("/coupons", validate({ body: couponInputSchema }), async (req, res) => {
    const input = req.body as CouponInputParsed;
    if (await CouponModel.exists({ code: input.code }))
      throw conflict("That code already exists.", { code: "Already exists" });
    res.status(201).json(toCoupon(await CouponModel.create(input)));
  });
  router.put(
    "/coupons/:id",
    validate({ params: idParams, body: couponInputSchema }),
    async (req, res) => {
      const input = req.body as CouponInputParsed;
      if (await CouponModel.exists({ code: input.code, _id: { $ne: req.params.id } })) {
        throw conflict("That code already exists.", { code: "Already exists" });
      }
      const coupon = await CouponModel.findById(req.params.id);
      if (!coupon) throw notFound();
      // Unset optional limits that were cleared in the form.
      coupon.set({
        maxDiscount: undefined,
        startsAt: undefined,
        endsAt: undefined,
        usageLimit: undefined,
        ...input,
      });
      await coupon.save();
      res.json(toCoupon(coupon));
    },
  );
  router.delete("/coupons/:id", validate({ params: idParams }), async (req, res) => {
    const coupon = await CouponModel.findById(req.params.id);
    if (!coupon) throw notFound();
    if ((coupon.usedCount ?? 0) > 0) {
      throw conflict("This code has been used on orders. Turn it off instead of deleting it.");
    }
    await coupon.deleteOne();
    res.status(204).end();
  });

  return router;
}
