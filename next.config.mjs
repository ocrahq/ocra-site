import { createMDX } from "fumadocs-mdx/next";
import {
  SCHEMA_CACHE_CONTROL,
  SEARCH_CACHE_CONTROL,
  securityHeaders,
} from "./lib/site-headers.mjs";

const withMDX = createMDX();
const staticExport = process.env.STATIC_EXPORT === "1";

/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  ...(staticExport ? { output: "export" } : {}),
  ...(!staticExport
    ? {
        async headers() {
          return [
            {
              source: "/:path*",
              headers: securityHeaders(process.env.NODE_ENV === "development"),
            },
            {
              source: "/api/search",
              headers: [{ key: "Cache-Control", value: SEARCH_CACHE_CONTROL }],
            },
            {
              source: "/schema/:file",
              headers: [
                { key: "Access-Control-Allow-Origin", value: "*" },
                { key: "Cache-Control", value: SCHEMA_CACHE_CONTROL },
              ],
            },
          ];
        },
      }
    : {}),
  experimental: {
    // One static 404 for every path the site does not have
    // (app/global-not-found.tsx): the root layout is app/[lang]/layout.tsx,
    // so there is no layout outside the languages to build it from.
    globalNotFound: true,
  },
  // English has no prefix (lib/i18n.ts, hideLocale: "default-locale"). In
  // static export, worker/index.mjs applies the same redirects and rewrites.
  ...(!staticExport
    ? {
        async redirects() {
          return [
            // On its own, /:path* would answer /en with an empty Location.
            { source: "/en", destination: "/", permanent: true },
            { source: "/en/:path+", destination: "/:path+", permanent: true },
          ];
        },
        async rewrites() {
          return {
            beforeFiles: [{ source: "/", destination: "/en" }],
            // Any other path after the files, so the icons, the share card,
            // the sitemap, robots.txt, the search API and public/ answer first.
            afterFiles: [{ source: "/:path((?!(?:en|zh)(?:/|$)).+)", destination: "/en/:path" }],
          };
        },
      }
    : {}),
};

export default withMDX(config);
