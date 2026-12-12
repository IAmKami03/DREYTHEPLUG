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
import { BRAND_COLORS } from "@dtp/shared/core";
import type { Route } from "./+types/root";
import { ButtonLink } from "./components/ui/button";
import { ConfirmProvider } from "./components/ui/confirm-dialog";
import { Container } from "./components/ui/container";
import { Toaster } from "./components/ui/toaster";
import { themeInitScript } from "./lib/theme";
// Inlined into every page instead of a separate file: on slow mobile networks the
// extra request for a render-blocking stylesheet cost more than the ~8 KB it adds.
import appCss from "./app.css?inline";
import interLatin from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
import russoLatin from "@fontsource/russo-one/files/russo-one-latin-400-normal.woff2?url";

/*
 * Fonts are self-hosted (same Inter and Russo One as Google Fonts) so the first
 * paint doesn't wait on another domain, and visitors' IPs aren't sent to Google.
 * Only the Latin subsets: "₦" lives in the 85 KB latin-ext file, so it is drawn
 * by the system font instead (every phone has the glyph).
 */
const fontFaces = `
@font-face{font-family:"Inter";font-style:normal;font-weight:100 900;font-display:swap;src:url(${interLatin}) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
@font-face{font-family:"Russo One";font-style:normal;font-weight:400;font-display:optional;src:url(${russoLatin}) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}`;

// Fonts aren't preloaded: on slow 4G that delayed the first paint. Inter swaps in when
// it arrives; Russo One uses font-display: optional, so a heading (often the largest
// element) never re-paints late; if the font isn't there in time it's used from the
// next page on.
export const links: Route.LinksFunction = () => [
  { rel: "icon", type: "image/png", sizes: "32x32", href: "/brand/favicon-32.png" },
  { rel: "icon", type: "image/png", sizes: "48x48", href: "/brand/favicon-48.png" },
  { rel: "apple-touch-icon", sizes: "180x180", href: "/brand/apple-touch-icon.png" },
  { rel: "manifest", href: "/site.webmanifest" },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    // The theme script below sets class="dark" before React hydrates.
    <html lang="en-NG" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content={BRAND_COLORS.primary} />
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <style dangerouslySetInnerHTML={{ __html: fontFaces + appCss }} />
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
      <ConfirmProvider>
        <Outlet />
      </ConfirmProvider>
      <Toaster />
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
          <pre className="relative mt-8 overflow-x-auto rounded-xl bg-surface p-4 text-left text-xs">
            <code>{stack}</code>
          </pre>
        )}
      </Container>
    </main>
  );
}
