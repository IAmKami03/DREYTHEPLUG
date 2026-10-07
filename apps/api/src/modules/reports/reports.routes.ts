import { Router } from "express";
import { salesQuerySchema, type SalesRange } from "@dtp/shared";
import { validate } from "../../middleware/validate.js";
import { salesOverview } from "./sales.service.js";

/** Mounted under /admin. */
export function adminReportsRouter(): Router {
  const router = Router();
  router.get("/reports/sales", validate({ query: salesQuerySchema }), async (req, res) => {
    const { range } = req.query as unknown as { range: SalesRange };
    res.set("Cache-Control", "no-store").json(await salesOverview(range));
  });
  return router;
}
