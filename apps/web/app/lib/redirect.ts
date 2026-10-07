/** Only allow same-site relative redirects (blocks open redirects like //evil.com). */
export function safeRedirect(target: string | null | undefined, fallback = "/account"): string {
  if (!target || !target.startsWith("/") || target.startsWith("//") || target.startsWith("/\\")) {
    return fallback;
  }
  return target;
}

/** Leaves the site (e.g. for Paystack's checkout). Kept here so tests can intercept it. */
export function leaveSite(url: string): void {
  window.location.assign(url);
}
