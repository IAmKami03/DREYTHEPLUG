/**
 * Writes a sample receipt PDF (fake order data) for checking the design.
 *
 *   npm run receipt:preview -w @dtp/api -- receipt.pdf
 */
import { writeFileSync } from "node:fs";
import { Types } from "mongoose";
import { OrderModel } from "../modules/orders/order.model.js";
import { buildReceiptPdf } from "../modules/receipts/receipt-pdf.js";
const order = new OrderModel({
  reference: "DTP-24A7K9",
  customer: { name: "Chidi Okafor", email: "chidi@example.com", phone: "+234 803 000 0000" },
  items: [
    {
      product: new Types.ObjectId(),
      variant: new Types.ObjectId(),
      slug: "x",
      name: "iPhone 15 Pro Max",
      variantLabel: "256GB / 8GB / Black Titanium",
      sku: "IP15PM-256-BLK",
      unitPrice: 1_199_000_00,
      quantity: 1,
      lineTotal: 1_199_000_00,
    },
    {
      product: new Types.ObjectId(),
      variant: new Types.ObjectId(),
      slug: "y",
      name: "Apple 20W USB-C Power Adapter",
      variantLabel: "White",
      sku: "APL-20W-USBC",
      unitPrice: 28_000_00,
      quantity: 2,
      lineTotal: 56_000_00,
    },
  ],
  subtotal: 1_255_000_00,
  discount: 20_000_00,
  coupon: { code: "WELCOME10", description: "" },
  deliveryMethod: "delivery",
  deliveryZone: { name: "Lagos Mainland", eta: "1–2 days" },
  address: { line1: "12 Allen Avenue", city: "Ikeja", state: "Lagos" },
  deliveryFee: 3_000_00,
  total: 1_238_000_00,
  currency: "NGN",
  paymentMethod: "bank_transfer",
  paymentStatus: "paid",
  paidAt: new Date(),
  receipt: { number: "RCP-2026-000001", issuedAt: new Date() },
  accessTokenHash: "x",
});
const pdf = await buildReceiptPdf(order, {
  name: "Dreytheplug",
  address: "Shop address, Lagos, Nigeria",
  phone: "+234 800 000 0000",
  email: "hello@example.com",
  whatsapp: "2348000000000",
});
const out = process.argv[2] ?? "receipt-preview.pdf";
writeFileSync(out, pdf);
console.warn(`Wrote ${out} (${pdf.length} bytes)`);
