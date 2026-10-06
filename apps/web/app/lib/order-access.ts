/**
 * Guests reach their order with a secret token (from the confirmation link or
 * email). We move it out of the address bar into localStorage so it isn't left
 * in the URL, and send it as a header rather than a query string.
 */
const KEY = "dtp-order-tokens";

function read(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

export function rememberOrderToken(reference: string, token: string): void {
  try {
    const all = read();
    all[reference] = token;
    // Keep the 20 most recent.
    const trimmed = Object.fromEntries(Object.entries(all).slice(-20));
    localStorage.setItem(KEY, JSON.stringify(trimmed));
  } catch {
    // Private mode or storage disabled: the token still works from the URL.
  }
}

export function orderToken(reference: string): string | undefined {
  return read()[reference];
}

export function orderHeaders(token: string | undefined): Record<string, string> {
  return token ? { "x-order-token": token } : {};
}
