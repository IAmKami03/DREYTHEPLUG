import type { AdminOrder, Order, OrderEvent } from "@dtp/shared";
import type { OrderDoc } from "./order.model.js";

export function toOrder(o: OrderDoc): Order {
  return {
    id: o._id.toString(),
    reference: o.reference,
    createdAt: o.createdAt.toISOString(),
    customer: { name: o.customer.name, email: o.customer.email, phone: o.customer.phone },
    items: o.items.map((l) => ({
      productId: l.product.toString(),
      variantId: l.variant.toString(),
      slug: l.slug,
      name: l.name,
      variantLabel: l.variantLabel ?? "",
      sku: l.sku,
      ...(l.image?.url ? { image: { url: l.image.url } } : {}),
      unitPrice: l.unitPrice,
      quantity: l.quantity,
      lineTotal: l.lineTotal,
    })),
    subtotal: o.subtotal,
    discount: o.discount ?? 0,
    ...(o.coupon?.code
      ? { coupon: { code: o.coupon.code, description: o.coupon.description ?? "" } }
      : {}),
    deliveryMethod: o.deliveryMethod,
    ...(o.deliveryZone?.name
      ? { deliveryZone: { name: o.deliveryZone.name, eta: o.deliveryZone.eta ?? "" } }
      : {}),
    ...(o.address?.line1
      ? {
          address: {
            line1: o.address.line1,
            ...(o.address.line2 ? { line2: o.address.line2 } : {}),
            city: o.address.city ?? "",
            state: o.address.state ?? "",
            ...(o.address.landmark ? { landmark: o.address.landmark } : {}),
          },
        }
      : {}),
    deliveryFee: o.deliveryFee ?? 0,
    total: o.total,
    currency: o.currency,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    fulfilmentStatus: o.fulfilmentStatus,
    ...(o.expiresAt ? { expiresAt: o.expiresAt.toISOString() } : {}),
    ...(o.paidAt ? { paidAt: o.paidAt.toISOString() } : {}),
    ...(o.receipt?.number ? { receiptNumber: o.receipt.number } : {}),
    hasTransferProof: Boolean(o.transferProof?.publicId),
    ...(o.trackingNumber ? { trackingNumber: o.trackingNumber } : {}),
    ...(o.carrier ? { carrier: o.carrier } : {}),
    ...(o.notes ? { notes: o.notes } : {}),
    history: o.history.map((h): OrderEvent => ({
      type: h.type,
      status: h.status,
      message: h.message ?? "",
      at: h.at.toISOString(),
      // Staff names stay internal; customers just see the event.
    })),
  };
}

export function toAdminOrder(o: OrderDoc): AdminOrder {
  return {
    ...toOrder(o),
    history: o.history.map((h) => ({
      type: h.type,
      status: h.status,
      message: h.message ?? "",
      at: h.at.toISOString(),
      ...(h.by ? { by: h.by } : {}),
    })),
    ...(o.transferProof?.publicId
      ? {
          transferProof: {
            uploadedAt: o.transferProof.uploadedAt?.toISOString() ?? "",
            contentType: o.transferProof.contentType ?? "",
          },
        }
      : {}),
    ...(o.user ? { userId: o.user.toString() } : {}),
  };
}
