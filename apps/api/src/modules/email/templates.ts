import { BRAND_COLORS as C, PAYMENT_METHOD_LABELS, type BankAccount } from "@dtp/shared";
import { env } from "../../config/env.js";
import { formatPrice } from "../../lib/money.js";
import type { OrderDoc } from "../orders/order.model.js";
import {
  type BusinessInfo,
  FONT,
  button,
  detailsTable,
  emailLayout,
  escapeHtml,
  heading,
  panel,
  paragraph,
} from "./layout.js";

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

const DEFAULT_BUSINESS: BusinessInfo = {
  name: env.EMAIL_FROM_NAME,
  address: "",
  phone: "",
  email: env.EMAIL_FROM_ADDRESS,
  whatsapp: "",
};

const dateTime = (d: Date) =>
  d.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });

/** Link to the order page; guests get the access token so they don't need an account. */
export function orderLink(reference: string, accessToken?: string): string {
  const base = `${env.clientUrl}/order/${encodeURIComponent(reference)}`;
  return accessToken ? `${base}?token=${encodeURIComponent(accessToken)}` : base;
}

function itemsTable(order: OrderDoc): string {
  const rows = order.items
    .map(
      (l) => `<tr>
<td style="padding:10px 0;border-bottom:1px solid ${C.surface};font-family:${FONT};font-size:14px;color:${C.ink}">
${escapeHtml(l.name)}${l.variantLabel ? `<br><span style="color:${C.muted};font-size:12px">${escapeHtml(l.variantLabel)}</span>` : ""}</td>
<td align="center" style="padding:10px 8px;border-bottom:1px solid ${C.surface};font-family:${FONT};font-size:14px;color:${C.muted}">× ${l.quantity}</td>
<td align="right" style="padding:10px 0;border-bottom:1px solid ${C.surface};font-family:${FONT};font-size:14px;color:${C.ink}">${formatPrice(l.lineTotal)}</td></tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 12px">${rows}</table>`;
}

function totalsTable(order: OrderDoc): string {
  const rows: [string, string][] = [["Subtotal", formatPrice(order.subtotal)]];
  if (order.discount)
    rows.push([
      `Discount${order.coupon?.code ? ` (${order.coupon.code})` : ""}`,
      `−${formatPrice(order.discount)}`,
    ]);
  rows.push([
    order.deliveryMethod === "pickup" ? "In-store pickup" : "Delivery",
    order.deliveryFee ? formatPrice(order.deliveryFee) : "Free",
  ]);
  rows.push(["Total", formatPrice(order.total)]);
  return detailsTable(rows, { boldLast: true });
}

function bankDetails(accounts: BankAccount[], amount: number, reference: string): string {
  const blocks = accounts
    .map((a) =>
      detailsTable([
        ["Bank", escapeHtml(a.bankName)],
        ["Account name", escapeHtml(a.accountName)],
        [
          "Account number",
          `<strong style="font-size:16px;letter-spacing:1px">${escapeHtml(a.accountNumber)}</strong>`,
        ],
      ]),
    )
    .join("");
  return panel(
    `${blocks}${detailsTable([
      [
        "Amount to pay",
        `<strong style="color:${C.primary};font-size:16px">${formatPrice(amount)}</strong>`,
      ],
      ["Payment reference", `<strong>${escapeHtml(reference)}</strong>`],
    ])}`,
  );
}

/* ---------------- Customer emails ---------------- */

export function orderReceivedEmail(opts: {
  order: OrderDoc;
  accessToken?: string;
  bankAccounts: BankAccount[];
  business: BusinessInfo;
}): EmailContent {
  const { order, accessToken, bankAccounts, business } = opts;
  const link = orderLink(order.reference, accessToken);
  const first = order.customer.name.split(" ")[0] ?? order.customer.name;
  const deadline = order.expiresAt ? dateTime(order.expiresAt) : undefined;
  const isTransfer = order.paymentMethod === "bank_transfer";
  const body = [
    heading(`Thanks for your order, ${first}!`),
    paragraph(`We've received order <strong>${escapeHtml(order.reference)}</strong>.`),
    isTransfer
      ? paragraph(
          `To complete it, transfer <strong>${formatPrice(order.total)}</strong> to the account below and use <strong>${escapeHtml(order.reference)}</strong> as the payment reference${deadline ? ` before <strong>${escapeHtml(deadline)}</strong>` : ""}. Unpaid orders are cancelled after that.`,
        )
      : "",
    isTransfer ? bankDetails(bankAccounts, order.total, order.reference) : "",
    isTransfer
      ? paragraph(
          "After paying, upload your transfer receipt (or send it to us on WhatsApp) so we can confirm it quickly.",
        )
      : "",
    button(link, isTransfer ? "Upload proof of payment" : "View your order"),
    itemsTable(order),
    totalsTable(order),
  ].join("");
  const text = [
    `Thanks for your order, ${first}! Reference: ${order.reference}.`,
    isTransfer
      ? `Transfer ${formatPrice(order.total)} to ${bankAccounts.map((a) => `${a.bankName} ${a.accountNumber} (${a.accountName})`).join(" or ")} using ${order.reference} as the reference${deadline ? ` before ${deadline}` : ""}.`
      : "",
    `View or upload proof: ${link}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  return {
    subject: `Order ${order.reference} received${isTransfer ? " — payment details inside" : ""}`,
    html: emailLayout({
      preheader: `Pay ${formatPrice(order.total)} with reference ${order.reference}`,
      body,
      business,
    }),
    text,
  };
}

export function paymentConfirmedEmail(opts: {
  order: OrderDoc;
  business: BusinessInfo;
}): EmailContent {
  const { order, business } = opts;
  const first = order.customer.name.split(" ")[0] ?? order.customer.name;
  const body = [
    heading("Payment confirmed"),
    paragraph(
      `Hi ${escapeHtml(first)}, we've confirmed your payment of <strong>${formatPrice(order.total)}</strong> for order <strong>${escapeHtml(order.reference)}</strong>. Your receipt is attached.`,
    ),
    paragraph(
      order.deliveryMethod === "pickup"
        ? "We're getting your order ready. We'll let you know when it's ready for pickup."
        : "We're getting your order ready and will email you when it ships.",
    ),
    button(orderLink(order.reference), "View your order"),
    itemsTable(order),
    totalsTable(order),
    detailsTable([
      ["Receipt number", escapeHtml(order.receipt?.number ?? "")],
      ["Payment method", PAYMENT_METHOD_LABELS[order.paymentMethod]],
    ]),
  ].join("");
  return {
    subject: `Payment confirmed for order ${order.reference}`,
    html: emailLayout({
      preheader: `Receipt ${order.receipt?.number ?? ""} attached`,
      body,
      business,
    }),
    text: `Hi ${first}, we've confirmed your payment of ${formatPrice(order.total)} for order ${order.reference}. Your receipt (${order.receipt?.number}) is attached.`,
  };
}

export function orderCancelledEmail(opts: {
  order: OrderDoc;
  reason: "expired" | "cancelled";
  note?: string;
  business: BusinessInfo;
}): EmailContent {
  const { order, reason, note, business } = opts;
  const first = order.customer.name.split(" ")[0] ?? order.customer.name;
  const why =
    reason === "expired"
      ? "we didn't receive payment within the payment window, so the items have been released."
      : "it has been cancelled.";
  const body = [
    heading(`Order ${order.reference} cancelled`),
    paragraph(
      `Hi ${escapeHtml(first)}, your order <strong>${escapeHtml(order.reference)}</strong> was cancelled because ${why}`,
    ),
    note ? paragraph(escapeHtml(note)) : "",
    paragraph(
      "If you've already paid, or think this is a mistake, reply to this email or message us on WhatsApp with your reference and we'll sort it out.",
    ),
    button(env.clientUrl, "Continue shopping"),
  ].join("");
  return {
    subject: `Order ${order.reference} cancelled`,
    html: emailLayout({ preheader: `Order ${order.reference} was cancelled`, body, business }),
    text: `Hi ${first}, your order ${order.reference} was cancelled because ${why}${note ? ` ${note}` : ""} If you've already paid, contact us with your reference.`,
  };
}

/* ---------------- Admin alerts ---------------- */

export function adminNewOrderEmail(opts: {
  order: OrderDoc;
  business: BusinessInfo;
}): EmailContent {
  const { order, business } = opts;
  const link = `${env.clientUrl}/admin/orders/${order._id.toString()}`;
  const body = [
    heading(`New order ${order.reference}`),
    detailsTable([
      ["Customer", escapeHtml(order.customer.name)],
      ["Phone", escapeHtml(order.customer.phone)],
      ["Email", escapeHtml(order.customer.email)],
      ["Payment", PAYMENT_METHOD_LABELS[order.paymentMethod]],
      [
        "Delivery",
        order.deliveryMethod === "pickup"
          ? "In-store pickup"
          : escapeHtml(order.deliveryZone?.name ?? ""),
      ],
      ["Total", `<strong>${formatPrice(order.total)}</strong>`],
    ]),
    itemsTable(order),
    button(link, "Open in dashboard"),
  ].join("");
  return {
    subject: `New order ${order.reference} — ${formatPrice(order.total)}`,
    html: emailLayout({
      preheader: `${order.customer.name} · ${formatPrice(order.total)}`,
      body,
      business,
    }),
    text: `New order ${order.reference} from ${order.customer.name} (${order.customer.phone}) for ${formatPrice(order.total)}. ${link}`,
  };
}

export function adminProofUploadedEmail(opts: {
  order: OrderDoc;
  business: BusinessInfo;
}): EmailContent {
  const { order, business } = opts;
  const link = `${env.clientUrl}/admin/orders/${order._id.toString()}`;
  const body = [
    heading(`Transfer proof for ${order.reference}`),
    paragraph(
      `${escapeHtml(order.customer.name)} uploaded proof of a bank transfer of <strong>${formatPrice(order.total)}</strong>. Check your bank account, then confirm the payment in the dashboard.`,
    ),
    button(link, "Review payment"),
  ].join("");
  return {
    subject: `Proof uploaded for ${order.reference} — please confirm`,
    html: emailLayout({
      preheader: `Check ${formatPrice(order.total)} from ${order.customer.name}`,
      body,
      business,
    }),
    text: `${order.customer.name} uploaded transfer proof for ${order.reference} (${formatPrice(order.total)}). Review: ${link}`,
  };
}

/* ---------------- Account emails ---------------- */

export function welcomeEmail(
  name: string,
  business: BusinessInfo = DEFAULT_BUSINESS,
): EmailContent {
  const body = [
    heading(`Welcome, ${name}!`),
    paragraph(
      "Your Dreytheplug account is ready. Track orders, download receipts and save the gadgets you love.",
    ),
    button(env.clientUrl, "Start shopping"),
  ].join("");
  return {
    subject: "Welcome to Dreytheplug",
    html: emailLayout({ preheader: "Your account is ready", body, business }),
    text: `Welcome, ${name}! Your Dreytheplug account is ready. Shop at ${env.clientUrl}`,
  };
}

export function passwordResetEmail(
  name: string,
  token: string,
  business: BusinessInfo = DEFAULT_BUSINESS,
): EmailContent {
  const link = `${env.clientUrl}/reset-password?token=${encodeURIComponent(token)}`;
  const body = [
    heading("Reset your password"),
    paragraph(`Hi ${escapeHtml(name)}, we received a request to reset your password.`),
    button(link, "Choose a new password"),
    paragraph(
      "This link expires in 1 hour. If you didn't ask for this, you can ignore this email.",
    ),
  ].join("");
  return {
    subject: "Reset your Dreytheplug password",
    html: emailLayout({ preheader: "This link expires in 1 hour", body, business }),
    text: `Hi ${name}, reset your Dreytheplug password here (expires in 1 hour): ${link}`,
  };
}
