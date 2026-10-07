import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router";
import type {
  ChangePasswordInput,
  Order,
  Paginated,
  ProductSummary,
  ProfileUpdateInput,
  PublicUser,
  SavedAddress,
  SavedAddressInput,
  TrackOrderInput,
  TrackedOrder,
} from "@dtp/shared";
import { api } from "./api";
import { meQueryKey, useMe } from "./auth";

/* ---------------- Orders ---------------- */

export function useMyOrders(page: number) {
  return useQuery({
    queryKey: ["account", "orders", page],
    queryFn: () => api<Paginated<Order>>(`/orders/mine?page=${page}`),
    placeholderData: keepPreviousData,
  });
}

export function useTrackOrder() {
  return useMutation({
    mutationFn: (input: TrackOrderInput) =>
      api<{ order: TrackedOrder }>("/orders/track", { method: "POST", body: input }).then(
        (r) => r.order,
      ),
  });
}

/* ---------------- Profile ---------------- */

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ProfileUpdateInput) =>
      api<{ user: PublicUser }>("/account/profile", { method: "PATCH", body: input }),
    onSuccess: ({ user }) => qc.setQueryData(meQueryKey, user),
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (input: ChangePasswordInput) =>
      api<{ user: PublicUser }>("/account/password", { method: "POST", body: input }),
  });
}

/* ---------------- Addresses ---------------- */

const addressesKey = ["account", "addresses"] as const;

export function useAddresses(enabled = true) {
  return useQuery({
    queryKey: addressesKey,
    queryFn: () => api<{ items: SavedAddress[] }>("/account/addresses").then((r) => r.items),
    enabled,
  });
}

export function useSaveAddress() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: SavedAddressInput }) =>
      api<{ items: SavedAddress[] }>(id ? `/account/addresses/${id}` : "/account/addresses", {
        method: id ? "PUT" : "POST",
        body: input,
      }),
    onSuccess: (r) => qc.setQueryData(addressesKey, r.items),
  });
}

export function useDeleteAddress() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<{ items: SavedAddress[] }>(`/account/addresses/${id}`, { method: "DELETE" }),
    onSuccess: (r) => qc.setQueryData(addressesKey, r.items),
  });
}

/* ---------------- Wishlist ---------------- */

const wishlistKey = ["account", "wishlist"] as const;

export function useWishlist() {
  const { data: user } = useMe();
  return useQuery({
    queryKey: wishlistKey,
    queryFn: () => api<{ items: ProductSummary[] }>("/account/wishlist").then((r) => r.items),
    enabled: Boolean(user),
    staleTime: 60_000,
  });
}

/**
 * Save/unsave a product. Guests are sent to sign in and brought back here.
 * Updates optimistically so the heart responds instantly.
 */
export function useToggleWishlist() {
  const qc = useQueryClient();
  const { data: user } = useMe();
  const navigate = useNavigate();
  const location = useLocation();

  const mutation = useMutation({
    mutationFn: ({ product, saved }: { product: ProductSummary; saved: boolean }) =>
      api<void>(`/account/wishlist/${product.id}`, { method: saved ? "DELETE" : "PUT" }),
    onMutate: async ({ product, saved }) => {
      await qc.cancelQueries({ queryKey: wishlistKey });
      const previous = qc.getQueryData<ProductSummary[]>(wishlistKey);
      qc.setQueryData<ProductSummary[]>(wishlistKey, (list = []) =>
        saved ? list.filter((p) => p.id !== product.id) : [product, ...list],
      );
      return { previous };
    },
    onError: (_err, _vars, ctx) => qc.setQueryData(wishlistKey, ctx?.previous),
    onSettled: () => void qc.invalidateQueries({ queryKey: wishlistKey }),
  });

  return {
    ...mutation,
    toggle(product: ProductSummary, saved: boolean) {
      if (!user) {
        const here = location.pathname + location.search;
        void navigate(`/sign-in?redirect=${encodeURIComponent(here)}`);
        return;
      }
      mutation.mutate({ product, saved });
    },
  };
}
