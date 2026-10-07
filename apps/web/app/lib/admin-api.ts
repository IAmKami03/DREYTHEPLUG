import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AdminCustomer,
  AdminOrder,
  AdminProduct,
  Category,
  Coupon,
  CouponInput,
  DeliveryZone,
  DeliveryZoneInput,
  FulfilmentStatus,
  FulfilmentUpdate,
  PaymentStatus,
  Paginated,
  ProductInput,
  ProductStatus,
  RefundInput,
  Role,
  SalesOverview,
  SalesRange,
  StoreSettings,
  StoreSettingsInput,
  TaxonomyInput,
} from "@dtp/shared";
import { api } from "./api";

export type TaxonomyKind = "categories" | "brands";

export interface AdminProductQuery {
  q?: string;
  status?: ProductStatus;
  page?: number;
}

const qs = (o: Record<string, string | number | undefined>) =>
  new URLSearchParams(
    Object.entries(o)
      .filter((e): e is [string, string | number] => e[1] !== undefined && e[1] !== "")
      .map(([k, v]) => [k, String(v)]),
  ).toString();

export function useAdminProducts(query: AdminProductQuery) {
  return useQuery({
    queryKey: ["admin", "products", query],
    queryFn: () => api<Paginated<AdminProduct>>(`/admin/products?${qs({ ...query, limit: 25 })}`),
    placeholderData: keepPreviousData,
  });
}

export function useAdminProduct(id: string | undefined) {
  return useQuery({
    queryKey: ["admin", "product", id],
    queryFn: () => api<AdminProduct>(`/admin/products/${id}`),
    enabled: Boolean(id),
  });
}

export function useSaveProduct(id: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ProductInput) =>
      id
        ? api<AdminProduct>(`/admin/products/${id}`, { method: "PUT", body: input })
        : api<AdminProduct>("/admin/products", { method: "POST", body: input }),
    onSuccess: (product) => {
      qc.setQueryData(["admin", "product", product.id], product);
      void qc.invalidateQueries({ queryKey: ["admin", "products"] });
    },
  });
}

export function useSetProductStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: "archive" | "restore" }) =>
      api<AdminProduct>(`/admin/products/${id}/${action}`, { method: "POST" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin"] }),
  });
}

export function useTaxonomy(kind: TaxonomyKind) {
  return useQuery({
    queryKey: ["admin", kind],
    queryFn: () => api<{ items: Category[] }>(`/admin/${kind}`).then((r) => r.items),
  });
}

export function useSaveTaxonomy(kind: TaxonomyKind) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: TaxonomyInput }) =>
      id
        ? api<Category>(`/admin/${kind}/${id}`, { method: "PUT", body: input })
        : api<Category>(`/admin/${kind}`, { method: "POST", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", kind] }),
  });
}

export function useDeleteTaxonomy(kind: TaxonomyKind) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/admin/${kind}/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", kind] }),
  });
}

export interface ImportResult {
  dryRun: boolean;
  created: number;
  updated: number;
  errors: { row: number; message: string }[];
}

export function useImportCsv() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ csv, dryRun }: { csv: string; dryRun: boolean }) =>
      api<ImportResult>("/admin/products/import", { method: "POST", body: { csv, dryRun } }),
    onSuccess: (r) => {
      if (!r.dryRun) void qc.invalidateQueries({ queryKey: ["admin", "products"] });
    },
  });
}

/* ---------------- Orders ---------------- */

export interface AdminOrdersQuery {
  q?: string;
  paymentStatus?: PaymentStatus;
  fulfilmentStatus?: FulfilmentStatus;
  page?: number;
}

export function useAdminOrders(query: AdminOrdersQuery) {
  return useQuery({
    queryKey: ["admin", "orders", query],
    queryFn: () => api<Paginated<AdminOrder>>(`/admin/orders?${qs({ ...query, limit: 25 })}`),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
}

export function useAdminOrder(id: string) {
  return useQuery({
    queryKey: ["admin", "order", id],
    queryFn: () => api<AdminOrder>(`/admin/orders/${id}`),
  });
}

function useOrderAction<T>(id: string, path: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: T) =>
      api<AdminOrder>(`/admin/orders/${id}/${path}`, { method: "POST", body }),
    onSuccess: (order) => {
      qc.setQueryData(["admin", "order", id], order);
      void qc.invalidateQueries({ queryKey: ["admin", "orders"] });
    },
  });
}

export const useConfirmPayment = (id: string) =>
  useOrderAction<{ note?: string }>(id, "confirm-payment");
export const useCancelOrder = (id: string) => useOrderAction<{ reason: string }>(id, "cancel");
export const useUpdateFulfilment = (id: string) =>
  useOrderAction<FulfilmentUpdate>(id, "fulfilment");
export const useRefundOrder = (id: string) => useOrderAction<RefundInput>(id, "refund");
export const useAddOrderNote = (id: string) => useOrderAction<{ message: string }>(id, "notes");

export async function fetchTransferProofUrl(id: string) {
  return api<{ url: string; expiresAt: string }>(`/admin/orders/${id}/transfer-proof`);
}

/* ---------------- Delivery zones & coupons ---------------- */

function crud<T, I>(resource: "delivery-zones" | "coupons") {
  return {
    useList: () =>
      useQuery({
        queryKey: ["admin", resource],
        queryFn: () => api<{ items: T[] }>(`/admin/${resource}`).then((r) => r.items),
      }),
    useSave: () => {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: ({ id, input }: { id?: string; input: I }) =>
          id
            ? api<T>(`/admin/${resource}/${id}`, { method: "PUT", body: input })
            : api<T>(`/admin/${resource}`, { method: "POST", body: input }),
        onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", resource] }),
      });
    },
    useDelete: () => {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: (id: string) => api<void>(`/admin/${resource}/${id}`, { method: "DELETE" }),
        onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", resource] }),
      });
    },
  };
}

export const deliveryZonesApi = crud<DeliveryZone, DeliveryZoneInput>("delivery-zones");
export const couponsApi = crud<Coupon, CouponInput>("coupons");

/* ---------------- Customers ---------------- */

export interface AdminCustomersQuery {
  q?: string;
  type?: "all" | "registered" | "guest";
  sort?: "recent" | "spent" | "orders";
  page?: number;
}

export function useAdminCustomers(query: AdminCustomersQuery) {
  return useQuery({
    queryKey: ["admin", "customers", query],
    queryFn: () => api<Paginated<AdminCustomer>>(`/admin/customers?${qs({ ...query, limit: 25 })}`),
    placeholderData: keepPreviousData,
  });
}

export function useSetRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: Role }) =>
      api(`/admin/users/${userId}/role`, { method: "PATCH", body: { role } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "customers"] }),
  });
}

/* ---------------- Sales ---------------- */

export function useSalesOverview(range: SalesRange) {
  return useQuery({
    queryKey: ["admin", "sales", range],
    queryFn: () => api<SalesOverview>(`/admin/reports/sales?range=${range}`),
    placeholderData: keepPreviousData,
    refetchInterval: 5 * 60_000,
  });
}

/* ---------------- Settings ---------------- */

export function useStoreSettings() {
  return useQuery({
    queryKey: ["admin", "settings"],
    queryFn: () => api<StoreSettings>("/admin/settings"),
  });
}

export function useSaveStoreSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: StoreSettingsInput) =>
      api<StoreSettings>("/admin/settings", { method: "PUT", body: input }),
    onSuccess: (settings) => {
      qc.setQueryData(["admin", "settings"], settings);
      void qc.invalidateQueries({ queryKey: ["checkout-settings"] });
    },
  });
}
