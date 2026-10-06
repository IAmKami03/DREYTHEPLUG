import { BRAND_COLORS as C } from "@dtp/shared";
import { env } from "../../config/env.js";

export const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

export interface BusinessInfo {
  name: string;
  address: string;
  phone: string;
  email: string;
  whatsapp: string;
}

export const FONT = "Inter, 'Segoe UI', Arial, sans-serif";

/** Primary call-to-action button (bulletproof table button for Outlook). */
export function button(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td style="background:${C.primary};border-radius:10px">
<a href="${escapeHtml(href)}" style="display:inline-block;padding:13px 22px;font-family:${FONT};font-size:15px;font-weight:600;color:${C.background};text-decoration:none">${escapeHtml(label)}</a>
</td></tr></table>`;
}

export function paragraph(html: string): string {
  return `<p style="margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:1.6;color:${C.ink}">${html}</p>`;
}

export function heading(text: string): string {
  return `<h1 style="margin:0 0 16px;font-family:${FONT};font-size:22px;line-height:1.3;color:${C.ink}">${escapeHtml(text)}</h1>`;
}

/** Two-column key/value table (order summary, bank details). */
export function detailsTable(rows: [string, string][], opts: { boldLast?: boolean } = {}): string {
  const cells = rows
    .map(([k, v], i) => {
      const bold = opts.boldLast && i === rows.length - 1;
      return `<tr>
<td style="padding:8px 0;font-family:${FONT};font-size:14px;color:${C.muted};${bold ? "font-weight:700;color:" + C.ink : ""}">${escapeHtml(k)}</td>
<td align="right" style="padding:8px 0;font-family:${FONT};font-size:14px;color:${C.ink};${bold ? "font-weight:700" : ""}">${v}</td></tr>`;
    })
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 16px">${cells}</table>`;
}

/** Highlighted panel on the brand surface colour. */
export function panel(html: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td style="background:${C.surface};border-radius:12px;padding:18px 20px">${html}</td></tr></table>`;
}

/**
 * The one branded layout every transactional email uses: logo header, a
 * brand-blue rule, content, and a footer with business contact details.
 */
export function emailLayout(opts: {
  preheader: string;
  body: string;
  business: BusinessInfo;
}): string {
  const { preheader, body, business } = opts;
  const logo = `${env.clientUrl}/brand/logo-with-text.png`;
  const whatsapp = `https://wa.me/${business.whatsapp.replace(/\D/g, "")}`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><title>${escapeHtml(business.name)}</title></head>
<body style="margin:0;padding:0;background:${C.surface}">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.surface};padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${C.background};border-radius:16px;overflow:hidden">
<tr><td style="padding:24px 28px 18px"><a href="${env.clientUrl}"><img src="${logo}" alt="${escapeHtml(business.name)}" height="36" style="display:block;height:36px;border:0"></a></td></tr>
<tr><td style="height:4px;background:${C.primary};line-height:4px;font-size:0">&nbsp;</td></tr>
<tr><td style="padding:28px">${body}</td></tr>
<tr><td style="padding:20px 28px;background:${C.surface};font-family:${FONT};font-size:12px;line-height:1.6;color:${C.muted}">
${escapeHtml(business.name)} · ${escapeHtml(business.address)}<br>
${escapeHtml(business.phone)} · <a href="mailto:${escapeHtml(business.email)}" style="color:${C.primary}">${escapeHtml(business.email)}</a> ·
<a href="${whatsapp}" style="color:${C.primary}">WhatsApp us</a>
</td></tr>
</table></td></tr></table></body></html>`;
}
