import { createHash } from "node:crypto";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import type { AdminProduct, ProductInput } from "@dtp/shared";
import { ProductModel } from "../src/modules/catalog/product.model.js";
import { BrandModel, CategoryModel } from "../src/modules/catalog/taxonomy.models.js";
import { makeApp, signedInAs } from "./helpers.js";

const app = makeApp();
type Agent = Awaited<ReturnType<typeof signedInAs>>;

let staff: Agent;
let brandId: string;
let categoryId: string;

function productInput(overrides: Partial<ProductInput> = {}): ProductInput {
  return {
    name: "Galaxy Z Flip6",
    brand: brandId,
    category: categoryId,
    condition: "new",
    warranty: "12 months",
    shortDescription: "Foldable",
    description: "A foldable phone.",
    images: [
      {
        url: "https://res.cloudinary.com/test-cloud/image/upload/v1/dreytheplug/products/flip.jpg",
      },
    ],
    specs: [{ key: "Display", value: "6.7-inch foldable" }],
    variants: [
      {
        sku: "zf6-256-blu",
        storage: "256GB",
        ram: "12GB",
        colour: "Blue",
        price: 1_100_000_00,
        stock: 3,
      },
      {
        sku: "ZF6-512-MNT",
        storage: "512GB",
        ram: "12GB",
        colour: "Mint",
        price: 1_250_000_00,
        salePrice: 1_200_000_00,
        stock: 0,
      },
    ],
    tags: ["Foldable", "galaxy", "foldable"],
    featured: false,
    status: "active",
    ...overrides,
  };
}

beforeEach(async () => {
  staff = await signedInAs(app, "staff");
  const [brand, category] = await Promise.all([
    BrandModel.create({ name: "Samsung", slug: "samsung" }),
    CategoryModel.create({ name: "Phones", slug: "phones" }),
  ]);
  brandId = brand._id.toString();
  categoryId = category._id.toString();
});

describe("admin access", () => {
  it("blocks guests and customers", async () => {
    expect((await request(app).get("/api/v1/admin/products")).status).toBe(401);
    const customer = await signedInAs(app);
    expect((await customer.get("/api/v1/admin/products")).status).toBe(403);
    expect((await customer.post("/api/v1/admin/products").send(productInput())).status).toBe(403);
  });
});

describe("products", () => {
  it("creates a product with derived prices, stock and a slug", async () => {
    const res = await staff.post("/api/v1/admin/products").send(productInput());
    expect(res.status).toBe(201);
    const p = res.body as AdminProduct;
    expect(p.slug).toBe("galaxy-z-flip6");
    expect(p.brand).toEqual({ id: brandId, name: "Samsung", slug: "samsung" });
    expect(p.minPrice).toBe(1_100_000_00);
    expect(p.totalStock).toBe(3);
    expect(p.variants.map((v) => v.sku)).toEqual(["ZF6-256-BLU", "ZF6-512-MNT"]);
    expect(p.tags).toEqual(["foldable", "galaxy"]);

    // A second product with the same name gets a unique slug.
    const again = await staff
      .post("/api/v1/admin/products")
      .send(productInput({ variants: [{ sku: "ZF6-OTHER", price: 100, stock: 1 }] }));
    expect(again.body.slug).toBe("galaxy-z-flip6-2");

    const storefront = await request(app).get("/api/v1/catalog/products/galaxy-z-flip6");
    expect(storefront.status).toBe(200);
  });

  it("keeps drafts off the storefront", async () => {
    await staff.post("/api/v1/admin/products").send(productInput({ status: "draft" }));
    expect((await request(app).get("/api/v1/catalog/products/galaxy-z-flip6")).status).toBe(404);
  });

  it("validates input with field-level errors", async () => {
    const res = await staff.post("/api/v1/admin/products").send(
      productInput({
        variants: [
          { sku: "DUP-1", price: 1000, salePrice: 1000, stock: 1 },
          { sku: "dup-1", price: 1000, stock: -1 },
        ],
      }),
    );
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toMatchObject({
      "variants.0.salePrice": "Sale price must be lower than the regular price",
      "variants.1.stock": expect.any(String),
    });
  });

  it("rejects duplicate SKUs within one product", async () => {
    const res = await staff.post("/api/v1/admin/products").send(
      productInput({
        variants: [
          { sku: "SAME", price: 1000, stock: 1 },
          { sku: "same", price: 1000, stock: 1 },
        ],
      }),
    );
    expect(res.status).toBe(400);
    expect(res.body.error.fields["variants.1.sku"]).toBe("SKU is repeated");
  });

  it("rejects a SKU already used by another product", async () => {
    await staff.post("/api/v1/admin/products").send(productInput());
    const res = await staff
      .post("/api/v1/admin/products")
      .send(
        productInput({ name: "Other", variants: [{ sku: "ZF6-256-BLU", price: 1, stock: 1 }] }),
      );
    expect(res.status).toBe(409);
    expect(res.body.error.fields["variants.0.sku"]).toContain("Galaxy Z Flip6");
  });

  it("rejects non-https image URLs and unknown brands", async () => {
    const bad = await staff
      .post("/api/v1/admin/products")
      .send(productInput({ images: [{ url: "http://insecure.example/a.jpg" }] }));
    expect(bad.status).toBe(400);
    const unknown = await staff
      .post("/api/v1/admin/products")
      .send(productInput({ brand: "64b000000000000000000000" }));
    expect(unknown.status).toBe(400);
    expect(unknown.body.error.fields.brand).toBe("Choose a brand");
  });

  it("updates a product while keeping variant ids stable", async () => {
    const created = (await staff.post("/api/v1/admin/products").send(productInput()))
      .body as AdminProduct;
    const [first] = created.variants;
    const res = await staff.put(`/api/v1/admin/products/${created.id}`).send(
      productInput({
        name: "Galaxy Z Flip6 (Renamed)",
        variants: [
          { id: first!.id, sku: first!.sku, price: 999_000_00, stock: 10 },
          { sku: "ZF6-NEW", price: 1_000_000_00, stock: 1 },
        ],
      }),
    );
    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Galaxy Z Flip6 (Renamed)");
    expect(res.body.slug).toBe("galaxy-z-flip6"); // slug doesn't change on rename
    expect(res.body.variants[0].id).toBe(first!.id);
    expect(res.body.minPrice).toBe(999_000_00);
    expect(res.body.totalStock).toBe(11);
  });

  it("archives and restores", async () => {
    const created = (await staff.post("/api/v1/admin/products").send(productInput()))
      .body as AdminProduct;
    const archived = await staff.post(`/api/v1/admin/products/${created.id}/archive`);
    expect(archived.body.status).toBe("archived");
    expect((await request(app).get(`/api/v1/catalog/products/${created.slug}`)).status).toBe(404);

    const list = await staff.get("/api/v1/admin/products?status=archived");
    expect(list.body.items.map((p: AdminProduct) => p.id)).toEqual([created.id]);

    const restored = await staff.post(`/api/v1/admin/products/${created.id}/restore`);
    expect(restored.body.status).toBe("draft");
  });

  it("searches the admin list by SKU", async () => {
    await staff.post("/api/v1/admin/products").send(productInput());
    const res = await staff.get("/api/v1/admin/products?q=ZF6-512");
    expect(res.body.total).toBe(1);
  });
});

describe("categories and brands", () => {
  it("creates, renames (syncing products) and protects in-use brands from deletion", async () => {
    const created = await staff.post("/api/v1/admin/brands").send({ name: "Google Pixel" });
    expect(created.status).toBe(201);
    expect(created.body.slug).toBe("google-pixel");

    await staff.post("/api/v1/admin/products").send(productInput({ brand: created.body.id }));
    const renamed = await staff
      .put(`/api/v1/admin/brands/${created.body.id}`)
      .send({ name: "Google", slug: "google" });
    expect(renamed.status).toBe(200);
    const product = await ProductModel.findOne({ slug: "galaxy-z-flip6" });
    expect(product?.brandName).toBe("Google");
    expect(product?.brandSlug).toBe("google");

    const del = await staff.delete(`/api/v1/admin/brands/${created.body.id}`);
    expect(del.status).toBe(409);

    const unused = await staff.post("/api/v1/admin/categories").send({ name: "Drones" });
    expect((await staff.delete(`/api/v1/admin/categories/${unused.body.id}`)).status).toBe(204);
  });

  it("rejects duplicate slugs", async () => {
    const res = await staff
      .post("/api/v1/admin/categories")
      .send({ name: "Phones 2", slug: "phones" });
    expect(res.status).toBe(409);
  });
});

describe("image upload signatures", () => {
  it("signs folder, timestamp and allowed formats with the API secret", async () => {
    const res = await staff.post("/api/v1/admin/uploads/signature").send({ folder: "products" });
    expect(res.status).toBe(200);
    const { signature, timestamp, folder, allowedFormats, apiKey, cloudName } = res.body;
    expect(folder).toBe("dreytheplug/products");
    expect(apiKey).toBe("123456789");
    expect(cloudName).toBe("test-cloud");
    // Cloudinary's algorithm: sorted key=value pairs joined by &, plus the secret, SHA-1.
    const toSign = `allowed_formats=${allowedFormats}&folder=${folder}&timestamp=${timestamp}`;
    const expected = createHash("sha1")
      .update(toSign + "test-cloudinary-secret")
      .digest("hex");
    expect(signature).toBe(expected);
    expect(JSON.stringify(res.body)).not.toContain("test-cloudinary-secret");
  });

  it("only signs known folders, for staff", async () => {
    expect(
      (await staff.post("/api/v1/admin/uploads/signature").send({ folder: "../x" })).status,
    ).toBe(400);
    const customer = await signedInAs(app);
    expect(
      (await customer.post("/api/v1/admin/uploads/signature").send({ folder: "products" })).status,
    ).toBe(403);
  });
});

describe("CSV import", () => {
  const header =
    "slug,name,brand,category,condition,warranty,short_description,description,status,featured,tags,image_urls,specs,sku,storage,ram,colour,price,sale_price,stock";
  const csv = [
    header,
    'pixel-9,Pixel 9,Samsung,phones,New,12 months,"Short, with comma",,active,yes,pixel|android,,"Display: 6.3-inch | Chip: Tensor G4",PX9-128,128GB,12GB,Obsidian,"₦850,000",,5',
    "pixel-9,,,,,,,,,,,,,PX9-256,256GB,12GB,Porcelain,950000,900000,2",
    "bad-row,Bad Product,Nokia,phones,New,,,,active,,,,,BAD-1,,,,1000,,1",
    "bad-price,Bad Price,Samsung,phones,mint,,,,active,,,,,BAD-2,,,,abc,,1",
  ].join("\n");

  it("dry-runs, reporting errors by row without writing", async () => {
    const res = await staff.post("/api/v1/admin/products/import").send({ csv, dryRun: true });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ dryRun: true, created: 1, updated: 0 });
    expect(res.body.errors).toEqual([
      { row: 4, message: expect.stringContaining('Unknown brand "Nokia"') },
      { row: 5, message: expect.stringContaining('Unknown condition "mint"') },
    ]);
    expect(await ProductModel.countDocuments()).toBe(0);
  });

  it("imports grouped variants and updates on re-import by slug", async () => {
    const res = await staff.post("/api/v1/admin/products/import").send({ csv, dryRun: false });
    expect(res.body.created).toBe(1);
    const p = await ProductModel.findOne({ slug: "pixel-9" }).lean();
    expect(p?.variants.map((v) => v.sku)).toEqual(["PX9-128", "PX9-256"]);
    expect(p?.variants[0]?.price).toBe(850_000_00);
    expect(p?.variants[1]?.salePrice).toBe(900_000_00);
    expect(p?.specs).toEqual([
      { key: "Display", value: "6.3-inch" },
      { key: "Chip", value: "Tensor G4" },
    ]);
    expect(p?.featured).toBe(true);
    const variantId = p?.variants[0]?._id.toString();

    const again = await staff
      .post("/api/v1/admin/products/import")
      .send({ csv: csv.replace('"₦850,000"', "800000"), dryRun: false });
    expect(again.body.updated).toBe(1);
    const updated = await ProductModel.findOne({ slug: "pixel-9" }).lean();
    expect(updated?.variants[0]?.price).toBe(800_000_00);
    expect(updated?.variants[0]?._id.toString()).toBe(variantId);
  });

  it("accepts large files from staff but never buffers them for anonymous users", async () => {
    const big = `${header}\n${"x".repeat(300_000)}`;
    const anon = await request(app).post("/api/v1/admin/products/import").send({ csv: big });
    expect(anon.status).toBe(401);
    const res = await staff.post("/api/v1/admin/products/import").send({ csv: big, dryRun: true });
    expect(res.status).not.toBe(413);
  });

  it("serves a template", async () => {
    const res = await staff.get("/api/v1/admin/products/import/template.csv");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.text.split("\n")[0]).toBe(header);
  });
});
