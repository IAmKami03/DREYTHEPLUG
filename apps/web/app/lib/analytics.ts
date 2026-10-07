/**
 * GA4 and Meta Pixel, switched on by VITE_GA4_ID / VITE_META_PIXEL_ID and
 * loaded only after the visitor accepts analytics cookies (NDPA 2023). Until
 * then nothing is loaded and every call here is a no-op.
 */

type Consent = "granted" | "denied";

const GA4_ID = import.meta.env.VITE_GA4_ID?.trim() || undefined;
const PIXEL_ID = import.meta.env.VITE_META_PIXEL_ID?.trim() || undefined;
const KEY = "dtp-consent";
export const CONSENT_EVENT = "dtp:consent-settings";

export const analyticsConfigured = Boolean(GA4_ID || PIXEL_ID);

type FbqStub = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[];
  push: unknown;
  loaded: boolean;
  version: string;
};

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
  }
}

export function storedConsent(): Consent | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

let loaded = false;

function addScript(src: string) {
  const s = document.createElement("script");
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  if (GA4_ID) {
    window.dataLayer = window.dataLayer ?? [];
    // gtag must push the arguments object itself, as Google's snippet does.
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
    window.gtag("consent", "default", {
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      analytics_storage: "granted",
    });
    window.gtag("js", new Date());
    // Page views are sent on each client-side navigation (see usePageViews).
    window.gtag("config", GA4_ID, { send_page_view: false });
    addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA4_ID)}`);
  }
  if (PIXEL_ID) {
    // Same stub as Meta's snippet: calls are queued until fbevents.js loads,
    // then handed straight to its callMethod.
    const n = function fbq() {
      // eslint-disable-next-line prefer-rest-params
      const args = arguments;
      if (n.callMethod) n.callMethod(...(args as unknown as unknown[]));
      else n.queue.push(args);
    } as unknown as FbqStub;
    n.push = n;
    n.loaded = true;
    n.version = "2.0";
    n.queue = [];
    window.fbq = n;
    window._fbq ??= n;
    addScript("https://connect.facebook.net/en_US/fbevents.js");
    window.fbq("init", PIXEL_ID);
  }
}

/** Records the visitor's choice and loads or pauses the tags. */
export function setConsent(choice: Consent) {
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    // Storage blocked: the choice applies to this visit only.
  }
  if (choice === "granted") load();
  else if (loaded) {
    window.gtag?.("consent", "update", { analytics_storage: "denied" });
    window.fbq?.("consent", "revoke");
  }
}

/** Call once on start-up: loads the tags if the visitor accepted on an earlier visit. */
export function initAnalytics() {
  if (analyticsConfigured && storedConsent() === "granted") load();
}

export function openConsentSettings() {
  window.dispatchEvent(new Event(CONSENT_EVENT));
}

const active = () => loaded && storedConsent() === "granted";

export interface AnalyticsItem {
  id: string;
  name: string;
  brand?: string;
  category?: string;
  variant?: string;
  /** Minor units (kobo). */
  price: number;
  quantity: number;
}

const toGa = (i: AnalyticsItem) => ({
  item_id: i.id,
  item_name: i.name,
  ...(i.brand ? { item_brand: i.brand } : {}),
  ...(i.category ? { item_category: i.category } : {}),
  ...(i.variant ? { item_variant: i.variant } : {}),
  price: i.price / 100,
  quantity: i.quantity,
});

const valueOf = (items: AnalyticsItem[]) =>
  items.reduce((sum, i) => sum + i.price * i.quantity, 0) / 100;

export function trackPageView(path: string) {
  if (!active()) return;
  window.gtag?.("event", "page_view", {
    page_path: path,
    page_location: window.location.href,
    page_title: document.title,
  });
  window.fbq?.("track", "PageView");
}

export function trackViewItem(item: AnalyticsItem, currency: string) {
  if (!active()) return;
  window.gtag?.("event", "view_item", { currency, value: valueOf([item]), items: [toGa(item)] });
  window.fbq?.("track", "ViewContent", {
    content_ids: [item.id],
    content_type: "product",
    value: valueOf([item]),
    currency,
  });
}

export function trackAddToCart(item: AnalyticsItem, currency: string) {
  if (!active()) return;
  window.gtag?.("event", "add_to_cart", { currency, value: valueOf([item]), items: [toGa(item)] });
  window.fbq?.("track", "AddToCart", {
    content_ids: [item.id],
    content_type: "product",
    value: valueOf([item]),
    currency,
  });
}

export function trackBeginCheckout(items: AnalyticsItem[], currency: string) {
  if (!active()) return;
  window.gtag?.("event", "begin_checkout", {
    currency,
    value: valueOf(items),
    items: items.map(toGa),
  });
  window.fbq?.("track", "InitiateCheckout", {
    value: valueOf(items),
    currency,
    num_items: items.length,
  });
}

const PURCHASES_KEY = "dtp-tracked-purchases";

/** Sends one purchase per paid order per browser. */
export function trackPurchase(
  order: { reference: string; total: number; items: AnalyticsItem[] },
  currency: string,
) {
  if (!active()) return;
  let seen: string[];
  try {
    seen = JSON.parse(localStorage.getItem(PURCHASES_KEY) ?? "[]") as string[];
  } catch {
    seen = [];
  }
  if (seen.includes(order.reference)) return;
  try {
    localStorage.setItem(PURCHASES_KEY, JSON.stringify([...seen, order.reference].slice(-50)));
  } catch {
    // ignore
  }
  window.gtag?.("event", "purchase", {
    transaction_id: order.reference,
    currency,
    value: order.total / 100,
    items: order.items.map(toGa),
  });
  window.fbq?.(
    "track",
    "Purchase",
    { value: order.total / 100, currency },
    { eventID: order.reference },
  );
}
