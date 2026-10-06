import { Schema, model } from "mongoose";

/** Saved cart for signed-in customers (guests keep theirs in the browser). */
const cartSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    items: {
      type: [
        new Schema(
          {
            productId: { type: Schema.Types.ObjectId, required: true },
            variantId: { type: Schema.Types.ObjectId, required: true },
            quantity: { type: Number, required: true, min: 1 },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
  },
  { timestamps: true },
);

export const CartModel = model("Cart", cartSchema);
