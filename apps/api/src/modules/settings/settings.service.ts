import type { BankAccount, PaymentMethod } from "@dtp/shared";
import { env } from "../../config/env.js";
import type { BusinessInfo } from "../email/layout.js";
import { SettingsModel, type Settings } from "./settings.model.js";

/** Returns the store settings, creating the document with defaults on first use. */
export async function getSettings(): Promise<Settings> {
  const doc = await SettingsModel.findOneAndUpdate(
    { key: "store" },
    { $setOnInsert: { key: "store" } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  ).lean<Settings>();
  return doc!;
}

/**
 * Payment methods customers may use. Paystack also needs PAYSTACK_ENABLED and
 * keys on the server (Phase 5), so a settings change alone can't switch it on.
 */
export function enabledPaymentMethods(settings: Settings): PaymentMethod[] {
  return (settings.paymentMethods as PaymentMethod[]).filter(
    (m) => m !== "paystack" || env.PAYSTACK_ENABLED,
  );
}

export function businessInfo(settings: Settings): BusinessInfo {
  return {
    name: settings.business?.name ?? env.EMAIL_FROM_NAME,
    address: settings.business?.address ?? "",
    phone: settings.business?.phone ?? "",
    email: settings.business?.email ?? env.EMAIL_FROM_ADDRESS,
    whatsapp: settings.business?.whatsapp ?? "",
  };
}

export const bankAccountsOf = (settings: Settings): BankAccount[] =>
  (settings.bankAccounts ?? []).map((a) => ({
    bankName: a.bankName,
    accountName: a.accountName,
    accountNumber: a.accountNumber,
  }));
