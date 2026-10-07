import { z } from "zod";
import { emailSchema, passwordSchema } from "./auth.js";
import type { ProductImage } from "./catalog.js";
import {
  addressSchema,
  orderReferenceSchema,
  phoneSchema,
  type Address,
  type DeliveryMethod,
  type OrderEvent,
} from "./checkout.js";
import type { FulfilmentStatus, PaymentMethod, PaymentStatus } from "./enums.js";
import type { MinorUnits } from "./money.js";

/* ---------------- Profile ---------------- */

export const profileUpdateSchema = z.object({
  name: z.string({ error: "Enter your name" }).trim().min(2, "Enter your name").max(80),
  // An empty field removes the phone number.
  phone: z.union([z.literal(""), phoneSchema]).optional(),
});
export type ProfileUpdateInput = z.input<typeof profileUpdateSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z
    .string({ error: "Enter your current password" })
    .min(1, "Enter your current password")
    .max(128),
  newPassword: passwordSchema,
});
export type ChangePasswordInput = z.input<typeof changePasswordSchema>;

/* ---------------- Saved addresses ---------------- */

export const MAX_SAVED_ADDRESSES = 5;

export const savedAddressSchema = addressSchema.extend({
  label: z.string().trim().max(40).optional(),
  fullName: z.string({ error: "Enter a name" }).trim().min(2, "Enter a name").max(80),
  phone: phoneSchema,
  isDefault: z.boolean().default(false),
});
export type SavedAddressInput = z.input<typeof savedAddressSchema>;

export interface SavedAddress extends Address {
  id: string;
  label?: string;
  fullName: string;
  phone: string;
  isDefault: boolean;
}

/* ---------------- Wishlist ---------------- */

export const MAX_WISHLIST_ITEMS = 100;

/* ---------------- Order tracking (guests) ---------------- */

export const trackOrderSchema = z.object({
  reference: orderReferenceSchema,
  email: emailSchema,
});
export type TrackOrderInput = z.input<typeof trackOrderSchema>;

/**
 * What anyone with the reference and email can see: progress, but no address,
 * phone or receipt (those need the emailed order link or signing in).
 */
export interface TrackedOrder {
  reference: string;
  createdAt: string;
  items: { name: string; variantLabel: string; quantity: number; image?: ProductImage }[];
  total: MinorUnits;
  deliveryMethod: DeliveryMethod;
  deliveryZone?: { name: string; eta: string };
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  fulfilmentStatus: FulfilmentStatus;
  expiresAt?: string;
  carrier?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  history: OrderEvent[];
}
