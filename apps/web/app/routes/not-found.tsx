import { data } from "react-router";
import { ButtonLink } from "~/components/ui/button";
import { Container } from "~/components/ui/container";
import { seo } from "~/lib/seo";

export function loader() {
  // Real 404 status so search engines don't index missing pages.
  return data(null, { status: 404 });
}

export const meta = () => seo({ title: "Page not found", noindex: true });

export default function NotFound() {
  return (
    <Container className="max-w-2xl py-20 text-center">
      <h1 className="font-display text-3xl text-primary">Page not found</h1>
      <p className="mt-3 text-muted">
        We couldn&apos;t find that page. It may have moved, or it&apos;s coming soon.
      </p>
      <ButtonLink to="/" className="mt-8">
        Back to the shop
      </ButtonLink>
    </Container>
  );
}
