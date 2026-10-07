import { Link, data } from "react-router";
import { ContentPage, Sections } from "~/components/content/content-page";
import { policies, policyBySlug } from "~/lib/content";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/policy";

export function loader({ params }: Route.LoaderArgs) {
  const page = policyBySlug(params.slug);
  if (!page) throw data({ message: "Not found" }, { status: 404 });
  return { page };
}

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData) return seo({ title: "Page not found", noindex: true });
  const { page } = loaderData;
  return seo({ title: page.title, description: page.description, path: `/policies/${page.slug}` });
}

export default function PolicyPage({ loaderData }: Route.ComponentProps) {
  const { page } = loaderData;
  return (
    <ContentPage
      title={page.title}
      path={`/policies/${page.slug}`}
      intro={page.intro}
      updated={page.updated}
    >
      <Sections sections={page.sections} />
      <nav aria-label="Other policies" className="border-t border-line pt-6 text-sm">
        <h2 className="font-semibold">Other policies</h2>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
          {policies
            .filter((p) => p.slug !== page.slug)
            .map((p) => (
              <li key={p.slug}>
                <Link to={`/policies/${p.slug}`} className="text-primary hover:underline">
                  {p.title}
                </Link>
              </li>
            ))}
        </ul>
      </nav>
    </ContentPage>
  );
}
