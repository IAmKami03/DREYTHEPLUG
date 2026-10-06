import type { Types } from "mongoose";
import type { Paginated, Review, ReviewInput } from "@dtp/shared";
import { conflict, notFound } from "../../lib/errors.js";
import { OrderModel } from "../orders/order.model.js";
import { UserModel } from "../users/user.model.js";
import { ProductModel } from "./product.model.js";
import { ReviewModel } from "./review.model.js";

const PAGE_SIZE = 10;

async function productIdForSlug(slug: string): Promise<Types.ObjectId> {
  const product = await ProductModel.findOne({ slug, status: "active" }, { _id: 1 }).lean();
  if (!product) throw notFound("Product not found");
  return product._id;
}

/** Recomputes the cached rating on the product from published reviews. */
export async function refreshRating(productId: Types.ObjectId): Promise<void> {
  const [agg] = await ReviewModel.aggregate<{ avg: number; n: number }>([
    { $match: { product: productId, status: "published" } },
    { $group: { _id: null, avg: { $avg: "$rating" }, n: { $sum: 1 } } },
  ]);
  await ProductModel.updateOne(
    { _id: productId },
    { $set: { ratingAvg: agg?.avg ?? 0, ratingCount: agg?.n ?? 0 } },
  );
}

export async function listReviews(slug: string, page: number): Promise<Paginated<Review>> {
  const product = await productIdForSlug(slug);
  const filter = { product, status: "published" as const };
  const [docs, total] = await Promise.all([
    ReviewModel.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
    ReviewModel.countDocuments(filter),
  ]);
  return {
    items: docs.map((r) => ({
      id: r._id.toString(),
      userName: r.userName,
      rating: r.rating,
      title: r.title ?? "",
      body: r.body,
      verifiedPurchase: r.verifiedPurchase ?? false,
      createdAt: r.createdAt.toISOString(),
    })),
    page,
    limit: PAGE_SIZE,
    total,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function createReview(
  slug: string,
  userId: string,
  input: ReviewInput,
): Promise<void> {
  const product = await productIdForSlug(slug);
  const user = await UserModel.findById(userId, { name: 1 }).lean();
  if (!user) throw notFound("Account not found");
  // Public name: first name and last initial.
  const [first = "Customer", last] = user.name.split(/\s+/);
  try {
    await ReviewModel.create({
      product,
      user: user._id,
      userName: last ? `${first} ${last[0]}.` : first,
      rating: input.rating,
      title: input.title ?? "",
      body: input.body,
      verifiedPurchase: Boolean(
        await OrderModel.exists({
          user: user._id,
          paymentStatus: "paid",
          "items.product": product,
        }),
      ),
    });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      throw conflict("You have already reviewed this product.");
    }
    throw err;
  }
  await refreshRating(product);
}
