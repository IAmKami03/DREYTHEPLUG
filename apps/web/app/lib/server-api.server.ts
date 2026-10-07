import { data } from "react-router";
import { API_PREFIX, type ApiErrorBody } from "@dtp/shared/core";

/**
 * Server-side API client for route loaders (SSR). Talks to the Express API
 * directly (API_URL) rather than through the /api proxy. The `.server` suffix
 * keeps this module out of the browser bundle.
 */
const API_URL = (process.env.API_URL || "http://localhost:4000").replace(/\/$/, "");

export async function serverApi<T>(path: string, request?: Request): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  const cookie = request?.headers.get("cookie");
  if (cookie) headers.cookie = cookie;
  // Lets the API rate-limit per visitor rather than per Vercel server (see client-ip.ts in the API).
  const proxySecret = process.env.PROXY_SECRET;
  const visitorIp =
    request?.headers.get("x-real-ip") ?? request?.headers.get("x-forwarded-for")?.split(",")[0];
  if (proxySecret && visitorIp) {
    headers["x-proxy-secret"] = proxySecret;
    headers["x-real-ip"] = visitorIp.trim();
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${API_PREFIX}${path}`, {
      headers,
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    // Render's free tier sleeps; a cold start can take a while.
    throw data(
      { message: "Our store is waking up. Please refresh in a few seconds." },
      { status: 503 },
    );
  }

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
    throw data(
      { message: body?.error.message ?? "Something went wrong" },
      { status: res.status === 404 ? 404 : res.status >= 500 ? 502 : res.status },
    );
  }
  return (await res.json()) as T;
}
