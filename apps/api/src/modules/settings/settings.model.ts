import { type InferSchemaType, Schema, model } from "mongoose";
import { PAYMENT_METHODS } from "@dtp/shared";

/**
 * Store-wide settings. A single document (key "store"), edited from the admin
 * dashboard (admins only). Defaults below are placeholders until confirmed.
 */
const bankAccountSchema = new Schema(
  {
    bankName: { type: String, required: true },
    accountName: { type: String, required: true },
    accountNumber: { type: String, required: true },
  },
  { _id: false },
);

const settingsSchema = new Schema(
  {
    key: { type: String, default: "store", unique: true },
    business: {
      name: { type: String, default: "Dreytheplug" },
      address: { type: String, default: "Shop address, Lagos, Nigeria" },
      phone: { type: String, default: "+234 800 000 0000" },
      email: { type: String, default: "hello@example.com" },
      whatsapp: { type: String, default: "2348000000000" },
    },
    bankAccounts: {
      type: [bankAccountSchema],
      default: [
        {
          bankName: "Bank name (placeholder)",
          accountName: "Dreytheplug",
          accountNumber: "0000000000",
        },
      ],
    },
    paymentMethods: { type: [String], enum: PAYMENT_METHODS, default: ["bank_transfer"] },
    transferWindowHours: { type: Number, default: 24, min: 1, max: 168 },
    freeDeliveryThreshold: { type: Number, min: 0 },
    pickup: {
      enabled: { type: Boolean, default: true },
      address: { type: String, default: "Shop address, Lagos, Nigeria" },
      hours: { type: String, default: "Mon–Sat, 9am–6pm" },
    },
    orderAlertEmails: { type: [String], default: [] },
    updatedBy: { type: String },
  },
  { timestamps: true },
);

export type Settings = InferSchemaType<typeof settingsSchema>;
export const SettingsModel = model("Settings", settingsSchema);
