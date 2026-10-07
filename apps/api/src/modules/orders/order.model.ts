import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";
import {
  DELIVERY_METHODS,
  FULFILMENT_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
} from "@dtp/shared";

/** Snapshot of what was bought, at the price paid. Never changes after placing. */
const orderLineSchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    variant: { type: Schema.Types.ObjectId, required: true },
    slug: { type: String, required: true },
    name: { type: String, required: true },
    variantLabel: { type: String, default: "" },
    sku: { type: String, required: true },
    image: { url: String, publicId: String },
    unitPrice: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 },
    lineTotal: { type: Number, required: true },
  },
  { _id: false },
);

const customerSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, lowercase: true },
    phone: { type: String, required: true },
  },
  { _id: false },
);

const historySchema = new Schema(
  {
    type: { type: String, enum: ["placed", "payment", "fulfilment", "note"], required: true },
    status: { type: String, required: true },
    message: { type: String, default: "" },
    at: { type: Date, default: () => new Date() },
    by: { type: String },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    reference: { type: String, required: true, unique: true },
    user: { type: Schema.Types.ObjectId, ref: "User", index: true },
    customer: { type: customerSchema, required: true },
    items: { type: [orderLineSchema], required: true },

    subtotal: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    coupon: { code: String, description: String, couponId: Schema.Types.ObjectId },
    deliveryMethod: { type: String, enum: DELIVERY_METHODS, required: true },
    deliveryZone: { zoneId: Schema.Types.ObjectId, name: String, eta: String },
    address: {
      line1: String,
      line2: String,
      city: String,
      state: String,
      landmark: String,
    },
    deliveryFee: { type: Number, default: 0 },
    total: { type: Number, required: true },
    currency: { type: String, required: true },
    notes: { type: String },

    paymentMethod: { type: String, enum: PAYMENT_METHODS, required: true },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: "awaiting_payment" },
    fulfilmentStatus: { type: String, enum: FULFILMENT_STATUSES, default: "pending" },
    // Unpaid bank transfers are cancelled (and stock released) after this time.
    expiresAt: { type: Date },
    paidAt: { type: Date },
    // The Paystack transaction reference that paid this order.
    paystackRef: { type: String, sparse: true, unique: true },
    paystack: {
      // One per checkout attempt (a customer may close Paystack and try again).
      attempts: { type: [{ reference: String, createdAt: Date, _id: false }], default: undefined },
      transactionId: String,
      channel: String,
    },
    // Paid after its window, when the items had already been sold: staff must refund or restock.
    stockShortfall: { type: Boolean },
    transferProof: {
      publicId: String,
      resourceType: String,
      format: String,
      contentType: String,
      uploadedAt: Date,
    },
    receipt: { number: String, issuedAt: Date },
    trackingNumber: { type: String },
    trackingUrl: { type: String },
    carrier: { type: String },
    shippedAt: { type: Date },
    deliveredAt: { type: Date },
    refund: {
      amount: Number,
      reason: String,
      reference: String,
      at: Date,
      by: String,
      restocked: Boolean,
      // Card refunds are processed by Paystack: pending → processed (or failed).
      status: { type: String, enum: ["pending", "processed", "failed"] },
      providerId: String,
    },
    // SHA-256 of the guest access token; the token itself is only ever shown to the customer.
    accessTokenHash: { type: String, required: true, select: false },
    // True once reserved stock has been given back (expiry or cancellation).
    stockReleased: { type: Boolean, default: false },
    history: { type: [historySchema], default: [] },
  },
  { timestamps: true },
);

orderSchema.index({ paymentStatus: 1, expiresAt: 1 });
orderSchema.index({ createdAt: -1 });
orderSchema.index({ paymentStatus: 1, paidAt: -1 });
orderSchema.index({ fulfilmentStatus: 1 });
orderSchema.index({ "paystack.attempts.reference": 1 });
orderSchema.index({ "customer.phone": 1 });
orderSchema.index({ "customer.email": 1 });

export type Order = InferSchemaType<typeof orderSchema>;
export type OrderDoc = HydratedDocument<Order>;
export const OrderModel = model("Order", orderSchema);
