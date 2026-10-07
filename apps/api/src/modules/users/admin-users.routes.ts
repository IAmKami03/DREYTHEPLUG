import { Router } from "express";
import { z } from "zod";
import {
  adminCustomerQuerySchema,
  objectIdSchema,
  roleUpdateSchema,
  type AdminCustomerQuery,
  type Role,
} from "@dtp/shared";
import { badRequest, notFound } from "../../lib/errors.js";
import { adminOnly } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { listCustomers } from "./customers.service.js";
import { UserModel, toPublicUser } from "./user.model.js";

/** Mounted under /admin. */
export function adminUsersRouter(): Router {
  const router = Router();

  router.get("/customers", validate({ query: adminCustomerQuerySchema }), async (req, res) => {
    res.json(await listCustomers(req.query as unknown as AdminCustomerQuery));
  });

  router.patch(
    "/users/:id/role",
    adminOnly,
    validate({ params: z.object({ id: objectIdSchema }), body: roleUpdateSchema }),
    async (req, res) => {
      // Prevents an admin locking themselves (and possibly everyone) out.
      if (req.params.id === req.auth!.sub) {
        throw badRequest("You can't change your own role. Ask another admin.");
      }
      const user = await UserModel.findByIdAndUpdate(
        req.params.id,
        { $set: { role: (req.body as { role: Role }).role } },
        { returnDocument: "after" },
      );
      if (!user) throw notFound("User not found");
      res.json({ user: toPublicUser(user) });
    },
  );

  return router;
}
