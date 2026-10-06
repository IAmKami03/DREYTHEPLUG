/**
 * Money is stored everywhere as an integer number of minor units
 * (kobo for NGN, cents for USD) to avoid floating-point rounding.
 */
export type MinorUnits = number;

export const DEFAULT_CURRENCY = "NGN";
export const DEFAULT_LOCALE = "en-NG";

export interface MoneyFormatOptions {
  currency?: string;
  locale?: string;
  /** Show minor units (e.g. ₦1,250.50). Defaults to only when non-zero. */
  showMinor?: boolean | "auto";
}

const formatterCache = new Map<string, Intl.NumberFormat>();

function getFormatter(locale: string, currency: string, digits: number): Intl.NumberFormat {
  const key = `${locale}|${currency}|${digits}`;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    formatterCache.set(key, formatter);
  }
  return formatter;
}

/** The single helper every app uses to display a price. */
export function formatMoney(amount: MinorUnits, options: MoneyFormatOptions = {}): string {
  const { currency = DEFAULT_CURRENCY, locale = DEFAULT_LOCALE, showMinor = "auto" } = options;
  const major = amount / 100;
  const hasMinor = amount % 100 !== 0;
  const digits = showMinor === true || (showMinor === "auto" && hasMinor) ? 2 : 0;
  return getFormatter(locale, currency, digits).format(major);
}

/** Convert a major-unit value typed by a human (e.g. 1250.5) into minor units. */
export function toMinorUnits(major: number): MinorUnits {
  return Math.round(major * 100);
}
