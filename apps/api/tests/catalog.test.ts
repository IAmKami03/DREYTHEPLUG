import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import type { ProductListResponse, ProductSummary } from "@dtp/shared";
import { ProductModel } from "../src/modules/catalog/product.model.js";
import { seedCatalog } from "../src/scripts/seed.js";
import { makeApp, signedInAs } from "./helpers.js";

const app = makeApp();

const list = async (qs: string) => {
  const res = await request(app).get(`/api/v1/catalog/products?${qs}`);
  expect(res.status).toBe(200);
  return res.body as ProductListResponse;
};

beforeEach(async () => {
  await seedCatalog();
});

describe("home", () => {
  it("returns the storefront sections", async () => {
    const res = await request(app).get("/api/v1/catalog/home");
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toContain("s-maxage");
    const { featured, newArrivals, bestsellers, categories, brands } = res.body;
    expect(featured.length).toBeGreaterThan(0);
    expect(newArrivals[0].name).toBe("Xiaomi Redmi Note 13 Pro"); // listed 3 days ago
    expect(bestsellers[0].name).toBe("Apple 20W USB-C Power Adapter"); // highest salesCount
    expect(categories.map((c: { slug: string }) => c.slug)).toContain("phones");
    expect(categories.find((c: { slug: string }) => c.slug === "phones").productCount).toBe(11);
    expect(brands.every((b: { productCount: number }) => b.productCount > 0)).toBe(true);
  });
});

describe("product listing", () => {
  it("lists active products with pagination", async () => {
    const page1 = await list("limit=5");
    const page2 = await list("limit=5&page=2");
    expect(page1.items).toHaveLength(5);
    expect(page1.total).toBeGreaterThanOrEqual(30);
    expect(page1.totalPages).toBe(Math.ceil(page1.total / 5));
    const ids = new Set([...page1.items, ...page2.items].map((p) => p.id));
    expect(ids.size).toBe(10);
  });

  it("filters by category and brand", async () => {
    const phones = await list("category=phones&limit=48");
    expect(phones.items.every((p) => p.category.slug === "phones")).toBe(true);
    const apple = await list("category=phones&brand=apple,samsung&limit=48");
    expect(new Set(apple.items.map((p) => p.brand.slug))).toEqual(new Set(["apple", "samsung"]));
  });

  it("filters by condition, storage, RAM and colour within one variant", async () => {
    const used = await list("condition=uk_used&limit=48");
    expect(used.items.length).toBeGreaterThan(0);
    expect(used.items.every((p) => p.condition === "uk_used")).toBe(true);

    const s256 = await list("category=phones&storage=256GB&limit=48");
    const names = s256.items.map((p) => p.name);
    expect(names).toContain("iPhone 15 Pro Max");
    expect(names).not.toContain("Tecno Camon 30 Pro 5G"); // only 512GB

    // Galaxy S24 Ultra has 512GB only in Violet, so 512GB + Titanium Gray must not match it.
    const combo = await list("storage=512GB&colour=Titanium Gray");
    expect(combo.items.map((p) => p.name)).not.toContain("Samsung Galaxy S24 Ultra");
  });

  it("filters by price range given in naira", async () => {
    const res = await list("minPrice=100000&maxPrice=400000&limit=48");
    expect(res.items.length).toBeGreaterThan(0);
    for (const p of res.items) {
      expect(p.minPrice).toBeGreaterThanOrEqual(100_000_00);
      expect(p.minPrice).toBeLessThanOrEqual(400_000_00);
    }
  });

  it("can hide out-of-stock products", async () => {
    await ProductModel.updateOne({ name: "Xbox Series S" }, { $set: { "variants.$[].stock": 0 } });
    const doc = await ProductModel.findOne({ name: "Xbox Series S" });
    await doc!.save(); // recompute totalStock
    const all = await list("category=gaming");
    const inStock = await list("category=gaming&inStock=true");
    expect(all.items.map((p) => p.name)).toContain("Xbox Series S");
    expect(inStock.items.map((p) => p.name)).not.toContain("Xbox Series S");
    expect(all.items.find((p) => p.name === "Xbox Series S")?.inStock).toBe(false);
  });

  it("sorts by price both ways", async () => {
    const asc = (await list("sort=price_asc&limit=48")).items.map((p) => p.minPrice);
    const desc = (await list("sort=price_desc&limit=48")).items.map((p) => p.minPrice);
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    expect(desc).toEqual([...desc].sort((a, b) => b - a));
  });

  it("uses the sale price and exposes the regular price for strike-through", async () => {
    const res = await list("category=gaming&limit=48");
    const ps5 = res.items.find((p) => p.name === "PlayStation 5 Slim") as ProductSummary;
    expect(ps5.minPrice).toBe(759_000_00);
    expect(ps5.compareAtPrice).toBe(790_000_00);
  });

  it("returns facets for the current context, sorted sensibly", async () => {
    const { facets } = await list("category=phones");
    expect(facets.brands.map((b) => b.value)).toEqual(
      expect.arrayContaining(["apple", "samsung", "google", "tecno"]),
    );
    expect(facets.storage.map((s) => s.value)).toEqual(["128GB", "256GB", "512GB"]);
    expect(facets.conditions.map((c) => c.label)).toEqual(["New", "UK-used", "US-used"]);
    expect(facets.price!.min).toBeLessThan(facets.price!.max);
  });

  it("hides draft and archived products", async () => {
    await ProductModel.updateOne({ name: "iPhone 16" }, { status: "draft" });
    await ProductModel.updateOne({ name: "iPhone 14" }, { status: "archived" });
    const names = (await list("category=phones&limit=48")).items.map((p) => p.name);
    expect(names).not.toContain("iPhone 16");
    expect(names).not.toContain("iPhone 14");
  });

  it("rejects invalid query parameters", async () => {
    expect((await request(app).get("/api/v1/catalog/products?limit=1000")).status).toBe(400);
    expect((await request(app).get("/api/v1/catalog/products?condition=mint")).status).toBe(400);
    expect((await request(app).get("/api/v1/catalog/products?sort=cheapest")).status).toBe(400);
  });

  it("ignores operator injection in query strings", async () => {
    const res = await request(app).get("/api/v1/catalog/products?brand[$ne]=apple");
    expect([200, 400]).toContain(res.status);
    if (res.status === 200) {
      // The operator was stripped, so no brand filter was applied at all.
      expect(res.body.total).toBeGreaterThanOrEqual(30);
    }
  });
});

describe("search", () => {
  it("finds products by keyword, best match first", async () => {
    const res = await list("q=iphone");
    expect(res.items.length).toBeGreaterThan(0);
    expect(res.items[0]!.name).toMatch(/iPhone/);
  });

  it("combines search with filters", async () => {
    const res = await list("q=galaxy&category=tablets");
    expect(res.items.map((p) => p.name)).toEqual(["Samsung Galaxy Tab S9 FE"]);
  });

  it("suggests products, categories and brands as you type", async () => {
    const res = await request(app).get("/api/v1/catalog/products/suggest?q=gal");
    expect(res.status).toBe(200);
    expect(res.body.products.length).toBeGreaterThan(0);
    expect(res.body.products.every((p: { name: string }) => /galaxy/i.test(p.name))).toBe(true);

    const brand = await request(app).get("/api/v1/catalog/products/suggest?q=sams");
    expect(brand.body.brands.map((b: { slug: string }) => b.slug)).toContain("samsung");
  });

  it("treats regex characters in suggestions literally", async () => {
    const res = await request(app).get(
      `/api/v1/catalog/products/suggest?q=${encodeURIComponent("(.*")}`,
    );
    expect(res.status).toBe(200);
    expect(res.body.products).toEqual([]);
  });
});

describe("product page", () => {
  it("returns details, active variants and related products", async () => {
    const res = await request(app).get("/api/v1/catalog/products/iphone-15-pro-max-uk-used");
    expect(res.status).toBe(200);
    const { product, related } = res.body;
    expect(product.name).toBe("iPhone 15 Pro Max");
    expect(product.variants).toHaveLength(3);
    expect(product.specs[0]).toEqual({
      key: "Display",
      value: "6.7-inch Super Retina XDR OLED, 120Hz ProMotion",
    });
    expect(related.length).toBeGreaterThan(0);
    expect(related.every((p: ProductSummary) => p.category.slug === "phones")).toBe(true);
    expect(related.map((p: ProductSummary) => p.slug)).not.toContain(product.slug);
    expect(related[0].brand.slug).toBe("apple"); // same brand first
  });

  it("hides inactive variants from customers", async () => {
    await ProductModel.updateOne({ slug: "iphone-16" }, { $set: { "variants.0.isActive": false } });
    const res = await request(app).get("/api/v1/catalog/products/iphone-16");
    expect(res.body.product.variants).toHaveLength(2);
  });

  it("404s for unknown or unpublished products", async () => {
    expect((await request(app).get("/api/v1/catalog/products/nope")).status).toBe(404);
    await ProductModel.updateOne({ slug: "iphone-16" }, { status: "draft" });
    expect((await request(app).get("/api/v1/catalog/products/iphone-16")).status).toBe(404);
  });

  it("serves category and brand pages", async () => {
    const cat = await request(app).get("/api/v1/catalog/categories/laptops");
    expect(cat.body.name).toBe("Laptops");
    const brand = await request(app).get("/api/v1/catalog/brands/apple");
    expect(brand.body.name).toBe("Apple");
    expect((await request(app).get("/api/v1/catalog/brands/nokia")).status).toBe(404);
  });

  it("lists everything for the sitemap", async () => {
    const res = await request(app).get("/api/v1/catalog/sitemap");
    expect(res.body.products.length).toBeGreaterThanOrEqual(30);
    expect(res.body.categories).toHaveLength(6);
  });
});

describe("reviews", () => {
  const url = "/api/v1/catalog/products/iphone-16/reviews";
  const review = {
    rating: 4,
    title: "Great phone",
    body: "Fast delivery and the phone is perfect.",
  };

  it("requires sign-in to post", async () => {
    expect((await request(app).post(url).send(review)).status).toBe(401);
  });

  it("posts a review, updates the rating and blocks duplicates", async () => {
    const agent = await signedInAs(app);
    const res = await agent.post(url).send(review);
    expect(res.status).toBe(201);

    const second = await signedInAs(app);
    await second.post(url).send({ ...review, rating: 5 });

    const product = await request(app).get("/api/v1/catalog/products/iphone-16");
    expect(product.body.product.ratingAvg).toBe(4.5);
    expect(product.body.product.ratingCount).toBe(2);

    const dup = await agent.post(url).send(review);
    expect(dup.status).toBe(409);

    const listed = await request(app).get(url);
    expect(listed.body.total).toBe(2);
    expect(listed.body.items[0].userName).toBe("Test c."); // first name + initial
  });

  it("validates the rating and body", async () => {
    const agent = await signedInAs(app);
    const res = await agent.post(url).send({ rating: 6, body: "short" });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields)).toEqual(expect.arrayContaining(["rating", "body"]));
  });
});
