import { Outlet, useLocation } from "react-router";
import { ConsentBanner } from "~/components/layout/consent-banner";
import { SiteFooter } from "~/components/layout/site-footer";
import { SiteHeader } from "~/components/layout/site-header";
import { WhatsAppButton } from "~/components/layout/whatsapp-button";
import { useCartSync } from "~/lib/cart";

/** Pages with their own WhatsApp link, where the floating button would cover buttons on phones. */
const NO_FLOATING_WHATSAPP = [/^\/checkout/, /^\/order\//];

/** Shared storefront chrome. The admin dashboard has its own layout. */
export default function StoreLayout() {
  useCartSync();
  const { pathname } = useLocation();
  const showWhatsApp = !NO_FLOATING_WHATSAPP.some((re) => re.test(pathname));
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <SiteFooter />
      {showWhatsApp && <WhatsAppButton />}
      <ConsentBanner />
    </div>
  );
}
