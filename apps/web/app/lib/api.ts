import { API_PREFIX, type ApiErrorBody } from "@dtp/shared/core";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  /** Any JSON-serialisable value. */
  body?: unknown;
  /** Internal: prevents an infinite refresh loop. */
  _retried?: boolean;
}

let refreshing: Promise<boolean> | null = null;

/** One shared refresh call, however many requests hit a 401 at the same time. */
function refreshSession(): Promise<boolean> {
  refreshing ??= fetch(`${API_PREFIX}/auth/refresh`, { method: "POST", credentials: "include" })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

const NO_REFRESH_PATHS = [
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/logout",
  "/auth/session",
];

/**
 * Browser-side API client. Calls go to same-origin /api (proxied to Express),
 * so httpOnly auth cookies are sent automatically. An expired access token is
 * refreshed once transparently.
 */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, _retried, headers, ...init } = options;
  const res = await fetch(`${API_PREFIX}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      accept: "application/json",
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && !_retried && !NO_REFRESH_PATHS.includes(path)) {
    if (await refreshSession()) return api<T>(path, { ...options, _retried: true });
  }

  if (res.status === 204) return undefined as T;

  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (data as ApiErrorBody | null)?.error;
    throw new ApiError(
      res.status,
      err?.code ?? "HTTP_ERROR",
      err?.message ?? "Something went wrong. Please try again.",
      err?.fields,
    );
  }
  return data as T;
}
