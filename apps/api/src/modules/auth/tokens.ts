import { createHash, randomBytes } from "node:crypto";
import type { CookieOptions, Response } from "express";
import jwt from "jsonwebtoken";
import type { Role } from "@dtp/shared";
import { env } from "../../config/env.js";

export const ACCESS_COOKIE = "dtp_at";
export const REFRESH_COOKIE = "dtp_rt";
/** The refresh cookie is only sent to the auth routes. */
const REFRESH_COOKIE_PATH = "/api/v1/auth";

const JWT_ISSUER = "dreytheplug-api";

export interface AccessPayload {
  sub: string;
  role: Role;
}

export interface RefreshPayload {
  sub: string;
  jti: string;
  fam: string;
}

export const accessTtlMs = () => env.ACCESS_TOKEN_TTL_MINUTES * 60 * 1000;
export const refreshTtlMs = () => env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;

export function signAccessToken(payload: AccessPayload): string {
  return jwt.sign({ role: payload.role }, env.JWT_ACCESS_SECRET, {
    subject: payload.sub,
    issuer: JWT_ISSUER,
    expiresIn: env.ACCESS_TOKEN_TTL_MINUTES * 60,
    algorithm: "HS256",
  });
}

export function signRefreshToken(payload: RefreshPayload): string {
  return jwt.sign({ fam: payload.fam }, env.JWT_REFRESH_SECRET, {
    subject: payload.sub,
    jwtid: payload.jti,
    issuer: JWT_ISSUER,
    expiresIn: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
    algorithm: "HS256",
  });
}

export function verifyAccessToken(token: string): AccessPayload | null {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      issuer: JWT_ISSUER,
      algorithms: ["HS256"],
    }) as jwt.JwtPayload;
    if (typeof decoded.sub !== "string" || typeof decoded.role !== "string") return null;
    return { sub: decoded.sub, role: decoded.role as Role };
  } catch {
    return null;
  }
}

export function verifyRefreshToken(token: string): RefreshPayload | null {
  try {
    const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET, {
      issuer: JWT_ISSUER,
      algorithms: ["HS256"],
    }) as jwt.JwtPayload;
    if (
      typeof decoded.sub !== "string" ||
      typeof decoded.jti !== "string" ||
      typeof decoded.fam !== "string"
    ) {
      return null;
    }
    return { sub: decoded.sub, jti: decoded.jti, fam: decoded.fam };
  } catch {
    return null;
  }
}

export const randomToken = (bytes = 32) => randomBytes(bytes).toString("hex");
export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

function baseCookie(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.cookieSecure,
    // Lax works because the storefront proxies /api on its own domain (same-site).
    sameSite: "lax",
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
  res.cookie(ACCESS_COOKIE, accessToken, { ...baseCookie(), path: "/", maxAge: accessTtlMs() });
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...baseCookie(),
    path: REFRESH_COOKIE_PATH,
    maxAge: refreshTtlMs(),
  });
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(ACCESS_COOKIE, { ...baseCookie(), path: "/" });
  res.clearCookie(REFRESH_COOKIE, { ...baseCookie(), path: REFRESH_COOKIE_PATH });
}
