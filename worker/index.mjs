import {
  SCHEMA_CACHE_CONTROL,
  SEARCH_CACHE_CONTROL,
  securityHeaders,
} from "../lib/site-headers.mjs";

const CANONICAL_HOST = "ocracloud.com";
const WWW_HOST = `www.${CANONICAL_HOST}`;
const SECURITY_HEADERS = securityHeaders(false);

const INTERNAL_PATHS = new Set(["/404.html", "/en.html", "/en.txt", "/_not-found"]);

function applyHeaders(response, pathname, statusOverride) {
  const headers = new Headers(response.headers);
  for (const { key, value } of SECURITY_HEADERS) {
    headers.set(key, value);
  }
  if (pathname === "/api/search") {
    headers.set("Content-Type", "application/json; charset=utf-8");
    headers.set("Cache-Control", SEARCH_CACHE_CONTROL);
  } else if (pathname.startsWith("/schema/") && pathname.endsWith(".json")) {
    headers.set("Access-Control-Allow-Origin", "*");
    headers.set("Cache-Control", SCHEMA_CACHE_CONTROL);
  } else if (pathname === "/apple-icon" || pathname === "/opengraph-image") {
    headers.set("Content-Type", "image/png");
  }
  const status = statusOverride ?? response.status;
  return new Response(status === 304 ? null : response.body, {
    status,
    headers,
  });
}

function redirect308(location) {
  const headers = new Headers({ Location: location });
  for (const { key, value } of SECURITY_HEADERS) {
    headers.set(key, value);
  }
  return new Response(null, { status: 308, headers });
}

function fetchAsset(env, request, url, assetPath) {
  const target = new URL(url.origin);
  target.pathname = assetPath;
  return env.ASSETS.fetch(
    new Request(target.toString(), {
      method: request.method,
      headers: request.headers,
    }),
  );
}

function ok(response) {
  return response.status >= 200 && response.status < 400;
}

async function resolveAsset(env, request, url, pathname) {
  if (pathname === "/") {
    return fetchAsset(env, request, url, "/en.html");
  }
  if (pathname === "/index.txt") {
    return fetchAsset(env, request, url, "/en.txt");
  }
  if (
    INTERNAL_PATHS.has(pathname) ||
    pathname.startsWith("/_not-found/") ||
    pathname.endsWith(".html")
  ) {
    return null;
  }

  // Only the English home and manual omit the locale in public URLs.
  const english =
    pathname === "/docs.txt" ||
    pathname === "/docs" ||
    pathname.startsWith("/docs/") ||
    pathname.startsWith("/__next.");
  const file = english ? `/en${pathname}` : pathname;
  const page =
    !file.endsWith(".txt") &&
    (english || pathname === "/zh" || pathname === "/zh/docs" || pathname.startsWith("/zh/docs/"));
  const response = await fetchAsset(env, request, url, page ? `${file}.html` : file);
  return ok(response) ? response : null;
}

export default {
  async fetch(request, env) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      const headers = new Headers({ Allow: "GET, HEAD" });
      for (const { key, value } of SECURITY_HEADERS) {
        headers.set(key, value);
      }
      return new Response("Method Not Allowed", { status: 405, headers });
    }

    const url = new URL(request.url);
    const { search } = url;
    const pathname = url.pathname.replace(/^\/+/, "/");

    if (url.hostname === WWW_HOST) {
      return redirect308(`https://${CANONICAL_HOST}${pathname}${search}`);
    }

    if (pathname === "/en" || pathname === "/en/") {
      return redirect308(`/${search}`);
    }
    if (pathname.startsWith("/en/")) {
      const rest = pathname.slice(3).replace(/^\/+/, "");
      return redirect308(`/${rest}${search}`);
    }

    if (pathname.length > 1 && pathname.endsWith("/")) {
      const trimmed = pathname.replace(/\/+$/, "") || "/";
      return redirect308(`${trimmed}${search}`);
    }

    const hit = await resolveAsset(env, request, url, pathname);
    if (hit) {
      return applyHeaders(hit, pathname);
    }

    const notFound = await fetchAsset(env, request, url, "/404.html");
    const response = applyHeaders(notFound, "/404.html", 404);
    response.headers.set("Content-Type", "text/html; charset=utf-8");
    return response;
  },
};
