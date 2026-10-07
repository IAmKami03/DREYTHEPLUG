import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import {
  CONSENT_EVENT,
  analyticsConfigured,
  initAnalytics,
  setConsent,
  storedConsent,
  trackPageView,
} from "~/lib/analytics";
import { Button } from "../ui/button";

/**
 * Asks before any analytics or advertising cookies are set. Hidden when no
 * analytics IDs are configured. "Cookie settings" in the footer reopens it.
 */
export function ConsentBanner() {
  const location = useLocation();
  // Decided after mount: consent lives in localStorage, which the server can't read.
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!analyticsConfigured) return;
    initAnalytics();
    const reopen = () => setOpen(true);
    window.addEventListener(CONSENT_EVENT, reopen);
    // Deferred so the first paint isn't blocked by the banner.
    const t = setTimeout(() => setOpen(storedConsent() === null), 0);
    return () => {
      clearTimeout(t);
      window.removeEventListener(CONSENT_EVENT, reopen);
    };
  }, []);

  // One page view per navigation (no-op without consent).
  useEffect(() => {
    trackPageView(location.pathname + location.search);
  }, [location.pathname, location.search]);

  if (!open) return null;

  const choose = (choice: "granted" | "denied") => {
    setConsent(choice);
    setOpen(false);
    if (choice === "granted") trackPageView(location.pathname + location.search);
  };

  return (
    <section
      role="region"
      aria-label="Cookie choices"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-white p-4 shadow-lg sm:inset-x-auto sm:bottom-4 sm:left-4 sm:max-w-md sm:rounded-[var(--radius-card)] sm:border"
    >
      <h2 className="font-semibold">Cookies</h2>
      <p className="mt-1 text-sm text-ink">
        We use essential cookies to run the shop. With your permission we&apos;d also like to use
        analytics cookies (Google Analytics, Meta) to understand what people look for and improve
        the site.{" "}
        <Link to="/policies/privacy" className="font-semibold text-primary underline">
          Privacy policy
        </Link>
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={() => choose("denied")}>
          Decline
        </Button>
        <Button onClick={() => choose("granted")}>Accept</Button>
      </div>
    </section>
  );
}
