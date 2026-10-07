import type { PaymentMethod, SalesOverview, SalesPoint, SalesRange } from "@dtp/shared";
import { env } from "../../config/env.js";
import { OrderModel } from "../orders/order.model.js";

const DAY = 86_400_000;
const RANGES: Record<SalesRange, { days: number; bucket: SalesOverview["bucket"] }> = {
  "7d": { days: 7, bucket: "day" },
  "30d": { days: 30, bucket: "day" },
  "90d": { days: 90, bucket: "week" },
  "12m": { days: 365, bucket: "month" },
};

/** YYYY-MM-DD of an instant in the store's time zone. */
function localDate(d: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** Bucket key matching what the aggregation produces ($dateTrunc, weeks start Monday). */
function bucketKey(d: Date, bucket: SalesOverview["bucket"], timeZone: string): string {
  const day = localDate(d, timeZone);
  if (bucket === "month") return day.slice(0, 7);
  if (bucket === "day") return day;
  const [y, m, dd] = day.split("-").map(Number) as [number, number, number];
  const utc = new Date(Date.UTC(y, m - 1, dd));
  utc.setUTCDate(utc.getUTCDate() - ((utc.getUTCDay() + 6) % 7));
  return utc.toISOString().slice(0, 10);
}

/** Every bucket in the range, in order, so days without sales still show as zero. */
export function bucketKeys(
  from: Date,
  to: Date,
  bucket: SalesOverview["bucket"],
  timeZone: string,
): string[] {
  const keys = new Set<string>();
  // Hourly steps are cheap (≤ 8,760) and stay correct across DST changes.
  for (let t = from.getTime(); t <= to.getTime(); t += 3_600_000) {
    keys.add(bucketKey(new Date(t), bucket, timeZone));
  }
  keys.add(bucketKey(to, bucket, timeZone));
  return [...keys];
}

interface Totals {
  revenue: number;
  orders: number;
}

export async function salesOverview(range: SalesRange, now = new Date()): Promise<SalesOverview> {
  const { days, bucket } = RANGES[range];
  const timeZone = env.STORE_TIMEZONE;
  const to = now;
  const from = new Date(to.getTime() - days * DAY);
  const previousFrom = new Date(from.getTime() - days * DAY);

  const paidIn = (start: Date, end: Date) => ({
    paymentStatus: "paid",
    paidAt: { $gte: start, $lt: end },
  });
  const totals = { _id: null, revenue: { $sum: "$total" }, orders: { $sum: 1 } };

  const [current] = await OrderModel.aggregate<{
    totals: Totals[];
    series: { _id: string; revenue: number; orders: number }[];
    top: {
      _id: { toString(): string };
      name: string;
      slug: string;
      quantity: number;
      revenue: number;
    }[];
    methods: { _id: PaymentMethod; revenue: number; orders: number }[];
  }>([
    { $match: paidIn(from, new Date(to.getTime() + 1)) },
    {
      $facet: {
        totals: [{ $group: totals }],
        series: [
          {
            $group: {
              _id: {
                $dateToString: {
                  date: {
                    $dateTrunc: {
                      date: "$paidAt",
                      unit: bucket,
                      timezone: timeZone,
                      startOfWeek: "monday",
                    },
                  },
                  format: bucket === "month" ? "%Y-%m" : "%Y-%m-%d",
                  timezone: timeZone,
                },
              },
              revenue: { $sum: "$total" },
              orders: { $sum: 1 },
            },
          },
        ],
        top: [
          { $unwind: "$items" },
          {
            $group: {
              _id: "$items.product",
              name: { $last: "$items.name" },
              slug: { $last: "$items.slug" },
              quantity: { $sum: "$items.quantity" },
              revenue: { $sum: "$items.lineTotal" },
            },
          },
          { $sort: { revenue: -1, quantity: -1 } },
          { $limit: 5 },
        ],
        methods: [
          { $group: { _id: "$paymentMethod", revenue: { $sum: "$total" }, orders: { $sum: 1 } } },
          { $sort: { revenue: -1 } },
        ],
      },
    },
  ]);

  const [previous, refunds, awaitingPayment, proofUploaded, toFulfil, inTransit] =
    await Promise.all([
      OrderModel.aggregate<Totals>([{ $match: paidIn(previousFrom, from) }, { $group: totals }]),
      OrderModel.aggregate<Totals>([
        {
          $match: {
            paymentStatus: "refunded",
            "refund.at": { $gte: from, $lte: to },
          },
        },
        { $group: { _id: null, revenue: { $sum: "$refund.amount" }, orders: { $sum: 1 } } },
      ]),
      OrderModel.countDocuments({ paymentStatus: "awaiting_payment" }),
      OrderModel.countDocuments({ paymentStatus: "proof_uploaded" }),
      OrderModel.countDocuments({ paymentStatus: "paid", fulfilmentStatus: "processing" }),
      OrderModel.countDocuments({
        paymentStatus: "paid",
        fulfilmentStatus: { $in: ["shipped", "ready_for_pickup"] },
      }),
    ]);

  const t = current?.totals[0] ?? { revenue: 0, orders: 0 };
  const byKey = new Map((current?.series ?? []).map((p) => [p._id, p]));
  const series: SalesPoint[] = bucketKeys(from, to, bucket, timeZone).map((key) => ({
    key,
    revenue: byKey.get(key)?.revenue ?? 0,
    orders: byKey.get(key)?.orders ?? 0,
  }));

  return {
    range,
    from: from.toISOString(),
    to: to.toISOString(),
    bucket,
    currency: env.CURRENCY,
    revenue: t.revenue,
    orders: t.orders,
    averageOrderValue: t.orders ? Math.round(t.revenue / t.orders) : 0,
    refunds: { count: refunds[0]?.orders ?? 0, amount: refunds[0]?.revenue ?? 0 },
    previous: { revenue: previous[0]?.revenue ?? 0, orders: previous[0]?.orders ?? 0 },
    series,
    topProducts: (current?.top ?? []).map((p) => ({
      productId: p._id.toString(),
      name: p.name,
      slug: p.slug,
      quantity: p.quantity,
      revenue: p.revenue,
    })),
    paymentMethods: (current?.methods ?? []).map((m) => ({
      method: m._id,
      orders: m.orders,
      revenue: m.revenue,
    })),
    attention: { awaitingPayment, proofUploaded, toFulfil, inTransit },
  };
}
