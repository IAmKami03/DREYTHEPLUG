import { Router, type RequestHandler } from "express";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  type ForgotPasswordInput,
  type LoginInput,
  type RegisterInput,
  type ResetPasswordInput,
} from "@dtp/shared";
import { unauthorized } from "../../lib/errors.js";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { UserModel, toPublicUser } from "../users/user.model.js";
import * as auth from "./auth.service.js";
import { REFRESH_COOKIE, clearAuthCookies, setAuthCookies } from "./tokens.js";

export function authRouter(authLimiter: RequestHandler): Router {
  const router = Router();

  router.post("/register", authLimiter, validate({ body: registerSchema }), async (req, res) => {
    const { user, tokens } = await auth.register(req.body as RegisterInput, req.get("user-agent"));
    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);
    res.status(201).json({ user: toPublicUser(user) });
  });

  router.post("/login", authLimiter, validate({ body: loginSchema }), async (req, res) => {
    const { user, tokens } = await auth.login(req.body as LoginInput, req.get("user-agent"));
    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);
    res.json({ user: toPublicUser(user) });
  });

  router.post("/refresh", async (req, res) => {
    const result = await auth.refresh(
      req.cookies?.[REFRESH_COOKIE] as string | undefined,
      req.get("user-agent"),
    );
    if (!result) {
      clearAuthCookies(res);
      throw unauthorized("Your session has expired. Please sign in again.");
    }
    setAuthCookies(res, result.tokens.accessToken, result.tokens.refreshToken);
    res.json({ user: toPublicUser(result.user) });
  });

  router.post("/logout", async (req, res) => {
    await auth.logout(req.cookies?.[REFRESH_COOKIE] as string | undefined);
    clearAuthCookies(res);
    res.status(204).end();
  });

  router.get("/me", requireAuth, async (req, res) => {
    const user = await UserModel.findById(req.auth!.sub);
    if (!user) throw unauthorized();
    res.json({ user: toPublicUser(user) });
  });

  router.post(
    "/forgot-password",
    authLimiter,
    validate({ body: forgotPasswordSchema }),
    async (req, res) => {
      await auth.requestPasswordReset((req.body as ForgotPasswordInput).email);
      res.json({ message: "If an account exists for that email, a reset link is on its way." });
    },
  );

  router.post(
    "/reset-password",
    authLimiter,
    validate({ body: resetPasswordSchema }),
    async (req, res) => {
      const { token, password } = req.body as ResetPasswordInput;
      await auth.resetPassword(token, password);
      clearAuthCookies(res);
      res.json({ message: "Password updated. Please sign in with your new password." });
    },
  );

  return router;
}
