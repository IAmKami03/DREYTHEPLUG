import bcrypt from "bcrypt";
import type { LoginInput, RegisterInput } from "@dtp/shared";
import { env } from "../../config/env.js";
import { conflict, unauthorized, badRequest } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { sendEmail } from "../email/mailer.js";
import { passwordResetEmail, welcomeEmail } from "../email/templates.js";
import { businessInfo, getSettings } from "../settings/settings.service.js";
import { UserModel, type UserDoc } from "../users/user.model.js";
import { SessionModel } from "./session.model.js";
import {
  randomToken,
  refreshTtlMs,
  sha256,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "./tokens.js";

const RESET_TTL_MS = 60 * 60 * 1000;
/** Parallel refreshes (two tabs) within this window are not treated as token theft. */
const REFRESH_REUSE_GRACE_MS = 10_000;

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
}

// Compared against when the email is unknown, so response time doesn't reveal which emails exist.
let dummyHash: string | undefined;
const getDummyHash = async () =>
  (dummyHash ??= await bcrypt.hash("dummy-password-1", env.BCRYPT_ROUNDS));

export const hashPassword = (password: string) => bcrypt.hash(password, env.BCRYPT_ROUNDS);

async function issueTokens(
  user: UserDoc,
  family: string,
  userAgent?: string,
): Promise<IssuedTokens> {
  const jti = randomToken(16);
  await SessionModel.create({
    user: user._id,
    jti,
    family,
    userAgent: userAgent?.slice(0, 300),
    expiresAt: new Date(Date.now() + refreshTtlMs()),
  });
  const sub = user._id.toString();
  return {
    accessToken: signAccessToken({ sub, role: user.role }),
    refreshToken: signRefreshToken({ sub, jti, fam: family }),
  };
}

export async function register(input: RegisterInput, userAgent?: string) {
  const exists = await UserModel.exists({ email: input.email });
  if (exists) {
    throw conflict("An account with this email already exists.", {
      email: "An account with this email already exists.",
    });
  }
  const user = await UserModel.create({
    name: input.name,
    email: input.email,
    phone: input.phone,
    passwordHash: await hashPassword(input.password),
  });
  const tokens = await issueTokens(user, randomToken(16), userAgent);
  void sendEmail({
    to: { email: user.email, name: user.name },
    ...welcomeEmail(user.name, businessInfo(await getSettings())),
    tags: ["welcome"],
  });
  return { user, tokens };
}

export async function login(input: LoginInput, userAgent?: string) {
  const user = await UserModel.findOne({ email: input.email }).select("+passwordHash");
  const ok = await bcrypt.compare(input.password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !ok) throw unauthorized("Incorrect email or password.");
  const tokens = await issueTokens(user, randomToken(16), userAgent);
  return { user, tokens };
}

/** Rotates a refresh token. Returns null when the token is invalid, expired or revoked. */
export async function refresh(refreshToken: string | undefined, userAgent?: string) {
  if (!refreshToken) return null;
  const payload = verifyRefreshToken(refreshToken);
  if (!payload) return null;

  // Atomically claim the session so a token can only be rotated once.
  const session = await SessionModel.findOneAndUpdate(
    { jti: payload.jti, revokedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { revokedAt: new Date() } },
  );

  if (!session) {
    const previous = await SessionModel.findOne({ jti: payload.jti });
    const reusedLate =
      previous?.revokedAt && Date.now() - previous.revokedAt.getTime() > REFRESH_REUSE_GRACE_MS;
    if (reusedLate) {
      logger.warn({ userId: payload.sub, family: payload.fam }, "Refresh token reuse detected");
      await SessionModel.updateMany(
        { family: payload.fam, revokedAt: null },
        { $set: { revokedAt: new Date() } },
      );
    }
    return null;
  }

  const user = await UserModel.findById(session.user);
  if (!user) return null;
  const tokens = await issueTokens(user, session.family, userAgent);
  return { user, tokens };
}

export async function logout(refreshToken: string | undefined): Promise<void> {
  const payload = refreshToken ? verifyRefreshToken(refreshToken) : null;
  if (!payload) return;
  await SessionModel.updateOne(
    { jti: payload.jti, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

export async function revokeAllSessions(userId: string): Promise<void> {
  await SessionModel.updateMany(
    { user: userId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

/** Always resolves the same way so callers can't probe which emails are registered. */
export async function requestPasswordReset(email: string): Promise<void> {
  const user = await UserModel.findOne({ email });
  if (!user) return;
  const token = randomToken(32);
  await UserModel.updateOne(
    { _id: user._id },
    {
      $set: {
        passwordResetTokenHash: sha256(token),
        passwordResetExpiresAt: new Date(Date.now() + RESET_TTL_MS),
      },
    },
  );
  await sendEmail({
    to: { email: user.email, name: user.name },
    ...passwordResetEmail(user.name, token, businessInfo(await getSettings())),
    tags: ["password-reset"],
  });
}

export async function resetPassword(token: string, password: string): Promise<void> {
  const user = await UserModel.findOneAndUpdate(
    { passwordResetTokenHash: sha256(token), passwordResetExpiresAt: { $gt: new Date() } },
    {
      $set: { passwordHash: await hashPassword(password) },
      $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1 },
    },
  );
  if (!user) throw badRequest("This reset link is invalid or has expired.");
  await revokeAllSessions(user._id.toString());
}

/**
 * Changes the password after checking the current one, signs out every other
 * device, and returns fresh tokens so this device stays signed in.
 */
export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  userAgent?: string,
) {
  const user = await UserModel.findById(userId).select("+passwordHash");
  if (!user) throw unauthorized();
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw badRequest("Your current password is incorrect.", {
      currentPassword: "Incorrect password",
    });
  }
  user.passwordHash = await hashPassword(newPassword);
  await user.save();
  await revokeAllSessions(userId);
  const tokens = await issueTokens(user, randomToken(16), userAgent);
  return { user, tokens };
}
