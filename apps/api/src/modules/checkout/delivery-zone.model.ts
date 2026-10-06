import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";
import type { DeliveryZone } from "@dtp/shared";

const deliveryZoneSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    fee: { type: Number, required: true, min: 0 },
    eta: { type: String, default: "" },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type DeliveryZoneDoc = HydratedDocument<InferSchemaType<typeof deliveryZoneSchema>>;
export const DeliveryZoneModel = model("DeliveryZone", deliveryZoneSchema);

export function toDeliveryZone(z: DeliveryZoneDoc): DeliveryZone {
  return {
    id: z._id.toString(),
    name: z.name,
    description: z.description ?? "",
    fee: z.fee,
    eta: z.eta ?? "",
    sortOrder: z.sortOrder ?? 0,
    isActive: z.isActive ?? true,
  };
}
