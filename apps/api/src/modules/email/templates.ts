import { BRAND_COLORS as C } from "@dtp/shared";
import { env } from "../../config/env.js";

/**
 * Minimal email bodies for Phase 1. Phase 3 replaces these with the shared,
 * branded HTML layout (logo, colours, footer) used by every transactional email.
 */
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function simpleLayout(heading: string, bodyHtml: string): string {
  return `<!doctype html><html><body style="font-family:Inter,Arial,sans-serif;color:${C.ink};background:${C.background};margin:0;padding:24px">
<h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(heading)}</h1>${bodyHtml}
<p style="margin-top:32px;font-size:12px;color:${C.muted}">${escapeHtml(env.EMAIL_FROM_NAME)}</p></body></html>`;
}

export function welcomeEmail(name: string) {
  const shopUrl = env.clientUrl;
  return {
    subject: "Welcome to Dreytheplug",
    html: simpleLayout(
      `Welcome, ${name}!`,
      `<p>Your account is ready. Browse the latest phones, laptops and gadgets at
<a href="${shopUrl}" style="color:${C.primary}">${escapeHtml(shopUrl)}</a>.</p>`,
    ),
    text: `Welcome, ${name}! Your Dreytheplug account is ready. Shop at ${shopUrl}`,
  };
}

export function passwordResetEmail(name: string, token: string) {
  const link = `${env.clientUrl}/reset-password?token=${encodeURIComponent(token)}`;
  return {
    subject: "Reset your Dreytheplug password",
    html: simpleLayout(
      "Reset your password",
      `<p>Hi ${escapeHtml(name)}, we received a request to reset your password.</p>
<p><a href="${link}" style="display:inline-block;background:${C.primary};color:${C.background};padding:12px 20px;border-radius:8px;text-decoration:none">Choose a new password</a></p>
<p>This link expires in 1 hour. If you didn't ask for this, you can ignore this email.</p>`,
    ),
    text: `Hi ${name}, reset your Dreytheplug password here (expires in 1 hour): ${link}`,
  };
}
