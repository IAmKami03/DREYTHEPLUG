import { Router, type RequestHandler } from "express";
import { z } from "zod";
import {
  changePasswordSchema,
  objectIdSchema,
  profileUpdateSchema,
  savedAddressSchema,
  type ChangePasswordInput,
} from "@dtp/shared";
import { notFound } from "../../lib/errors.js";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { changePassword } from "../auth/auth.service.js";
import { setAuthCookies } from "../auth/tokens.js";
import { UserModel, toPublicUser } from "../users/user.model.js";
import * as account from "./account.service.js";

const idParams = z.object({ id: objectIdSchema });
const productParams = z.object({ productId: objectIdSchema });

/** Signed-in customer's own data. Mounted at /account. */
export function accountRouter(authLimiter: RequestHandler): Router {
  const router = Router();
  router.use(requireAuth);
  const userId = (req: { auth?: { sub: string } }) => req.auth!.sub;

  /* Profile */
  router.patch("/profile", validate({ body: profileUpdateSchema }), async (req, res) => {
    const { name, phone } = req.body as z.output<typeof profileUpdateSchema>;
    const user = await UserModel.findByIdAndUpdate(
      userId(req),
      phone ? { $set: { name, phone } } : { $set: { name }, $unset: { phone: 1 } },
      { returnDocument: "after" },
    );
    if (!user) throw notFound();
    res.json({ user: toPublicUser(user) });
  });

  router.post(
    "/password",
    authLimiter,
    validate({ body: changePasswordSchema }),
    async (req, res) => {
      const { currentPassword, newPassword } = req.body as ChangePasswordInput;
      const { user, tokens } = await changePassword(
        userId(req),
        currentPassword,
        newPassword,
        req.get("user-agent"),
      );
      setAuthCookies(res, tokens.accessToken, tokens.refreshToken);
      res.json({ user: toPublicUser(user) });
    },
  );

  /* Addresses */
  router.get("/addresses", async (req, res) => {
    res.json({ items: await account.listAddresses(userId(req)) });
  });
  router.post("/addresses", validate({ body: savedAddressSchema }), async (req, res) => {
    res.status(201).json({
      items: await account.addAddress(userId(req), req.body as z.output<typeof savedAddressSchema>),
    });
  });
  router.put(
    "/addresses/:id",
    validate({ params: idParams, body: savedAddressSchema }),
    async (req, res) => {
      res.json({
        items: await account.updateAddress(
          userId(req),
          req.params.id as string,
          req.body as z.output<typeof savedAddressSchema>,
        ),
      });
    },
  );
  router.delete("/addresses/:id", validate({ params: idParams }), async (req, res) => {
    res.json({ items: await account.deleteAddress(userId(req), req.params.id as string) });
  });

  /* Wishlist */
  router.get("/wishlist", async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    res.json({ items: await account.listWishlist(userId(req)) });
  });
  router.put("/wishlist/:productId", validate({ params: productParams }), async (req, res) => {
    await account.addToWishlist(userId(req), req.params.productId as string);
    res.status(204).end();
  });
  router.delete("/wishlist/:productId", validate({ params: productParams }), async (req, res) => {
    await account.removeFromWishlist(userId(req), req.params.productId as string);
    res.status(204).end();
  });

  return router;
}
