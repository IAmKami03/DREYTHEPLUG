import { formatMoney, type MinorUnits } from "@dtp/shared";
import { env } from "../config/env.js";

/** Formats an amount in the store currency (emails, PDFs, messages). */
export const formatPrice = (amount: MinorUnits) =>
  formatMoney(amount, { currency: env.CURRENCY, locale: env.CURRENCY_LOCALE });
