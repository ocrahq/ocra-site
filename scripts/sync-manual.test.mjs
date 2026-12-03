import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

test("remote manual sync keeps the credential out of git arguments and output", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "site-manual-test-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const token = "synthetic-manual-fetch-token";
  const encoded = Buffer.from(`x-access-token:${token}`).toString("base64");
  // Let git trace its real invocation, but fetch only from the local fixture.
  const git = (...args) => execFileSync("git", args, { cwd });
  git("init", "--quiet", "-b", "main");
  for (const lang of ["en", "zh"]) {
    mkdirSync(join(cwd, "docs/manual", lang), { recursive: true });
    writeFileSync(join(cwd, "docs/manual", lang, "index.mdx"), "# Manual");
  }
  mkdirSync(join(cwd, "docs/schema"));
  writeFileSync(
    join(cwd, "docs/schema/example.json"),
    '{"$id":"https://ocracloud.com/schema/example.json"}',
  );
  git("add", "docs");
  git(
    "-c",
    "user.name=test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "--quiet",
    "-m",
    "fixture",
  );
  const trace = join(cwd, "trace");
  const output = execFileSync(
    process.execPath,
    [fileURLToPath(new URL("./sync-manual.mjs", import.meta.url))],
    {
      cwd,
      env: {
        ...process.env,
        MANUAL_SOURCE: "remote",
        MANUAL_REPO: cwd,
        MANUAL_REF: "main",
        GIT_TRACE2_EVENT: trace,
        GITHUB_TOKEN: token,
      },
      encoding: "utf8",
    },
  );
  const calls = readFileSync(trace, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
    .filter((e) => e.event === "start")
    .map((e) => e.argv);
  assert.ok(calls.some((argv) => argv.includes("fetch")));
  for (const secret of [token, encoded]) {
    assert.ok(!JSON.stringify(calls).includes(secret));
    assert.ok(!output.includes(secret));
  }
});
