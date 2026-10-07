import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import type { AdminOrder } from "@dtp/shared";
import { flushBackground } from "../src/lib/background.js";
import { testOutbox } from "../src/modules/email/mailer.js";
import { OrderModel } from "../src/modules/orders/order.model.js";
import {
  address,
  configureSettings,
  customer,
  item,
  makeProduct,
  makeZone,
  placeOrder,
  stockOf,
} from "./checkout-helpers.js";
import { ORIGIN, makeApp, signedInAs } from "./helpers.js";

const app = makeApp();
const emails = (tag: string) => testOutbox.filter((m) => m.tags?.includes(tag));

beforeEach(async () => {
  await configureSettings();
});

/** A paid bank-transfer order (2 units of a 5-stock product) plus a staff and an admin agent. */
async function paidOrder(deliveryMethod: "delivery" | "pickup" = "delivery") {
  const product = await makeProduct([{ price: 100_000_00, stock: 5 }], "Galaxy Test");
  const zone = await makeZone(300_000);
  const placed = await placeOrder(app, {
    items: [item(product, 2)],
    ...(deliveryMethod === "delivery"
      ? { deliveryMethod, deliveryZoneId: zone._id.toString(), address }
      : { deliveryMethod }),
  });
  expect(placed.status).toBe(201);
  const staff = await signedInAs(app, "staff");
  const admin = await signedInAs(app, "admin");
  const id = placed.body.order.id;
  const confirmed = await staff.post(`/api/v1/admin/orders/${id}/confirm-payment`).send({});
  expect(confirmed.status).toBe(200);
  await flushBackground();
  testOutbox.length = 0;
  return { product, id, reference: placed.body.order.reference as string, staff, admin };
}

describe("fulfilment", () => {
  it("ships with tracking, then delivers, emailing the customer each time", async () => {
    const { id, staff } = await paidOrder();

    const shipped = await staff.post(`/api/v1/admin/orders/${id}/fulfilment`).send({
      status: "shipped",
      carrier: "GIG Logistics",
      trackingNumber: "GIG123",
      trackingUrl: "https://giglogistics.com/track/GIG123",
    });
    expect(shipped.status).toBe(200);
    expect(shipped.body).toMatchObject({
      fulfilmentStatus: "shipped",
      carrier: "GIG Logistics",
      trackingNumber: "GIG123",
    });
    expect(shipped.body.shippedAt).toBeTruthy();
    await flushBackground();
    const [mail] = emails("order-shipped");
    expect(mail?.to).toEqual({ email: customer.email, name: customer.name });
    expect(mail?.html).toContain("GIG123");
    expect(mail?.html).toContain("https://giglogistics.com/track/GIG123");

    const delivered = await staff
      .post(`/api/v1/admin/orders/${id}/fulfilment`)
      .send({ status: "delivered" });
    expect(delivered.body.fulfilmentStatus).toBe("delivered");
    await flushBackground();
    expect(emails("order-delivered")).toHaveLength(1);

    // Nothing comes after delivered.
    const again = await staff
      .post(`/api/v1/admin/orders/${id}/fulfilment`)
      .send({ status: "delivered" });
    expect(again.status).toBe(409);
  });

  it("marks pickup orders ready, then collected", async () => {
    const { id, staff } = await paidOrder("pickup");
    const shipped = await staff
      .post(`/api/v1/admin/orders/${id}/fulfilment`)
      .send({ status: "shipped", carrier: "Rider" });
    expect(shipped.status).toBe(409);

    const ready = await staff
      .post(`/api/v1/admin/orders/${id}/fulfilment`)
      .send({ status: "ready_for_pickup" });
    expect(ready.body.fulfilmentStatus).toBe("ready_for_pickup");
    await flushBackground();
    expect(emails("order-ready-for-pickup")[0]?.subject).toMatch(/ready for pickup/);

    const collected = await staff
      .post(`/api/v1/admin/orders/${id}/fulfilment`)
      .send({ status: "delivered" });
    expect(collected.body.history.at(-1).message).toBe("Collected from the store");
  });

  it("won't fulfil unpaid orders and requires a courier to ship", async () => {
    const product = await makeProduct([{ price: 50_000_00, stock: 3 }]);
    const placed = await placeOrder(app, { items: [item(product)], deliveryMethod: "pickup" });
    const staff = await signedInAs(app, "staff");
    const id = placed.body.order.id;

    const unpaid = await staff
      .post(`/api/v1/admin/orders/${id}/fulfilment`)
      .send({ status: "ready_for_pickup" });
    expect(unpaid.status).toBe(409);
    expect(unpaid.body.error.message).toMatch(/Confirm payment/);

    const noCarrier = await staff
      .post(`/api/v1/admin/orders/${id}/fulfilment`)
      .send({ status: "shipped" });
    expect(noCarrier.status).toBe(400);
    expect(noCarrier.body.error.fields.carrier).toBeTruthy();
  });

  it("sends one shipped email when two staff click at the same time", async () => {
    const { id, staff, admin } = await paidOrder();
    const body = { status: "shipped", carrier: "Rider" };
    const results = await Promise.all([
      staff.post(`/api/v1/admin/orders/${id}/fulfilment`).send(body),
      admin.post(`/api/v1/admin/orders/${id}/fulfilment`).send(body),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    await flushBackground();
    expect(emails("order-shipped")).toHaveLength(1);
  });
});

describe("refunds", () => {
  it("are admin-only", async () => {
    const { id, staff } = await paidOrder();
    const res = await staff
      .post(`/api/v1/admin/orders/${id}/refund`)
      .send({ reason: "Customer changed their mind" });
    expect(res.status).toBe(403);
  });

  it("refund a paid order, restock it once, reverse sales and email the customer", async () => {
    const { id, admin, product } = await paidOrder();
    expect(await stockOf(product._id)).toMatchObject({ variant: 3, sales: 2 });

    const res = await admin.post(`/api/v1/admin/orders/${id}/refund`).send({
      reason: "Item no longer needed",
      restock: true,
      reference: "GTB-998877",
    });
    expect(res.status).toBe(200);
    const order = res.body as AdminOrder;
    expect(order).toMatchObject({ paymentStatus: "refunded", fulfilmentStatus: "cancelled" });
    expect(order.refund).toMatchObject({
      amount: order.total,
      reason: "Item no longer needed",
      reference: "GTB-998877",
      restocked: true,
    });
    expect(await stockOf(product._id)).toMatchObject({ variant: 5, total: 5, sales: 0 });

    await flushBackground();
    const [mail] = emails("order-refunded");
    expect(mail?.html).toContain("Item no longer needed");
    // The internal transfer reference stays internal.
    expect(mail?.html).not.toContain("GTB-998877");

    // A second refund is refused and doesn't touch stock again.
    const again = await admin.post(`/api/v1/admin/orders/${id}/refund`).send({ reason: "Again" });
    expect(again.status).toBe(409);
    expect(await stockOf(product._id)).toMatchObject({ variant: 5 });
  });

  it("can leave faulty returns out of stock, and keeps delivered orders delivered", async () => {
    const { id, admin, staff, product } = await paidOrder();
    await staff.post(`/api/v1/admin/orders/${id}/fulfilment`).send({ status: "delivered" });
    const res = await admin
      .post(`/api/v1/admin/orders/${id}/refund`)
      .send({ reason: "Faulty screen", restock: false });
    expect(res.body).toMatchObject({ paymentStatus: "refunded", fulfilmentStatus: "delivered" });
    expect(await stockOf(product._id)).toMatchObject({ variant: 3, sales: 0 });
  });

  it("can't refund an unpaid order", async () => {
    const product = await makeProduct([{ price: 50_000_00, stock: 3 }]);
    const placed = await placeOrder(app, { items: [item(product)], deliveryMethod: "pickup" });
    const admin = await signedInAs(app, "admin");
    const res = await admin
      .post(`/api/v1/admin/orders/${placed.body.order.id}/refund`)
      .send({ reason: "Test" });
    expect(res.status).toBe(409);
  });
});

describe("internal notes", () => {
  it("are visible to staff but never to the customer", async () => {
    const product = await makeProduct([{ price: 50_000_00, stock: 3 }]);
    const placed = await placeOrder(app, { items: [item(product)], deliveryMethod: "pickup" });
    const staff = await signedInAs(app, "staff");
    const { id, reference } = placed.body.order;

    const noted = await staff
      .post(`/api/v1/admin/orders/${id}/notes`)
      .send({ message: "Customer called, paying tomorrow" });
    expect(noted.body.history.at(-1)).toMatchObject({
      type: "note",
      message: "Customer called, paying tomorrow",
    });
    expect(noted.body.history.at(-1).by).toMatch(/Test staff/);

    const mine = await request(app)
      .get(`/api/v1/orders/${reference}`)
      .set("x-order-token", placed.body.accessToken);
    expect(mine.status).toBe(200);
    expect(JSON.stringify(mine.body)).not.toContain("paying tomorrow");
  });
});

describe("order tracking", () => {
  const track = (body: object) =>
    request(app).post("/api/v1/orders/track").set("Origin", ORIGIN).send(body);

  it("shows progress for the right reference and email, without personal details", async () => {
    const { reference, staff, id } = await paidOrder();
    await staff
      .post(`/api/v1/admin/orders/${id}/fulfilment`)
      .send({ status: "shipped", carrier: "GIG Logistics", trackingNumber: "GIG777" });

    const res = await track({ reference: reference.toLowerCase(), email: " CHIDI@example.com " });
    expect(res.status).toBe(200);
    expect(res.body.order).toMatchObject({
      reference,
      paymentStatus: "paid",
      fulfilmentStatus: "shipped",
      carrier: "GIG Logistics",
      trackingNumber: "GIG777",
    });
    const json = JSON.stringify(res.body);
    expect(json).not.toContain(address.line1);
    expect(json).not.toContain(customer.phone);
    expect(res.body.order.customer).toBeUndefined();
  });

  it("gives the same answer for a wrong email and an unknown reference", async () => {
    const { reference } = await paidOrder();
    const wrongEmail = await track({ reference, email: "someone@example.com" });
    const unknown = await track({ reference: "DTP-ZZZZZZ", email: customer.email });
    expect(wrongEmail.status).toBe(404);
    expect(unknown.status).toBe(404);
    expect(wrongEmail.body).toEqual(unknown.body);
  });

  it("applies lazy expiry before answering", async () => {
    const product = await makeProduct([{ price: 50_000_00, stock: 3 }]);
    const placed = await placeOrder(app, { items: [item(product)], deliveryMethod: "pickup" });
    await OrderModel.updateOne(
      { _id: placed.body.order.id },
      { $set: { expiresAt: new Date(Date.now() - 1000) } },
    );
    const res = await track({ reference: placed.body.order.reference, email: customer.email });
    expect(res.body.order.paymentStatus).toBe("expired");
  });
});
