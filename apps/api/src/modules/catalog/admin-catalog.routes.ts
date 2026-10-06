import { Router } from "express";
import { z } from "zod";
import {
  objectIdSchema,
  PRODUCT_STATUSES,
  productInputSchema,
  slugSchema,
  taxonomyInputSchema,
  type ProductInputParsed,
  type TaxonomyInput,
} from "@dtp/shared";
import { validate } from "../../middleware/validate.js";
import * as admin from "./admin-catalog.service.js";
import { CSV_TEMPLATE, importProductsCsv } from "./csv-import.js";
import { BrandModel, CategoryModel } from "./taxonomy.models.js";

const idParams = z.object({ id: objectIdSchema });

/** Mounted under /admin, which already requires the staff or admin role. */
export function adminCatalogRouter(): Router {
  const router = Router();

  /* Products */
  router.get(
    "/products",
    validate({
      query: z.object({
        q: z.string().trim().max(100).optional(),
        status: z.enum(PRODUCT_STATUSES).optional(),
        category: slugSchema.optional(),
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(25),
      }),
    }),
    async (req, res) => {
      res.json(await admin.adminListProducts(req.query as unknown as admin.AdminProductQuery));
    },
  );

  router.get("/products/import/template.csv", (_req, res) => {
    res.type("text/csv").attachment("dreytheplug-products-template.csv").send(CSV_TEMPLATE);
  });

  // The JSON body limit for this route is raised in app.ts.
  router.post(
    "/products/import",
    validate({
      body: z.object({ csv: z.string().min(1).max(2_000_000), dryRun: z.boolean().default(true) }),
    }),
    async (req, res) => {
      const { csv, dryRun } = req.body as { csv: string; dryRun: boolean };
      res.json(await importProductsCsv(csv, dryRun));
    },
  );

  router.get("/products/:id", validate({ params: idParams }), async (req, res) => {
    res.json(await admin.adminGetProduct(req.params.id as string));
  });

  router.post("/products", validate({ body: productInputSchema }), async (req, res) => {
    res.status(201).json(await admin.createProduct(req.body as ProductInputParsed));
  });

  router.put(
    "/products/:id",
    validate({ params: idParams, body: productInputSchema }),
    async (req, res) => {
      res.json(await admin.updateProduct(req.params.id as string, req.body as ProductInputParsed));
    },
  );

  router.post("/products/:id/archive", validate({ params: idParams }), async (req, res) => {
    res.json(await admin.setProductStatus(req.params.id as string, "archived"));
  });

  router.post("/products/:id/restore", validate({ params: idParams }), async (req, res) => {
    res.json(await admin.setProductStatus(req.params.id as string, "draft"));
  });

  /* Categories and brands share the same endpoints shape. */
  for (const [path, model] of [
    ["categories", CategoryModel],
    ["brands", BrandModel],
  ] as const) {
    router.get(`/${path}`, async (_req, res) => {
      res.json({ items: await admin.listTaxonomy(model) });
    });
    router.post(`/${path}`, validate({ body: taxonomyInputSchema }), async (req, res) => {
      res.status(201).json(await admin.createTaxonomy(model, req.body as TaxonomyInput));
    });
    router.put(
      `/${path}/:id`,
      validate({ params: idParams, body: taxonomyInputSchema }),
      async (req, res) => {
        res.json(
          await admin.updateTaxonomy(model, req.params.id as string, req.body as TaxonomyInput),
        );
      },
    );
    router.delete(`/${path}/:id`, validate({ params: idParams }), async (req, res) => {
      await admin.deleteTaxonomy(model, req.params.id as string);
      res.status(204).end();
    });
  }

  return router;
}
