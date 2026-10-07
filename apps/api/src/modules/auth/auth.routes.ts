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
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  clearAuthCookies,
  setAuthCookies,
  verifyAccessToken,
} from "./tokens.js";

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

  /**
   * The signed-in user, or null for guests, always with 200 (so guests' browsers
   * don't log errors). An expired access token is refreshed here when the refresh
   * cookie is valid, so returning visitors stay signed in.
   */
  router.get("/session", async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    const access = req.cookies?.[ACCESS_COOKIE] as string | undefined;
    const payload = access ? verifyAccessToken(access) : null;
    if (payload) {
      const user = await UserModel.findById(payload.sub);
      if (user) return void res.json({ user: toPublicUser(user) });
    }
    const refreshToken = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (refreshToken) {
      const result = await auth.refresh(refreshToken, req.get("user-agent"));
      if (result) {
        setAuthCookies(res, result.tokens.accessToken, result.tokens.refreshToken);
        return void res.json({ user: toPublicUser(result.user) });
      }
      clearAuthCookies(res);
    }
    res.json({ user: null });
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
