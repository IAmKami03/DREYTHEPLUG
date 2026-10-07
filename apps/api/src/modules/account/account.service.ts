import { Types } from "mongoose";
import {
  MAX_SAVED_ADDRESSES,
  MAX_WISHLIST_ITEMS,
  type ProductSummary,
  type SavedAddress,
  type savedAddressSchema,
} from "@dtp/shared";
import type { z } from "zod";
import { conflict, notFound } from "../../lib/errors.js";
import { SUMMARY_PROJECTION } from "../catalog/catalog.service.js";
import { type LeanProduct, toSummary } from "../catalog/mappers.js";
import { ProductModel } from "../catalog/product.model.js";
import { type User, UserModel } from "../users/user.model.js";

type AddressInput = z.output<typeof savedAddressSchema>;
type StoredAddress = User["addresses"][number] & { _id: Types.ObjectId };

/* ---------------- Addresses ---------------- */

export function toSavedAddress(a: StoredAddress): SavedAddress {
  return {
    id: a._id.toString(),
    ...(a.label ? { label: a.label } : {}),
    fullName: a.fullName,
    phone: a.phone,
    line1: a.line1,
    ...(a.line2 ? { line2: a.line2 } : {}),
    city: a.city,
    state: a.state,
    ...(a.landmark ? { landmark: a.landmark } : {}),
    isDefault: Boolean(a.isDefault),
  };
}

export async function listAddresses(userId: string): Promise<SavedAddress[]> {
  const user = await UserModel.findById(userId, { addresses: 1 }).lean();
  if (!user) throw notFound();
  return (user.addresses as StoredAddress[]).map(toSavedAddress);
}

/** Clears the default flag on every address except `keep`. */
async function setDefault(userId: string, keep: Types.ObjectId) {
  await UserModel.updateOne(
    { _id: userId },
    { $set: { "addresses.$[other].isDefault": false } },
    { arrayFilters: [{ "other._id": { $ne: keep } }] },
  );
  await UserModel.updateOne(
    { _id: userId, "addresses._id": keep },
    { $set: { "addresses.$.isDefault": true } },
  );
}

/** Makes sure exactly one address is the default (the first, if none is). */
async function ensureDefault(userId: string) {
  const user = await UserModel.findById(userId, { addresses: 1 }).lean();
  const addresses = (user?.addresses ?? []) as StoredAddress[];
  const first = addresses[0];
  if (first && !addresses.some((a) => a.isDefault)) await setDefault(userId, first._id);
}

export async function addAddress(userId: string, input: AddressInput): Promise<SavedAddress[]> {
  const _id = new Types.ObjectId();
  // The size check is part of the update, so parallel requests can't exceed the limit.
  const res = await UserModel.updateOne(
    {
      _id: userId,
      $expr: { $lt: [{ $size: { $ifNull: ["$addresses", []] } }, MAX_SAVED_ADDRESSES] },
    },
    { $push: { addresses: { ...input, _id, isDefault: false } } },
  );
  if (res.matchedCount === 0) {
    throw conflict(`You can save up to ${MAX_SAVED_ADDRESSES} addresses. Delete one first.`);
  }
  if (input.isDefault) await setDefault(userId, _id);
  else await ensureDefault(userId);
  return listAddresses(userId);
}

export async function updateAddress(
  userId: string,
  addressId: string,
  input: AddressInput,
): Promise<SavedAddress[]> {
  const _id = new Types.ObjectId(addressId);
  const fields = Object.fromEntries(
    ["label", "fullName", "phone", "line1", "line2", "city", "state", "landmark"].map((k) => [
      `addresses.$.${k}`,
      (input as Record<string, unknown>)[k] ?? null,
    ]),
  );
  const res = await UserModel.updateOne({ _id: userId, "addresses._id": _id }, { $set: fields });
  if (res.matchedCount === 0) throw notFound("Address not found");
  if (input.isDefault) await setDefault(userId, _id);
  return listAddresses(userId);
}

export async function deleteAddress(userId: string, addressId: string): Promise<SavedAddress[]> {
  const _id = new Types.ObjectId(addressId);
  // Match on the address itself: timestamps make every update count as "modified".
  const res = await UserModel.updateOne(
    { _id: userId, "addresses._id": _id },
    { $pull: { addresses: { _id } } },
  );
  if (res.matchedCount === 0) throw notFound("Address not found");
  await ensureDefault(userId);
  return listAddresses(userId);
}

/** Saves a checkout address unless it's already saved or the address book is full. */
export async function saveAddressFromCheckout(
  userId: string,
  address: Omit<AddressInput, "isDefault">,
): Promise<void> {
  const existing = await listAddresses(userId);
  const same = (a: SavedAddress) =>
    a.line1.toLowerCase() === address.line1.toLowerCase() &&
    a.city.toLowerCase() === address.city.toLowerCase() &&
    a.state.toLowerCase() === address.state.toLowerCase();
  if (existing.length >= MAX_SAVED_ADDRESSES || existing.some(same)) return;
  await addAddress(userId, { ...address, isDefault: existing.length === 0 });
}

/* ---------------- Wishlist ---------------- */

/** Saved products that are still for sale, most recently saved first. */
export async function listWishlist(userId: string): Promise<ProductSummary[]> {
  const user = await UserModel.findById(userId, { wishlist: 1 }).lean();
  const ids = (user?.wishlist ?? []) as Types.ObjectId[];
  if (ids.length === 0) return [];
  const products = await ProductModel.aggregate<LeanProduct>([
    { $match: { _id: { $in: ids }, status: "active" } },
    { $project: SUMMARY_PROJECTION },
  ]);
  const byId = new Map(products.map((p) => [p._id.toString(), p]));
  return ids.flatMap((id) => {
    const p = byId.get(id.toString());
    return p ? [toSummary(p)] : [];
  });
}

export async function addToWishlist(userId: string, productId: string): Promise<void> {
  const product = new Types.ObjectId(productId);
  if (!(await ProductModel.exists({ _id: product, status: "active" }))) {
    throw notFound("Product not found");
  }
  const res = await UserModel.updateOne(
    {
      _id: userId,
      wishlist: { $ne: product },
      $expr: { $lt: [{ $size: { $ifNull: ["$wishlist", []] } }, MAX_WISHLIST_ITEMS] },
    },
    { $push: { wishlist: { $each: [product], $position: 0 } } },
  );
  if (res.matchedCount === 0) {
    const already = await UserModel.exists({ _id: userId, wishlist: product });
    if (!already) {
      throw conflict(
        `Your wishlist is full (${MAX_WISHLIST_ITEMS} items). Remove something first.`,
      );
    }
  }
}

export async function removeFromWishlist(userId: string, productId: string): Promise<void> {
  await UserModel.updateOne(
    { _id: userId },
    { $pull: { wishlist: new Types.ObjectId(productId) } },
  );
}
