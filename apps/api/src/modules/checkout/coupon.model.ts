import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";
import { COUPON_TYPES, type Coupon } from "@dtp/shared";

const couponSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: { type: String, default: "" },
    type: { type: String, enum: COUPON_TYPES, required: true },
    value: { type: Number, required: true, min: 1 },
    minSubtotal: { type: Number, default: 0 },
    maxDiscount: { type: Number },
    startsAt: { type: Date },
    endsAt: { type: Date },
    usageLimit: { type: Number },
    // Incremented atomically when an order uses the code; released if the order is cancelled.
    usedCount: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type CouponDoc = HydratedDocument<InferSchemaType<typeof couponSchema>>;
export const CouponModel = model("Coupon", couponSchema);

export function toCoupon(c: CouponDoc): Coupon {
  return {
    id: c._id.toString(),
    code: c.code,
    description: c.description ?? "",
    type: c.type,
    value: c.value,
    minSubtotal: c.minSubtotal ?? 0,
    ...(c.maxDiscount != null ? { maxDiscount: c.maxDiscount } : {}),
    ...(c.startsAt ? { startsAt: c.startsAt.toISOString() } : {}),
    ...(c.endsAt ? { endsAt: c.endsAt.toISOString() } : {}),
    ...(c.usageLimit != null ? { usageLimit: c.usageLimit } : {}),
    usedCount: c.usedCount ?? 0,
    isActive: c.isActive ?? true,
  };
}
