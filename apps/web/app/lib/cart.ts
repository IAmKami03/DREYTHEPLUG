import { useEffect, useRef } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { CartItem, CheckoutSettings, DeliveryMethod, Quote } from "@dtp/shared";
import { applyServerItems, toCartItems, useCartStore } from "~/stores/cart";
import { api } from "./api";
import { useMe } from "./auth";

/**
 * Loads the saved cart from localStorage after the first render (keeps SSR
 * markup identical) and keeps signed-in customers' carts in sync with the
 * server: merge once on sign-in, then save changes (debounced).
 */
export function useCartSync() {
  const { data: user } = useMe();
  const lines = useCartStore((s) => s.lines);
  const hydrated = useCartStore((s) => s.hydrated);
  const replace = useCartStore((s) => s.replace);
  const clear = useCartStore((s) => s.clear);
  const mergedFor = useRef<string | null>(null);
  const skipNextSave = useRef(false);

  useEffect(() => {
    void useCartStore.persist.rehydrate();
  }, []);

  // Merge the browser cart into the saved cart once per sign-in.
  useEffect(() => {
    if (!hydrated || user === undefined) return;
    if (user === null) {
      if (mergedFor.current) clear(); // signed out: don't leave the cart on a shared device
      mergedFor.current = null;
      return;
    }
    if (mergedFor.current === user.id) return;
    mergedFor.current = user.id;
    const current = useCartStore.getState().lines;
    void api<{ items: CartItem[] }>("/cart/merge", {
      method: "POST",
      body: { items: toCartItems(current) },
    })
      .then(({ items }) => {
        skipNextSave.current = true;
        replace(applyServerItems(useCartStore.getState().lines, items));
      })
      .catch(() => {});
  }, [hydrated, user, replace, clear]);

  // Save changes for signed-in customers.
  useEffect(() => {
    if (!hydrated || !user || mergedFor.current !== user.id) return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    const t = setTimeout(() => {
      void api("/cart", { method: "PUT", body: { items: toCartItems(lines) } }).catch(() => {});
    }, 600);
    return () => clearTimeout(t);
  }, [lines, hydrated, user]);
}

export function useCheckoutSettings() {
  return useQuery({
    queryKey: ["checkout-settings"],
    queryFn: () => api<CheckoutSettings>("/checkout/settings"),
    staleTime: 5 * 60_000,
  });
}

export interface QuoteOptions {
  deliveryMethod?: DeliveryMethod;
  deliveryZoneId?: string;
  couponCode?: string;
}

/** Live server-side price of the cart (the only source of truth for totals). */
export function useQuote(items: CartItem[], options: QuoteOptions = {}) {
  return useQuery({
    queryKey: ["quote", items, options],
    queryFn: () => api<Quote>("/checkout/quote", { method: "POST", body: { items, ...options } }),
    enabled: items.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}
