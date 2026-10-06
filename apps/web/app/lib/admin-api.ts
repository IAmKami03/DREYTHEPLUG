import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AdminProduct,
  Category,
  Paginated,
  ProductInput,
  ProductStatus,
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
