// Shared between next.config.mjs (next dev / next start) and worker/index.mjs
// (Cloudflare Workers production) so security and cache headers stay identical.

// Scripts may be inline: every prerendered page carries its own inline React
// Server Components payload (self.__next_f.push), besides next-themes' and
// the 404 page's constant scripts. Hashes would have to list each page's
// payload, and a hash in the list makes browsers ignore 'unsafe-inline';
// nonces need a render per request, which gives up prerendered, CDN-cached
// pages. The policy still stops scripts, styles, fonts and requests from other
// origins, plugins, <base> rewrites and framing.
function contentSecurityPolicy(isDev = false) {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function securityHeaders(isDev = false) {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(isDev) },
    // frame-ancestors, for browsers that predate it.
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  ];
}

// The manual's search index (app/api/search/route.ts), prebuilt and fetched on
// the first search; an hour in the browser, so a deploy that moves a page
// reaches returning readers soon.
export const SEARCH_CACHE_CONTROL = "public, max-age=3600, s-maxage=31536000";

// The engine's JSON Schemas answer at their own $id, which editors and
// validators on any origin fetch. They change only with a deploy; a day in the
// browser.
export const SCHEMA_CACHE_CONTROL = "public, max-age=86400, s-maxage=31536000";
