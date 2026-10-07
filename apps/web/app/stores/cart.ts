import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { CartItem, ProductImage } from "@dtp/shared";
import { MAX_CART_LINES, MAX_LINE_QUANTITY } from "@dtp/shared/core";

/**
 * A cart line. productId/variantId/quantity are what the server prices; the
 * rest is a display snapshot so the cart renders instantly. Prices shown at
 * checkout always come from the server quote, never from this snapshot.
 */
export interface CartLine extends CartItem {
  name: string;
  slug: string;
  variantLabel: string;
  image?: ProductImage;
  unitPrice: number;
  /** Stock when added; used to cap the quantity stepper. */
  maxQuantity: number;
}

/* Pure helpers (unit-tested). */

export function addLine(lines: CartLine[], line: CartLine): CartLine[] {
  const cap = Math.max(1, Math.min(line.maxQuantity, MAX_LINE_QUANTITY));
  const existing = lines.find((l) => l.variantId === line.variantId);
  if (existing) {
    return lines.map((l) =>
      l.variantId === line.variantId
        ? {
            ...l,
            ...line,
            quantity: Math.min(cap, l.quantity + line.quantity),
            maxQuantity: line.maxQuantity,
          }
        : l,
    );
  }
  if (lines.length >= MAX_CART_LINES) return lines;
  return [...lines, { ...line, quantity: Math.min(cap, Math.max(1, line.quantity)) }];
}

export function setLineQuantity(
  lines: CartLine[],
  variantId: string,
  quantity: number,
): CartLine[] {
  if (quantity <= 0) return lines.filter((l) => l.variantId !== variantId);
  return lines.map((l) =>
    l.variantId === variantId
      ? {
          ...l,
          quantity: Math.min(quantity, Math.max(1, Math.min(l.maxQuantity, MAX_LINE_QUANTITY))),
        }
      : l,
  );
}

export const cartCount = (lines: CartLine[]) => lines.reduce((n, l) => n + l.quantity, 0);

export const toCartItems = (lines: CartLine[]): CartItem[] =>
  lines.map(({ productId, variantId, quantity }) => ({ productId, variantId, quantity }));

/** Applies server cart items (after merge) while keeping display snapshots we already have. */
export function applyServerItems(lines: CartLine[], items: CartItem[]): CartLine[] {
  const byVariant = new Map(lines.map((l) => [l.variantId, l]));
  return items.map((i) => {
    const known = byVariant.get(i.variantId);
    return known
      ? { ...known, quantity: i.quantity }
      : // Unknown line from another device: the quote fills in the details.
        {
          ...i,
          name: "",
          slug: "",
          variantLabel: "",
          unitPrice: 0,
          maxQuantity: MAX_LINE_QUANTITY,
        };
  });
}

interface CartState {
  lines: CartLine[];
  hydrated: boolean;
  add: (line: CartLine) => void;
  setQuantity: (variantId: string, quantity: number) => void;
  remove: (variantId: string) => void;
  replace: (lines: CartLine[]) => void;
  clear: () => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      hydrated: false,
      add: (line) => set((s) => ({ lines: addLine(s.lines, line) })),
      setQuantity: (variantId, quantity) =>
        set((s) => ({ lines: setLineQuantity(s.lines, variantId, quantity) })),
      remove: (variantId) =>
        set((s) => ({ lines: s.lines.filter((l) => l.variantId !== variantId) })),
      replace: (lines) => set({ lines }),
      clear: () => set({ lines: [] }),
    }),
    {
      name: "dtp-cart",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ lines: s.lines }),
      // Rehydrated manually after mount, so server and first client render match.
      skipHydration: true,
      onRehydrateStorage: () => () => useCartStore.setState({ hydrated: true }),
    },
  ),
);
