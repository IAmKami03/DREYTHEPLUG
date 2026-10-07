/**
 * Public business details. Values come from VITE_* env vars; the fallbacks are
 * placeholders until the real details are confirmed.
 */
const env = import.meta.env;

const value = (v: string | undefined, fallback: string) =>
  v && v.trim() !== "" ? v.trim() : fallback;

export const site = {
  name: "Dreytheplug",
  tagline: "Phones, laptops and gadgets you can trust",
  url: value(env.VITE_SITE_URL, "http://localhost:5173").replace(/\/$/, ""),
  phone: value(env.VITE_BUSINESS_PHONE, "+234 800 000 0000"),
  whatsappNumber: value(env.VITE_WHATSAPP_NUMBER, "2348000000000").replace(/\D/g, ""),
  email: value(env.VITE_BUSINESS_EMAIL, "hello@example.com"),
  address: value(env.VITE_BUSINESS_ADDRESS, "Shop address, Lagos, Nigeria"),
  hours: value(env.VITE_BUSINESS_HOURS, "Monday to Saturday, 9am to 6pm"),
  currency: value(env.VITE_CURRENCY, "NGN"),
  currencyLocale: value(env.VITE_CURRENCY_LOCALE, "en-NG"),
  social: {
    instagram: env.VITE_INSTAGRAM_URL || undefined,
    tiktok: env.VITE_TIKTOK_URL || undefined,
    x: env.VITE_X_URL || undefined,
    facebook: env.VITE_FACEBOOK_URL || undefined,
  },
} as const;

/** Builds a wa.me deep link with an optional pre-filled message. */
export function whatsappLink(number: string, message?: string): string {
  const digits = number.replace(/\D/g, "");
  const query = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${digits}${query}`;
}
