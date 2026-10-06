import { useState } from "react";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BRAND_COLORS } from "@dtp/shared";
import type { Route } from "./+types/root";
import { ButtonLink } from "./components/ui/button";
import { Container } from "./components/ui/container";
import "./app.css";

export const links: Route.LinksFunction = () => [
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400..700&family=Russo+One&display=swap",
  },
  { rel: "icon", type: "image/png", sizes: "32x32", href: "/brand/favicon-32.png" },
  { rel: "icon", type: "image/png", sizes: "48x48", href: "/brand/favicon-48.png" },
  { rel: "apple-touch-icon", sizes: "180x180", href: "/brand/apple-touch-icon.png" },
  { rel: "manifest", href: "/site.webmanifest" },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-NG">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content={BRAND_COLORS.primary} />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  // One QueryClient per browser session (and per server request during SSR).
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 60_000, refetchOnWindowFocus: false } },
      }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <Outlet />
    </QueryClientProvider>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let title = "Something went wrong";
  let details = "An unexpected error occurred. Please try again.";
  let stack: string | undefined;

  if (isRouteErrorResponse(error)) {
    title = error.status === 404 ? "Page not found" : `Error ${error.status}`;
    details =
      error.status === 404
        ? "We couldn't find that page. It may have moved or no longer exists."
        : error.statusText || details;
  } else if (import.meta.env.DEV && error instanceof Error) {
    details = error.message;
    stack = error.stack;
  }

  return (
    <main className="py-20">
      <Container className="max-w-2xl text-center">
        <h1 className="font-display text-3xl text-primary">{title}</h1>
        <p className="mt-3 text-muted">{details}</p>
        <ButtonLink to="/" className="mt-8">
          Back to the shop
        </ButtonLink>
        {stack && (
          <pre className="mt-8 overflow-x-auto rounded-xl bg-surface p-4 text-left text-xs">
            <code>{stack}</code>
          </pre>
        )}
      </Container>
    </main>
  );
}
