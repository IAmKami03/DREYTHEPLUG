import type { PipelineStage } from "mongoose";
import type { AdminCustomer, AdminCustomerQuery, Paginated, Role } from "@dtp/shared";
import { escapeRegex } from "../catalog/search.js";
import { OrderModel } from "../orders/order.model.js";
import { UserModel } from "./user.model.js";

interface CustomerRow {
  _id: string;
  name: string;
  phone?: string;
  userId?: { toString(): string };
  role?: Role;
  registeredAt?: Date;
  orders: number;
  paidOrders: number;
  totalSpent: number;
  lastOrderAt?: Date;
}

/**
 * Everyone who has an account or has ordered, matched by email: registered
 * customers and guest checkouts in one list, with order counts and spend.
 * Computed on demand, which is fine for a single store's order volume; add a
 * nightly rollup if this ever gets slow.
 */
export async function listCustomers(q: AdminCustomerQuery): Promise<Paginated<AdminCustomer>> {
  const match: Record<string, unknown> = {};
  // After the $group, people without an account have userId: null.
  if (q.type === "registered") match.userId = { $ne: null };
  if (q.type === "guest") match.userId = null;
  if (q.q) {
    const re = new RegExp(escapeRegex(q.q), "i");
    match.$or = [{ _id: re }, { name: re }, { phone: re }];
  }
  const sort: Record<string, 1 | -1> =
    q.sort === "spent"
      ? { totalSpent: -1, _id: 1 }
      : q.sort === "orders"
        ? { orders: -1, _id: 1 }
        : { activityAt: -1, _id: 1 };

  const pipeline: PipelineStage[] = [
    { $sort: { createdAt: 1 } },
    {
      $group: {
        _id: "$customer.email",
        orderName: { $last: "$customer.name" },
        orderPhone: { $last: "$customer.phone" },
        orders: { $sum: 1 },
        paidOrders: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, 1, 0] } },
        totalSpent: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$total", 0] } },
        lastOrderAt: { $max: "$createdAt" },
      },
    },
    {
      $unionWith: {
        coll: UserModel.collection.name,
        pipeline: [
          {
            $project: {
              _id: "$email",
              userId: "$_id",
              userName: "$name",
              userPhone: "$phone",
              role: 1,
              registeredAt: "$createdAt",
            },
          },
        ],
      },
    },
    {
      $group: {
        _id: "$_id",
        userId: { $max: "$userId" },
        userName: { $max: "$userName" },
        userPhone: { $max: "$userPhone" },
        role: { $max: "$role" },
        registeredAt: { $max: "$registeredAt" },
        orderName: { $max: "$orderName" },
        orderPhone: { $max: "$orderPhone" },
        orders: { $sum: { $ifNull: ["$orders", 0] } },
        paidOrders: { $sum: { $ifNull: ["$paidOrders", 0] } },
        totalSpent: { $sum: { $ifNull: ["$totalSpent", 0] } },
        lastOrderAt: { $max: "$lastOrderAt" },
      },
    },
    {
      $project: {
        name: { $ifNull: ["$userName", "$orderName"] },
        phone: { $ifNull: ["$userPhone", "$orderPhone"] },
        userId: 1,
        role: 1,
        registeredAt: 1,
        orders: 1,
        paidOrders: 1,
        totalSpent: 1,
        lastOrderAt: 1,
        activityAt: { $max: ["$lastOrderAt", "$registeredAt"] },
      },
    },
    { $match: match },
    { $sort: sort },
    {
      $facet: {
        items: [{ $skip: (q.page - 1) * q.limit }, { $limit: q.limit }],
        total: [{ $count: "n" }],
      },
    },
  ];

  const [result] = await OrderModel.aggregate<{ items: CustomerRow[]; total: { n: number }[] }>(
    pipeline,
  );
  const total = result?.total[0]?.n ?? 0;
  return {
    items: (result?.items ?? []).map((r) => ({
      email: r._id,
      name: r.name,
      ...(r.phone ? { phone: r.phone } : {}),
      ...(r.userId ? { userId: r.userId.toString() } : {}),
      ...(r.role ? { role: r.role } : {}),
      ...(r.registeredAt ? { registeredAt: r.registeredAt.toISOString() } : {}),
      orders: r.orders,
      paidOrders: r.paidOrders,
      totalSpent: r.totalSpent,
      ...(r.lastOrderAt ? { lastOrderAt: r.lastOrderAt.toISOString() } : {}),
    })),
    page: q.page,
    limit: q.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / q.limit)),
  };
}
