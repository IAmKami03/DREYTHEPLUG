import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { MAX_SAVED_ADDRESSES, type SavedAddress } from "@dtp/shared";
import { ProductModel } from "../src/modules/catalog/product.model.js";
import {
  address,
  configureSettings,
  item,
  makeProduct,
  makeZone,
  placeOrder,
} from "./checkout-helpers.js";
import { agentFor, makeApp, signedInAs } from "./helpers.js";

const app = makeApp();

const home = {
  label: "Home",
  fullName: "Ada Obi",
  phone: "08031234567",
  line1: "5 Admiralty Way",
  city: "Lekki",
  state: "Lagos",
};

beforeEach(async () => {
  await configureSettings();
});

describe("account access", () => {
  it("needs a signed-in user", async () => {
    for (const path of ["/addresses", "/wishlist"]) {
      expect((await request(app).get(`/api/v1/account${path}`)).status).toBe(401);
    }
  });
});

describe("profile", () => {
  it("updates the name and removes the phone number when cleared", async () => {
    const agent = await signedInAs(app);
    const res = await agent
      .patch("/api/v1/account/profile")
      .send({ name: " Ada Obi-Eze ", phone: "08031234567" });
    expect(res.body.user).toMatchObject({ name: "Ada Obi-Eze", phone: "08031234567" });
    const cleared = await agent.patch("/api/v1/account/profile").send({ name: "Ada", phone: "" });
    expect(cleared.body.user.phone).toBeUndefined();
  });

  it("changes the password, keeping this device signed in and signing out others", async () => {
    const email = "pw@example.com";
    const device1 = agentFor(app);
    await device1
      .post("/api/v1/auth/register")
      .send({ name: "Pat", email, password: "Original123" });
    const device2 = agentFor(app);
    await device2.post("/api/v1/auth/login").send({ email, password: "Original123" });

    const wrong = await device1
      .post("/api/v1/account/password")
      .send({ currentPassword: "Nope12345", newPassword: "Brandnew123" });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.fields.currentPassword).toBeTruthy();

    const ok = await device1
      .post("/api/v1/account/password")
      .send({ currentPassword: "Original123", newPassword: "Brandnew123" });
    expect(ok.status).toBe(200);
    expect((await device1.get("/api/v1/auth/me")).status).toBe(200);
    // The other device's refresh token is revoked.
    expect((await device2.post("/api/v1/auth/refresh")).status).toBe(401);

    const login = await agentFor(app)
      .post("/api/v1/auth/login")
      .send({ email, password: "Brandnew123" });
    expect(login.status).toBe(200);
  });
});

describe("saved addresses", () => {
  it("adds, edits and deletes addresses, always keeping one default", async () => {
    const agent = await signedInAs(app);
    const first = await agent.post("/api/v1/account/addresses").send(home);
    expect(first.status).toBe(201);
    expect(first.body.items[0]).toMatchObject({ label: "Home", isDefault: true });

    const second = await agent
      .post("/api/v1/account/addresses")
      .send({ ...home, label: "Office", line1: "1 Broad Street", isDefault: true });
    const items = second.body.items as SavedAddress[];
    expect(items.map((a) => [a.label, a.isDefault])).toEqual([
      ["Home", false],
      ["Office", true],
    ]);

    const office = items[1]!;
    const edited = await agent
      .put(`/api/v1/account/addresses/${office.id}`)
      .send({ ...home, label: "Work", line1: "2 Broad Street" });
    expect(edited.body.items[1]).toMatchObject({ label: "Work", line1: "2 Broad Street" });

    const afterDelete = await agent.delete(`/api/v1/account/addresses/${office.id}`);
    expect(afterDelete.body.items).toHaveLength(1);
    expect(afterDelete.body.items[0].isDefault).toBe(true);
  });

  it(`stops at ${MAX_SAVED_ADDRESSES} addresses`, async () => {
    const agent = await signedInAs(app);
    for (let i = 0; i < MAX_SAVED_ADDRESSES; i++) {
      await agent.post("/api/v1/account/addresses").send({ ...home, line1: `${i + 1} Main Road` });
    }
    const extra = await agent.post("/api/v1/account/addresses").send(home);
    expect(extra.status).toBe(409);
  });

  it("can't touch another user's address", async () => {
    const owner = await signedInAs(app);
    const { body } = await owner.post("/api/v1/account/addresses").send(home);
    const stranger = await signedInAs(app);
    const res = await stranger.delete(`/api/v1/account/addresses/${body.items[0].id}`);
    expect(res.status).toBe(404);
    expect((await owner.get("/api/v1/account/addresses")).body.items).toHaveLength(1);
  });

  it("saves the checkout address when asked, once", async () => {
    const agent = await signedInAs(app);
    const product = await makeProduct([{ price: 10_000_00, stock: 5 }]);
    const zone = await makeZone();
    const order = {
      items: [item(product)],
      deliveryMethod: "delivery" as const,
      deliveryZoneId: zone._id.toString(),
      address,
      saveAddress: true,
    };
    expect((await placeOrder(app, order, agent)).status).toBe(201);
    expect((await placeOrder(app, order, agent)).status).toBe(201);
    const saved = (await agent.get("/api/v1/account/addresses")).body.items as SavedAddress[];
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      line1: address.line1,
      fullName: "Chidi Okafor",
      isDefault: true,
    });
  });
});

describe("wishlist", () => {
  it("adds products newest first, ignores duplicates and hides unavailable ones", async () => {
    const agent = await signedInAs(app);
    const a = await makeProduct([{ price: 10_000_00, stock: 1 }], "Alpha Phone");
    const b = await makeProduct([{ price: 20_000_00, stock: 1 }], "Beta Phone");

    expect((await agent.put(`/api/v1/account/wishlist/${a._id}`)).status).toBe(204);
    await agent.put(`/api/v1/account/wishlist/${b._id}`);
    await agent.put(`/api/v1/account/wishlist/${a._id}`);
    let list = (await agent.get("/api/v1/account/wishlist")).body.items;
    expect(list.map((p: { name: string }) => p.name)).toEqual(["Beta Phone", "Alpha Phone"]);

    await ProductModel.updateOne({ _id: b._id }, { status: "archived" });
    list = (await agent.get("/api/v1/account/wishlist")).body.items;
    expect(list.map((p: { name: string }) => p.name)).toEqual(["Alpha Phone"]);

    expect((await agent.delete(`/api/v1/account/wishlist/${a._id}`)).status).toBe(204);
    expect((await agent.get("/api/v1/account/wishlist")).body.items).toEqual([]);
  });

  it("refuses products that don't exist", async () => {
    const agent = await signedInAs(app);
    const res = await agent.put("/api/v1/account/wishlist/aaaaaaaaaaaaaaaaaaaaaaaa");
    expect(res.status).toBe(404);
  });
});
