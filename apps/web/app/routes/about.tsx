import { BadgeCheck, ShieldCheck, Truck, Wrench } from "lucide-react";
import { ContentPage } from "~/components/content/content-page";
import { ButtonLink } from "~/components/ui/button";
import { seo } from "~/lib/seo";
import { site } from "~/lib/site";

export const meta = () =>
  seo({
    title: "About us",
    description: `${site.name} sells genuine phones, laptops, tablets and gadgets with a warranty on every device.`,
    path: "/about",
  });

const promises = [
  {
    Icon: BadgeCheck,
    title: "Genuine devices",
    text: "Every device is original and checked by our team before it reaches you.",
  },
  {
    Icon: ShieldCheck,
    title: "Warranty on everything",
    text: "New, UK-used, US-used or refurbished, each device comes with our store warranty.",
  },
  {
    Icon: Wrench,
    title: "Honest grading",
    text: "We describe the condition of used devices plainly, so you know exactly what you are getting.",
  },
  {
    Icon: Truck,
    title: "Nationwide delivery",
    text: "Fast delivery across Nigeria, or free pickup from our shop.",
  },
];

export default function AboutPage() {
  return (
    <ContentPage
      title="About us"
      path="/about"
      intro={`${site.name} is a gadget store in Lagos. We help people get the phones, laptops and accessories they want, at fair prices, from a seller they can trust.`}
    >
      <ul className="grid gap-4 sm:grid-cols-2">
        {promises.map(({ Icon, title, text }) => (
          <li key={title} className="rounded-[var(--radius-card)] bg-surface p-5">
            <Icon className="size-6 text-primary" aria-hidden="true" />
            <h2 className="mt-3 font-semibold">{title}</h2>
            <p className="mt-1 text-sm text-ink">{text}</p>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
        <ButtonLink to="/">Shop now</ButtonLink>
        <ButtonLink to="/contact" variant="outline">
          Contact us
        </ButtonLink>
      </div>
    </ContentPage>
  );
}
