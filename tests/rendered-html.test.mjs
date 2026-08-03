import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", {
      headers: { accept: "text/html", host: "localhost" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("server-renders the finished Private Index experience", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>Private Index/);
  assert.match(html, /PRIVATE INDEX/);
  assert.match(html, /A PERSONAL FIELD GUIDE/);
  assert.match(html, /The Lean Startup/);
  assert.match(html, /LOCAL COLLECTION/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape|react-loading-skeleton/i);
});

test("ships all six local cover textures and site-specific metadata", async () => {
  const covers = [
    "lean-startup.jpg",
    "thinking-in-systems.jpg",
    "decision-book.jpg",
    "zero-to-one.jpg",
    "why-nations-fail.jpg",
    "ai-engineering-guidebook.jpg",
  ];

  await Promise.all(
    covers.map((cover) => access(new URL(`../public/covers/${cover}`, import.meta.url))),
  );
  await access(new URL("../public/og.png", import.meta.url));

  const [experience, layout, packageJson] = await Promise.all([
    readFile(new URL("../app/LibraryExperience.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);

  for (const cover of covers) assert.match(experience, new RegExp(cover.replaceAll(".", "\\.")));
  assert.match(layout, /\/og\.png/);
  assert.match(layout, /summary_large_image/);
  assert.match(packageJson, /"three": "\^0\.185\.1"/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
});
