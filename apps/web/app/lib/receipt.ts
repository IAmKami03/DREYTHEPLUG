import { API_PREFIX, type ApiErrorBody } from "@dtp/shared/core";
import { ApiError } from "./api";
import { orderHeaders } from "./order-access";

export async function responseError(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
  return new ApiError(
    res.status,
    body?.error.code ?? "HTTP_ERROR",
    body?.error.message ?? "Something went wrong.",
    body?.error.fields,
  );
}

/** Downloads an order's PDF receipt (signed-in owner, or a guest with the order token). */
export async function downloadReceipt(
  reference: string,
  filename: string,
  token?: string,
): Promise<void> {
  const res = await fetch(`${API_PREFIX}/orders/${reference}/receipt.pdf`, {
    credentials: "include",
    headers: orderHeaders(token),
  });
  if (!res.ok) throw await responseError(res);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filename}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}
