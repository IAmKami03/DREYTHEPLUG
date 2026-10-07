import type { RequestHandler } from "express";
import type { Role } from "@dtp/shared";
import { forbidden, unauthorized } from "../lib/errors.js";
import { ACCESS_COOKIE, verifyAccessToken, type AccessPayload } from "../modules/auth/tokens.js";
import { UserModel } from "../modules/users/user.model.js";

declare module "express-serve-static-core" {
  interface Request {
    auth?: AccessPayload;
  }
}

/** Reads the access cookie if present; never rejects. */
export const optionalAuth: RequestHandler = (req, _res, next) => {
  const token = req.cookies?.[ACCESS_COOKIE] as string | undefined;
  const payload = token ? verifyAccessToken(token) : null;
  if (payload) req.auth = payload;
  next();
};

export const requireAuth: RequestHandler = (req, _res, next) => {
  const token = req.cookies?.[ACCESS_COOKIE] as string | undefined;
  const payload = token ? verifyAccessToken(token) : null;
  if (!payload) return next(unauthorized());
  req.auth = payload;
  next();
};

/**
 * Role check that re-reads the role from the database, so a demoted staff
 * member loses access immediately rather than when their access token expires.
 */
export function requireRole(...roles: Role[]): RequestHandler[] {
  const allowed = new Set<Role>(roles);
  return [
    requireAuth,
    async (req, _res, next) => {
      const user = await UserModel.findById(req.auth!.sub).select("role").lean();
      if (!user) return next(unauthorized());
      if (!allowed.has(user.role)) return next(forbidden());
      req.auth!.role = user.role;
      next();
    },
  ];
}

/** Use after requireRole (which loads the current role): admin-only actions inside /admin. */
export const adminOnly: RequestHandler = (req, _res, next) => {
  if (req.auth?.role === "admin") return next();
  next(forbidden("Only an admin can do that."));
};
