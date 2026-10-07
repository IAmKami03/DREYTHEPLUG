import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { SiWhatsapp } from "react-icons/si";
import { ContentPage } from "~/components/content/content-page";
import { jsonLdScript } from "~/lib/jsonld";
import { seo } from "~/lib/seo";
import { site, whatsappLink } from "~/lib/site";

export const meta = () =>
  seo({
    title: "Contact us",
    description: `Reach ${site.name} on WhatsApp, by phone or email, or visit our shop.`,
    path: "/contact",
  });

const storeJsonLd = {
  "@context": "https://schema.org",
  "@type": "ElectronicsStore",
  name: site.name,
  url: site.url,
  telephone: site.phone,
  email: site.email,
  address: { "@type": "PostalAddress", streetAddress: site.address, addressCountry: "NG" },
  logo: `${site.url}/brand/logo-mark.png`,
};

export default function ContactPage() {
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(site.address)}`;
  const items = [
    {
      Icon: SiWhatsapp,
      label: "WhatsApp",
      value: "Chat with us",
      href: whatsappLink(site.whatsappNumber, "Hi Dreytheplug, I have a question."),
      external: true,
    },
    {
      Icon: Phone,
      label: "Phone",
      value: site.phone,
      href: `tel:${site.phone.replace(/\s/g, "")}`,
      external: false,
    },
    {
      Icon: Mail,
      label: "Email",
      value: site.email,
      href: `mailto:${site.email}`,
      external: false,
    },
    { Icon: MapPin, label: "Shop", value: site.address, href: mapUrl, external: true },
  ];
  return (
    <ContentPage
      title="Contact us"
      path="/contact"
      intro="The quickest way to reach us is WhatsApp. Have your order reference ready if your question is about an order."
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(storeJsonLd) }}
      />
      <ul className="grid gap-4 sm:grid-cols-2">
        {items.map(({ Icon, label, value, href, external }) => (
          <li key={label}>
            <a
              href={href}
              {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="flex h-full items-start gap-3 rounded-[var(--radius-card)] border border-line bg-white p-5 hover:border-secondary"
            >
              <Icon className="mt-0.5 size-6 shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-sm text-muted">{label}</span>
                <span className="font-semibold break-words">{value}</span>
                {external && <span className="sr-only"> (opens in a new tab)</span>}
              </span>
            </a>
          </li>
        ))}
      </ul>
      <p className="flex items-center gap-2 text-ink">
        <Clock className="size-5 text-secondary" aria-hidden="true" />
        Open {site.hours}.
      </p>
    </ContentPage>
  );
}
