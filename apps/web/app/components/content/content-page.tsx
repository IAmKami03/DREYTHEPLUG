import type { ReactNode } from "react";
import { Breadcrumbs } from "~/components/catalog/breadcrumbs";
import { Container } from "~/components/ui/container";
import type { ContentSection } from "~/lib/content";

/** Readable long-form layout for policy and information pages. */
export function ContentPage({
  title,
  path,
  intro,
  updated,
  children,
}: {
  title: string;
  path: string;
  intro?: string;
  updated?: string;
  children: ReactNode;
}) {
  return (
    <Container className="max-w-3xl py-8">
      <Breadcrumbs
        items={[
          { name: "Home", path: "/" },
          { name: title, path },
        ]}
      />
      <h1 className="mt-4 font-display text-3xl">{title}</h1>
      {updated && (
        <p className="mt-1 text-sm text-muted">
          Last updated{" "}
          <time dateTime={updated}>
            {new Date(`${updated}T00:00:00Z`).toLocaleDateString("en-NG", {
              dateStyle: "long",
              timeZone: "UTC",
            })}
          </time>
        </p>
      )}
      {intro && <p className="mt-4 text-lg text-ink">{intro}</p>}
      <div className="mt-8 space-y-8">{children}</div>
    </Container>
  );
}

export function Sections({ sections }: { sections: ContentSection[] }) {
  return (
    <>
      {sections.map((s) => (
        <section key={s.heading}>
          <h2 className="text-xl font-semibold">{s.heading}</h2>
          {s.paragraphs?.map((p) => (
            <p key={p} className="mt-3 leading-relaxed text-ink">
              {p}
            </p>
          ))}
          {s.list && (
            <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-ink marker:text-secondary">
              {s.list.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </>
  );
}
