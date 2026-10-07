import { Link } from "react-router";
import { ChevronDown } from "lucide-react";
import { ContentPage } from "~/components/content/content-page";
import { faqs } from "~/lib/content";
import { jsonLdScript } from "~/lib/jsonld";
import { seo } from "~/lib/seo";

export const meta = () =>
  seo({
    title: "Frequently asked questions",
    description: "Answers about our devices, warranty, payment, delivery and returns.",
    path: "/faq",
  });

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.flatMap((t) =>
    t.items.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  ),
};

export default function FaqPage() {
  return (
    <ContentPage title="Frequently asked questions" path="/faq">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd) }}
      />
      {faqs.map((topic) => (
        <section key={topic.topic} aria-labelledby={`faq-${topic.topic}`}>
          <h2 id={`faq-${topic.topic}`} className="text-xl font-semibold">
            {topic.topic}
          </h2>
          <div className="mt-3 divide-y divide-line rounded-[var(--radius-card)] border border-line bg-white">
            {topic.items.map((f) => (
              <details key={f.q} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 font-medium hover:text-primary [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <ChevronDown
                    className="size-5 shrink-0 text-secondary transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <p className="px-4 pb-4 leading-relaxed text-ink">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      ))}
      <p className="text-muted">
        Still have a question?{" "}
        <Link to="/contact" className="font-semibold text-primary hover:underline">
          Contact us
        </Link>
        .
      </p>
    </ContentPage>
  );
}
