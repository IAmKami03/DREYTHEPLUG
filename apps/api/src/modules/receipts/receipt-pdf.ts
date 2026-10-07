import PDFDocument from "pdfkit";
import { BRAND_COLORS as C, PAYMENT_METHOD_LABELS } from "@dtp/shared";
import { asset } from "../../config/paths.js";
import { env } from "../../config/env.js";
import { formatPrice } from "../../lib/money.js";
import type { BusinessInfo } from "../email/layout.js";
import type { OrderDoc } from "../orders/order.model.js";

const MARGIN = 48;
const PAGE_WIDTH = 595.28; // A4
const CONTENT = PAGE_WIDTH - MARGIN * 2;

const lagosDate = (d: Date) =>
  d.toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: env.STORE_TIMEZONE,
  });

/**
 * Builds the PDF receipt for a paid order. Uses the official logo file and
 * the Inter font (embedded, so the ₦ sign renders — PDF standard fonts lack it).
 */
export function buildReceiptPdf(order: OrderDoc, business: BusinessInfo): Promise<Buffer> {
  if (order.paymentStatus !== "paid" || !order.receipt?.number) {
    return Promise.reject(new Error("Receipts are only issued for paid orders"));
  }
  const receipt = { number: order.receipt.number, issuedAt: order.receipt.issuedAt };

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: MARGIN,
      info: {
        Title: `Receipt ${receipt.number}`,
        Author: business.name,
        Subject: `Order ${order.reference}`,
      },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.registerFont("Inter", asset("fonts", "Inter-Regular.ttf"));
    doc.registerFont("Inter-Bold", asset("fonts", "Inter-Bold.ttf"));

    // Header: logo left, title and receipt meta right.
    doc.image(asset("brand", "logo-with-text.png"), MARGIN, MARGIN, { height: 34 });
    doc.font("Inter-Bold").fontSize(20).fillColor(C.primary).text("RECEIPT", MARGIN, MARGIN, {
      width: CONTENT,
      align: "right",
    });
    doc.font("Inter").fontSize(9).fillColor(C.muted);
    const meta: [string, string][] = [
      ["Receipt no.", receipt.number],
      ["Order ref.", order.reference],
      ["Date paid", lagosDate(order.paidAt ?? receipt.issuedAt ?? new Date())],
      ["Payment method", PAYMENT_METHOD_LABELS[order.paymentMethod]],
    ];
    let y = MARGIN + 30;
    for (const [k, v] of meta) {
      doc
        .font("Inter")
        .fillColor(C.muted)
        .text(`${k}  `, MARGIN, y, { width: CONTENT - 130, align: "right", continued: false });
      doc
        .font("Inter-Bold")
        .fillColor(C.ink)
        .text(v, MARGIN + CONTENT - 130, y, { width: 130, align: "right" });
      y += 14;
    }

    // Brand rule.
    y += 12;
    doc.rect(MARGIN, y, CONTENT, 3).fill(C.primary);
    y += 20;

    // Billed to / Delivery.
    const colW = CONTENT / 2 - 10;
    doc.font("Inter-Bold").fontSize(9).fillColor(C.muted).text("BILLED TO", MARGIN, y);
    doc.text(
      order.deliveryMethod === "pickup" ? "COLLECTION" : "DELIVER TO",
      MARGIN + colW + 20,
      y,
    );
    y += 14;
    doc.font("Inter").fontSize(10).fillColor(C.ink);
    doc.text(
      [order.customer.name, order.customer.email, order.customer.phone].join("\n"),
      MARGIN,
      y,
      { width: colW },
    );
    const deliveryText =
      order.deliveryMethod === "pickup"
        ? "In-store pickup"
        : [
            order.address?.line1,
            order.address?.line2,
            [order.address?.city, order.address?.state].filter(Boolean).join(", "),
            order.deliveryZone?.name ? `Zone: ${order.deliveryZone.name}` : "",
          ]
            .filter(Boolean)
            .join("\n");
    doc.text(deliveryText, MARGIN + colW + 20, y, { width: colW });
    y = Math.max(doc.y, y + 44) + 20;

    // Items table.
    const cols = {
      item: MARGIN,
      qty: MARGIN + CONTENT * 0.58,
      unit: MARGIN + CONTENT * 0.68,
      amount: MARGIN + CONTENT * 0.84,
    };
    const colWidth = {
      item: CONTENT * 0.56,
      qty: CONTENT * 0.1,
      unit: CONTENT * 0.16,
      amount: CONTENT * 0.16,
    };
    doc.rect(MARGIN, y, CONTENT, 22).fill(C.surface);
    doc.font("Inter-Bold").fontSize(9).fillColor(C.primary);
    doc.text("ITEM", cols.item + 8, y + 7, { width: colWidth.item });
    doc.text("QTY", cols.qty, y + 7, { width: colWidth.qty, align: "center" });
    doc.text("UNIT PRICE", cols.unit, y + 7, { width: colWidth.unit, align: "right" });
    doc.text("AMOUNT", cols.amount, y + 7, { width: colWidth.amount - 8, align: "right" });
    y += 30;

    doc.font("Inter").fontSize(10).fillColor(C.ink);
    for (const line of order.items) {
      if (y > 720) {
        doc.addPage();
        y = MARGIN;
      }
      const startY = y;
      doc
        .font("Inter")
        .fillColor(C.ink)
        .text(line.name, cols.item + 8, y, { width: colWidth.item - 8 });
      if (line.variantLabel)
        doc
          .fontSize(8.5)
          .fillColor(C.muted)
          .text(`${line.variantLabel} · ${line.sku}`, { width: colWidth.item - 8 });
      else
        doc
          .fontSize(8.5)
          .fillColor(C.muted)
          .text(line.sku, { width: colWidth.item - 8 });
      // Measure the row from the description column, before the other columns move doc.y.
      const rowBottom = doc.y;
      doc.fontSize(10).fillColor(C.ink);
      doc.text(String(line.quantity), cols.qty, startY, { width: colWidth.qty, align: "center" });
      doc.text(formatPrice(line.unitPrice), cols.unit, startY, {
        width: colWidth.unit,
        align: "right",
      });
      doc.text(formatPrice(line.lineTotal), cols.amount, startY, {
        width: colWidth.amount - 8,
        align: "right",
      });
      y = Math.max(rowBottom, startY + 14) + 6;
      doc
        .moveTo(MARGIN, y)
        .lineTo(MARGIN + CONTENT, y)
        .lineWidth(0.75)
        .strokeColor(C.surface)
        .stroke();
      y += 10;
    }

    // Totals.
    y += 8;
    const totals: [string, string][] = [["Subtotal", formatPrice(order.subtotal)]];
    if (order.discount)
      totals.push([
        `Discount${order.coupon?.code ? ` (${order.coupon.code})` : ""}`,
        `−${formatPrice(order.discount)}`,
      ]);
    totals.push([
      order.deliveryMethod === "pickup" ? "Pickup" : "Delivery fee",
      order.deliveryFee ? formatPrice(order.deliveryFee) : "Free",
    ]);
    const labelX = MARGIN + CONTENT * 0.5;
    const labelW = CONTENT * 0.32;
    for (const [k, v] of totals) {
      doc
        .font("Inter")
        .fontSize(10)
        .fillColor(C.muted)
        .text(k, labelX, y, { width: labelW, align: "right" });
      doc.fillColor(C.ink).text(v, cols.amount, y, { width: colWidth.amount - 8, align: "right" });
      y += 18;
    }
    y += 4;
    doc.rect(labelX, y, CONTENT * 0.5, 30).fill(C.primary);
    doc.font("Inter-Bold").fontSize(12).fillColor(C.background);
    doc.text("Total paid", labelX + 10, y + 9, { width: labelW - 10, align: "right" });
    doc.text(formatPrice(order.total), cols.amount - 10, y + 9, {
      width: colWidth.amount + 2,
      align: "right",
    });
    y += 56;

    // Footer: business details.
    doc
      .font("Inter-Bold")
      .fontSize(10)
      .fillColor(C.ink)
      .text(`Thank you for shopping with ${business.name}!`, MARGIN, y, {
        width: CONTENT,
        align: "center",
      });
    y += 18;
    doc
      .font("Inter")
      .fontSize(8.5)
      .fillColor(C.muted)
      .text(
        [business.name, business.address, `${business.phone} · ${business.email}`]
          .filter(Boolean)
          .join("  ·  "),
        MARGIN,
        y,
        { width: CONTENT, align: "center" },
      );
    doc.text("Keep this receipt for warranty claims.", MARGIN, doc.y + 4, {
      width: CONTENT,
      align: "center",
    });

    doc.end();
  });
}
