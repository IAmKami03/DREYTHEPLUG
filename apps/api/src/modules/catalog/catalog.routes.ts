import { Router } from "express";
import { z } from "zod";
import {
  productListQuerySchema,
  reviewInputSchema,
  slugSchema,
  type ProductListQuery,
  type ReviewInput,
} from "@dtp/shared";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import * as catalog from "./catalog.service.js";
import * as reviews from "./review.service.js";

const slugParams = z.object({ slug: slugSchema });

/** Public catalogue responses can be cached briefly by the CDN in front of the storefront. */
const cachePublic = "public, max-age=0, s-maxage=60, stale-while-revalidate=300";

export function catalogRouter(): Router {
  const router = Router();

  router.get("/home", async (_req, res) => {
    res.set("Cache-Control", cachePublic).json(await catalog.getHome());
  });

  router.get("/products", validate({ query: productListQuerySchema }), async (req, res) => {
    res
      .set("Cache-Control", cachePublic)
      .json(await catalog.listProducts(req.query as unknown as ProductListQuery));
  });

  router.get(
    "/products/suggest",
    validate({ query: z.object({ q: z.string().trim().min(1).max(60) }) }),
    async (req, res) => {
      const { q } = req.query as unknown as { q: string };
      res.set("Cache-Control", cachePublic).json(await catalog.suggest(q));
    },
  );

  router.get("/products/:slug", validate({ params: slugParams }), async (req, res) => {
    res
      .set("Cache-Control", cachePublic)
      .json(await catalog.getProductBySlug(req.params.slug as string));
  });

  router.get(
    "/products/:slug/reviews",
    validate({
      params: slugParams,
      query: z.object({ page: z.coerce.number().int().min(1).max(500).default(1) }),
    }),
    async (req, res) => {
      const { page } = req.query as unknown as { page: number };
      res.json(await reviews.listReviews(req.params.slug as string, page));
    },
  );

  router.post(
    "/products/:slug/reviews",
    requireAuth,
    validate({ params: slugParams, body: reviewInputSchema }),
    async (req, res) => {
      await reviews.createReview(req.params.slug as string, req.auth!.sub, req.body as ReviewInput);
      res.status(201).json({ message: "Thanks! Your review is live." });
    },
  );

  router.get("/categories", async (_req, res) => {
    res.set("Cache-Control", cachePublic).json({ items: await catalog.listCategories() });
  });

  router.get("/categories/:slug", validate({ params: slugParams }), async (req, res) => {
    res
      .set("Cache-Control", cachePublic)
      .json(await catalog.getCategory(req.params.slug as string));
  });

  router.get("/brands", async (_req, res) => {
    res.set("Cache-Control", cachePublic).json({ items: await catalog.listBrands() });
  });

  router.get("/brands/:slug", validate({ params: slugParams }), async (req, res) => {
    res.set("Cache-Control", cachePublic).json(await catalog.getBrand(req.params.slug as string));
  });

  router.get("/sitemap", async (_req, res) => {
    res.set("Cache-Control", cachePublic).json(await catalog.sitemapEntries());
  });

  return router;
}
