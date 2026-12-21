import assert from "node:assert/strict";
import { test } from "node:test";
import { SCHEMA_CACHE_CONTROL, SEARCH_CACHE_CONTROL } from "../lib/site-headers.mjs";
import worker from "../worker/index.mjs";

function makeEnv(files) {
  return {
    ASSETS: {
      async fetch(request) {
        const { pathname } = new URL(request.url);
        if (!(pathname in files)) {
          return new Response("Not found", { status: 404 });
        }
        const entry = files[pathname];
        const body = typeof entry === "string" ? entry : entry.body;
        const type = typeof entry === "string" ? "text/html; charset=utf-8" : entry.type;
        return new Response(request.method === "HEAD" ? null : body, {
          status: 200,
          headers: type ? { "Content-Type": type } : {},
        });
      },
    },
  };
}

const env = makeEnv({
  "/en.html": "<html>en home</html>",
  "/en.txt": "en rsc",
  "/en/docs.html": "<html>en docs</html>",
  "/en/docs.txt": "en docs rsc",
  "/en/docs/quickstart.html": "<html>en quickstart</html>",
  "/en/docs/quickstart.txt": "en quickstart rsc",
  "/zh.html": "<html>zh home</html>",
  "/zh/docs.html": "<html>zh docs</html>",
  "/zh/docs/quickstart.html": "<html>zh quickstart</html>",
  "/404.html": "<html>404</html>",
  "/api/search": { body: "[]", type: "application/octet-stream" },
  "/schema/config.v1.json": {
    body: '{"$id":"https://ocracloud.com/schema/config.v1.json"}',
    type: "application/json",
  },
  "/apple-icon": { body: "PNG", type: "application/octet-stream" },
  "/opengraph-image": { body: "PNG", type: "application/octet-stream" },
  "/favicon.ico": { body: "ICO", type: "image/x-icon" },
  "/icon.svg": { body: "<svg/>", type: "image/svg+xml" },
  "/robots.txt": { body: "User-Agent: *", type: "text/plain" },
  "/sitemap.xml": { body: "<urlset/>", type: "application/xml" },
});

const get = (url, init) => worker.fetch(new Request(url, init), env);

test("www.ocracloud.com redirects permanently to apex with path and query", async () => {
  const res = await get("https://www.ocracloud.com/docs/quickstart?a=1");
  assert.equal(res.status, 308);
  assert.equal(res.headers.get("location"), "https://ocracloud.com/docs/quickstart?a=1");
  assert.equal(res.headers.get("x-frame-options"), "DENY");
});

test("/en prefix redirects permanently without allowing open redirects", async () => {
  const root = await get("https://ocracloud.com/en");
  assert.equal(root.status, 308);
  assert.equal(root.headers.get("location"), "/");

  const doc = await get("https://ocracloud.com/en/docs/quickstart?x=1");
  assert.equal(doc.status, 308);
  assert.equal(doc.headers.get("location"), "/docs/quickstart?x=1");

  const trailing = await get("https://ocracloud.com//evil.example/path/");
  assert.equal(trailing.headers.get("location"), "/evil.example/path");
  const hostile = await get("https://ocracloud.com/en//evil.example/path");
  assert.equal(hostile.status, 308);
  assert.equal(hostile.headers.get("location"), "/evil.example/path");
});

test("English routes serve from /en without exposing the prefix", async () => {
  for (const [path, expected] of [
    ["/", "<html>en home</html>"],
    ["/index.txt", "en rsc"],
    ["/docs", "<html>en docs</html>"],
    ["/docs.txt", "en docs rsc"],
    ["/docs/quickstart", "<html>en quickstart</html>"],
    ["/docs/quickstart.txt", "en quickstart rsc"],
  ]) {
    const res = await get(`https://ocracloud.com${path}`);
    assert.equal(res.status, 200, path);
    assert.equal(await res.text(), expected, path);
    assert.match(res.headers.get("content-security-policy") ?? "", /default-src 'self'/);
    assert.doesNotMatch(res.headers.get("content-security-policy") ?? "", /unsafe-eval/);
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  }
});

test("Chinese routes serve directly from /zh", async () => {
  for (const [path, expected] of [
    ["/zh", "<html>zh home</html>"],
    ["/zh/docs", "<html>zh docs</html>"],
    ["/zh/docs/quickstart", "<html>zh quickstart</html>"],
  ]) {
    const res = await get(`https://ocracloud.com${path}`);
    assert.equal(res.status, 200, path);
    assert.equal(await res.text(), expected, path);
  }
});

test("search index, JSON Schemas and static metadata routes get expected headers", async () => {
  const search = await get("https://ocracloud.com/api/search?query=review");
  assert.equal(search.status, 200);
  assert.match(search.headers.get("content-type") ?? "", /application\/json/);
  assert.equal(search.headers.get("cache-control"), SEARCH_CACHE_CONTROL);

  const schema = await get("https://ocracloud.com/schema/config.v1.json");
  assert.equal(schema.status, 200);
  assert.equal(schema.headers.get("access-control-allow-origin"), "*");
  assert.equal(schema.headers.get("cache-control"), SCHEMA_CACHE_CONTROL);

  for (const [path, type] of [
    ["/apple-icon", "image/png"],
    ["/opengraph-image", "image/png"],
    ["/favicon.ico", "image/x-icon"],
    ["/icon.svg", "image/svg+xml"],
    ["/robots.txt", "text/plain"],
    ["/sitemap.xml", "application/xml"],
  ]) {
    const res = await get(`https://ocracloud.com${path}`);
    assert.equal(res.status, 200, path);
    assert.equal(res.headers.get("content-type"), type, path);
  }
});

test("missing and internal paths return the prerendered 404 with security headers", async () => {
  for (const path of [
    "/missing",
    "/zh/missing",
    "/docs/missing",
    "/missing.php",
    "/.missing",
    "/en.html",
    "/404.html",
    "/_not-found",
  ]) {
    const res = await get(`https://ocracloud.com${path}`);
    assert.equal(res.status, 404, path);
    assert.equal(await res.text(), "<html>404</html>", path);
    assert.equal(res.headers.get("x-frame-options"), "DENY");
  }
});

test("non-GET/HEAD requests are refused with 405", async () => {
  const res = await get("https://ocracloud.com/", { method: "POST" });
  assert.equal(res.status, 405);
  assert.equal(res.headers.get("allow"), "GET, HEAD");
});
