import { createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Retouche } from "retouche-dev";

import config from "../../retouche.config";
import { FAVICON } from "../logo";
import ogImage from "../og-image.png?url";

import styles from "../styles.css?url";

const FONTS =
  "https://fonts.googleapis.com/css2?family=Instrument+Sans:ital,wght@0,400..700;1,400..700&family=Instrument+Serif&display=swap";
const TITLE = "Retouche: typography overrides, marked in place";
const DESCRIPTION =
  "A React dev overlay that marks every call site overriding your design system's typography, and every nested corner that doesn't fit, right where it renders.";
const SITE = import.meta.env.SITE_URL;

export const Route = createRootRoute({
  head: () => ({
    links: [
      {
        crossOrigin: "anonymous",
        href: "https://fonts.gstatic.com",
        rel: "preconnect",
      },
      { href: "https://fonts.googleapis.com", rel: "preconnect" },
      { href: FONTS, rel: "stylesheet" },
      { href: styles, rel: "stylesheet" },
      { href: FAVICON, rel: "icon", type: "image/svg+xml" },
      { href: "/index.md", rel: "alternate", type: "text/markdown" },
      { href: `${SITE}/`, rel: "canonical" },
    ],
    meta: [
      { charSet: "utf-8" },
      { content: "width=device-width, initial-scale=1", name: "viewport" },
      { title: TITLE },
      { content: DESCRIPTION, name: "description" },
      { content: TITLE, property: "og:title" },
      { content: DESCRIPTION, property: "og:description" },
      { content: "website", property: "og:type" },
      { content: `${SITE}/`, property: "og:url" },
      { content: `${SITE}${ogImage}`, property: "og:image" },
      { content: "1200", property: "og:image:width" },
      { content: "630", property: "og:image:height" },
      {
        content:
          "The Retouche panel tracing a Heading's text-[22px]/7 override to its call site and to the component",
        property: "og:image:alt",
      },
      { content: "summary_large_image", name: "twitter:card" },
      { content: "light dark", name: "color-scheme" },
      {
        content: "#f5f5f2",
        media: "(prefers-color-scheme: light)",
        name: "theme-color",
      },
      {
        content: "#1c1d19",
        media: "(prefers-color-scheme: dark)",
        name: "theme-color",
      },
    ],
  }),
  shellComponent: RootDocument,
});

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Retouche
          anyHost
          config={config}
          rememberDotVisibility={false}
          voice={import.meta.env.MODE === "development"}
        />
        <Scripts />
      </body>
    </html>
  );
}
