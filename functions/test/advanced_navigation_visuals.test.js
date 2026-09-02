"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../..");
const read = name => fs.readFileSync(path.join(root, name), "utf8");
const walk = folder => fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? walk(path.join(folder, entry.name)) : path.join(folder, entry.name));

test("every advanced-settings screen opts only its page header into shared back navigation", () => {
  const pages = walk(path.join(root, "frontend/advanced_settings")).filter(file => file.endsWith(".html"));
  assert.equal(pages.length, 32);
  for (const page of pages) {
    const html = fs.readFileSync(page, "utf8");
    assert.equal((html.match(/advanced-navigation-header/g) || []).length, 1, page);
    const header = html.match(/<header\b[^>]*>[\s\S]*?<\/header>/)?.[0];
    assert.match(header, /^<header class="advanced-navigation-header /, page);
    assert.match(header, /^<header[^>]*>\s*<button[^>]*>[\s\S]*?class="fa-solid fa-arrow-left"/, page);
    assert.match(header, /type="button"/, page);
  }
});

test("shared navigation loads before page styles and is scoped away from forms and chevrons", () => {
  const settings = read("frontend/settings/settings.style.css");
  const css = read("frontend/advanced_settings/advanced_navigation.style.css");
  assert.match(settings, /^@import url\("\.\.\/advanced_settings\/advanced_navigation\.style\.css"\);/);
  assert.match(css, /#settings-subpage-content \.advanced-navigation-header > button:first-child > i/);
  assert.doesNotMatch(css, /!important|\.adv-arrow-icon|data-settings-back/);
  assert.match(css, /font-weight:\s*900/);
  assert.match(css, /font-size:\s*16px/);
  assert.match(css, /color:\s*var\(--nav-icon-active\)/);
});

test("shared back button retains reference sizes, hover, focus and reduced-motion behavior", () => {
  const css = read("frontend/advanced_settings/advanced_navigation.style.css");
  assert.match(css, /--advanced-back-size:\s*42px/);
  assert.match(css, /@media \(max-width: 600px\)[\s\S]*?--advanced-back-size:\s*38px/);
  assert.match(css, /@media \(max-width: 390px\)[\s\S]*?--advanced-back-size:\s*36px/);
  assert.match(css, /var\(--nav-icon-active\) 42%, transparent/);
  assert.match(css, /var\(--nav-icon-active\) 10%, transparent/);
  assert.match(css, /var\(--nav-icon-active\) 14%, transparent/);
  assert.match(css, /:active\s*\{\s*transform: translateX\(-2px\) scale\(0\.96\)/);
  assert.match(css, /:focus-visible\s*\{[\s\S]*?outline-offset: 3px/);
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*?transition: none[\s\S]*?transform: none/);
});
