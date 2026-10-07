import type { ClientSession, Types } from "mongoose";
import { AppError } from "../../lib/errors.js";
import { ProductModel } from "../catalog/product.model.js";

export interface StockLine {
  product: Types.ObjectId;
  variant: Types.ObjectId;
  quantity: number;
  name: string;
  variantLabel?: string;
}

/** Recomputes the cached total from active variants, atomically (pipeline update). */
const recomputeTotalStock = [
  {
    $set: {
      totalStock: {
        $sum: {
          $map: {
            input: { $filter: { input: "$variants", cond: { $ne: ["$$this.isActive", false] } } },
            in: "$$this.stock",
          },
        },
      },
    },
  },
];

/**
 * Reserves stock for each line with a single conditional decrement: the update
 * only matches while the variant is active and has enough stock, so two
 * customers can never buy the last unit. Must run inside a transaction so a
 * failure on any line rolls back the earlier ones.
 */
export async function reserveStock(lines: StockLine[], session: ClientSession): Promise<void> {
  for (const line of lines) {
    const res = await ProductModel.updateOne(
      {
        _id: line.product,
        status: "active",
        variants: {
          $elemMatch: { _id: line.variant, isActive: true, stock: { $gte: line.quantity } },
        },
      },
      { $inc: { "variants.$.stock": -line.quantity, totalStock: -line.quantity } },
      { session },
    );
    if (res.modifiedCount !== 1) {
      const label = line.variantLabel ? ` (${line.variantLabel})` : "";
      throw new AppError(
        409,
        "OUT_OF_STOCK",
        `Sorry, ${line.name}${label} just sold out or has less stock than you asked for.`,
        { [`item.${line.variant.toString()}`]: "Not enough stock" },
      );
    }
  }
}

/** Puts reserved stock back (expiry or cancellation). */
export async function releaseStock(lines: StockLine[], session: ClientSession): Promise<void> {
  for (const line of lines) {
    await ProductModel.updateOne(
      { _id: line.product, "variants._id": line.variant },
      { $inc: { "variants.$.stock": line.quantity } },
      { session },
    );
    await ProductModel.updateOne({ _id: line.product }, recomputeTotalStock, {
      session,
      updatePipeline: true,
    });
  }
}
