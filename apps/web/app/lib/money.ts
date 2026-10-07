import { formatMoney, type MinorUnits } from "@dtp/shared/core";
import { site } from "./site";

/** Formats a price (in minor units) in the store currency. Use this everywhere. */
export function formatPrice(amount: MinorUnits): string {
  return formatMoney(amount, { currency: site.currency, locale: site.currencyLocale });
}
