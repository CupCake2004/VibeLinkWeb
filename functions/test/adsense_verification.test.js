"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const projectRoot = path.resolve(__dirname, "..", "..");
const publisher = "6708708145167938";

function read(relativePath) {
  return fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
}

for (const entry of ["frontend/app/app.html", "frontend/login/index.html"]) {
  test(`${entry} exposes AdSense verification in the initial HTML head`, () => {
    const html = read(entry);
    const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];
    assert.ok(head, "the entry page must have a head");
    const tags = head.match(/<meta\s+name="google-adsense-account"[^>]*>/g) || [];
    assert.equal(tags.length, 1, "exactly one publisher must own this entry page");
    assert.ok(tags[0].includes(`content="ca-pub-${publisher}"`));
    assert.doesNotMatch(html, /<script\b[^>]*src=["'][^"']*(?:adsbygoogle|googlesyndication)/i);
    assert.doesNotMatch(html, /<ins\b[^>]*class=["'][^"']*\badsbygoogle\b/i);
  });
}

test("ads.txt authorizes the same Google publisher at the Firebase Hosting root", () => {
  const hosting = JSON.parse(read("firebase.json")).hosting;
  assert.equal(hosting.public, "frontend");
  assert.equal(
    read(`${hosting.public}/ads.txt`).trim(),
    `google.com, pub-${publisher}, DIRECT, f08c47fec0942fa0`,
  );
  const rootRedirect = hosting.redirects.find((redirect) => redirect.source === "/");
  assert.equal(rootRedirect.destination, "/app/app.html");
});
