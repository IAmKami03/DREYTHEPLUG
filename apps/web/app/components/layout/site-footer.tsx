import { Link } from "react-router";
import { Mail, MapPin, Phone } from "lucide-react";
import type { IconType } from "react-icons";
import { SiFacebook, SiInstagram, SiTiktok, SiWhatsapp, SiX } from "react-icons/si";
import { analyticsConfigured, openConsentSettings } from "~/lib/analytics";
import { useCheckoutSettings } from "~/lib/cart";
import { companyLinks, helpLinks, mainCategories } from "~/lib/nav";
import { site, whatsappLink } from "~/lib/site";
import { Container } from "../ui/container";
import { Logo } from "./logo";
import { ThemeOptions } from "./theme-switch";

const socials: { label: string; href: string | undefined; Icon: IconType }[] = [
  { label: "WhatsApp", href: whatsappLink(site.whatsappNumber), Icon: SiWhatsapp },
  { label: "Instagram", href: site.social.instagram, Icon: SiInstagram },
  { label: "TikTok", href: site.social.tiktok, Icon: SiTiktok },
  { label: "X", href: site.social.x, Icon: SiX },
  { label: "Facebook", href: site.social.facebook, Icon: SiFacebook },
];

function LinkColumn({
  title,
  links,
}: {
  title: string;
  links: readonly { label: string; href: string }[];
}) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-ink">{title}</h2>
      <ul className="mt-3 space-y-2">
        {links.map((l) => (
          <li key={l.href}>
            <Link to={l.href} className="text-sm text-muted transition-colors hover:text-primary">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SiteFooter() {
  const year = new Date().getFullYear();
  const cardPayments = useCheckoutSettings().data?.paymentMethods.includes("paystack") ?? false;
  return (
    <footer className="mt-16 bg-surface">
      <Container className="grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-2">
          {/* The logo file has a white background, so it sits on a white tile. */}
          <div className="inline-flex rounded-xl bg-white px-3 py-2">
            <Logo className="h-9" />
          </div>
          <p className="mt-4 max-w-sm text-sm text-muted">{site.tagline}.</p>
          <ul className="mt-5 space-y-2 text-sm text-ink">
            <li className="flex items-center gap-2">
              <Phone className="size-4 text-secondary" aria-hidden="true" />
              <a href={`tel:${site.phone.replace(/\s/g, "")}`} className="hover:text-primary">
                {site.phone}
              </a>
            </li>
            <li className="flex items-center gap-2">
              <Mail className="size-4 text-secondary" aria-hidden="true" />
              <a href={`mailto:${site.email}`} className="hover:text-primary">
                {site.email}
              </a>
            </li>
            <li className="flex items-start gap-2">
              <MapPin className="mt-0.5 size-4 shrink-0 text-secondary" aria-hidden="true" />
              <span>{site.address}</span>
            </li>
          </ul>
          <ul className="mt-5 flex gap-2" aria-label="Social media">
            {socials
              .filter((s) => s.href)
              .map(({ label, href, Icon }) => (
                <li key={label}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                    className="inline-flex size-10 items-center justify-center rounded-full bg-white text-brand transition-colors hover:text-secondary-solid"
                  >
                    <Icon className="size-5" aria-hidden="true" />
                  </a>
                </li>
              ))}
          </ul>
          <ThemeOptions className="mt-6" />
        </div>
        <LinkColumn title="Shop" links={mainCategories} />
        <LinkColumn title="Help" links={helpLinks} />
        <LinkColumn title="Company" links={companyLinks} />
      </Container>
      <div className="border-t border-line">
        <Container className="flex flex-col gap-2 py-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {site.name}. All rights reserved.
          </p>
          {analyticsConfigured && (
            <button
              type="button"
              onClick={openConsentSettings}
              className="text-left underline hover:text-primary"
            >
              Cookie settings
            </button>
          )}
          <p>
            {cardPayments
              ? "Pay securely by bank transfer, or by card, bank or USSD with Paystack."
              : "Pay securely by bank transfer."}
          </p>
        </Container>
      </div>
    </footer>
  );
}
