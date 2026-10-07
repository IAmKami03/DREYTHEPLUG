import { Router } from "express";
import {
  storeSettingsSchema,
  type PaymentMethod,
  type StoreSettings,
  type StoreSettingsParsed,
} from "@dtp/shared";
import { env } from "../../config/env.js";
import { runInBackground } from "../../lib/background.js";
import { adminOnly } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { sendEmail } from "../email/mailer.js";
import { adminBankDetailsChangedEmail } from "../email/templates.js";
import { UserModel } from "../users/user.model.js";
import { type Settings, SettingsModel } from "./settings.model.js";
import { bankAccountsOf, businessInfo, getSettings } from "./settings.service.js";

type SettingsWithMeta = Settings & { updatedAt?: Date };

function toStoreSettings(s: SettingsWithMeta): StoreSettings {
  const b = businessInfo(s);
  return {
    business: b,
    bankAccounts: bankAccountsOf(s),
    paymentMethods: s.paymentMethods as PaymentMethod[],
    transferWindowHours: s.transferWindowHours ?? 24,
    freeDeliveryThreshold: s.freeDeliveryThreshold ?? null,
    pickup: {
      enabled: s.pickup?.enabled ?? false,
      address: s.pickup?.address ?? "",
      hours: s.pickup?.hours ?? "",
    },
    orderAlertEmails: s.orderAlertEmails ?? [],
    paystackAvailable: env.paystackReady,
    paystackTestMode: env.paystackTestMode,
    ...(s.updatedAt ? { updatedAt: s.updatedAt.toISOString() } : {}),
    ...(s.updatedBy ? { updatedBy: s.updatedBy } : {}),
  };
}

const sameAccounts = (a: Settings["bankAccounts"], b: Settings["bankAccounts"]) =>
  JSON.stringify(bankAccountsOf({ bankAccounts: a } as Settings)) ===
  JSON.stringify(bankAccountsOf({ bankAccounts: b } as Settings));

/** Mounted under /admin. Store settings are admin-only: they include where customers send money. */
export function adminSettingsRouter(): Router {
  const router = Router();

  router.get("/settings", adminOnly, async (_req, res) => {
    res.set("Cache-Control", "no-store").json(toStoreSettings(await getSettings()));
  });

  router.put("/settings", adminOnly, validate({ body: storeSettingsSchema }), async (req, res) => {
    const input = req.body as StoreSettingsParsed;
    const before = await getSettings();
    const editor = await UserModel.findById(req.auth!.sub, { name: 1, email: 1 }).lean();
    const by = editor ? `${editor.name} <${editor.email}>` : req.auth!.sub;
    const { freeDeliveryThreshold, ...rest } = input;

    const after = await SettingsModel.findOneAndUpdate(
      { key: "store" },
      {
        $set: {
          ...rest,
          updatedBy: by,
          ...(freeDeliveryThreshold !== null ? { freeDeliveryThreshold } : {}),
        },
        ...(freeDeliveryThreshold === null ? { $unset: { freeDeliveryThreshold: 1 } } : {}),
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true, runValidators: true },
    ).lean<SettingsWithMeta>();

    if (!sameAccounts(before.bankAccounts, after!.bankAccounts)) {
      // Tell every admin (and the order-alert list), so a hijacked account can't quietly redirect payments.
      const admins = await UserModel.find({ role: "admin" }, { email: 1, name: 1 }).lean();
      const to = [
        ...new Map(
          [
            ...admins.map((a) => ({ email: a.email, name: a.name })),
            ...(after!.orderAlertEmails ?? []).map((email) => ({ email })),
          ].map((r) => [r.email, r]),
        ).values(),
      ];
      const email = adminBankDetailsChangedEmail({
        by,
        before: bankAccountsOf(before),
        after: bankAccountsOf(after!),
        business: businessInfo(after!),
      });
      runInBackground("bank-details-changed", () =>
        sendEmail({ to, ...email, tags: ["admin-bank-details-changed"] }),
      );
    }

    res.json(toStoreSettings(after!));
  });

  return router;
}
