import { type InferSchemaType, Schema, model } from "mongoose";

/**
 * Every webhook we accept, keyed so a redelivered event is recognised and
 * skipped (Paystack retries until it gets a 200). Also an audit trail.
 */
const paymentEventSchema = new Schema(
  {
    provider: { type: String, required: true, default: "paystack" },
    key: { type: String, required: true, unique: true },
    event: { type: String, required: true },
    reference: { type: String, index: true },
    outcome: { type: String, default: "received" },
    processedAt: { type: Date },
    payload: { type: Schema.Types.Mixed },
  },
  { timestamps: true },
);

// Keep a year of history.
paymentEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 86_400 });

export type PaymentEvent = InferSchemaType<typeof paymentEventSchema>;
export const PaymentEventModel = model("PaymentEvent", paymentEventSchema);
