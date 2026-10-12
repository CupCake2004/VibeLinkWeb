"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  createSearchPrefixes,
  isProfileSearchable,
  normalizeSearchText,
  sanitizePublicProfile,
  scorePublicProfile,
} = require("../people_search.logic");

const root = path.resolve(__dirname, "../..");
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), "utf8");

test("profile search normalizes diacritics and indexes name-word prefixes", () => {
  assert.equal(normalizeSearchText("  @Ștefan   Radu  "), "stefan radu");
  const prefixes = createSearchPrefixes({
    name: "Mihăil Radu",
    username: "mihail.radu",
  });
  assert.equal(prefixes.includes("miha"), true);
  assert.equal(prefixes.includes("radu"), true);
  assert.equal(prefixes.includes("mihail.r"), true);
  assert.equal(prefixes.length <= 180, true);
});

test("profile search excludes restricted accounts and returns only public fields", () => {
  assert.equal(isProfileSearchable({ accountStatus: "active" }), true);
  assert.equal(isProfileSearchable({ accountStatus: "pending_deletion" }), false);
  assert.equal(isProfileSearchable({ isDeactivated: true }), false);

  assert.deepEqual(sanitizePublicProfile("user_123456", {
    name: "  Test User  ",
    username: "@Test.User",
    photoURL: "https://example.com/photo.jpg",
    email: "must-not-leak@example.com",
    phone: "+40123456789",
  }), {
    uid: "user_123456",
    name: "Test User",
    username: "test.user",
    photoUrl: "https://example.com/photo.jpg",
  });
});

test("exact usernames rank before partial display-name matches", () => {
  assert.equal(scorePublicProfile({ username: "mihai", name: "Mihai Radu" }, "mihai"), 0);
  assert.equal(scorePublicProfile({ username: "radu", name: "Mihai Radu" }, "mihai"), 3);
});

test("search UI uses a callable index, semantic controls and overlay-only motion", () => {
  const html = read("frontend/app/app.html");
  const script = read("frontend/search/search.script.js");
  const css = read("frontend/search/search.style.css");
  const appScript = read("frontend/app/app.script.js");
  const rules = read("firestore.rules");
  const deletion = read("functions/account_deletion.functions.js");

  assert.match(html, /role="dialog"/);
  assert.match(html, /role="tablist"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(script, /httpsCallable[\s\S]*?searchPublicProfiles/);
  assert.match(script, /APP_DESTINATIONS/);
  assert.match(script, /VibeLinkNavigation/);
  assert.doesNotMatch(script, /collection\(db,\s*["']users_profile/);
  assert.doesNotMatch(script, /querySelectorAll\([^)]*layout-container h1/);
  assert.doesNotMatch(script, /sidebar\.classList\.add\(["']narrow/);
  assert.doesNotMatch(script, /layoutContainer\.classList\.add\(["']sidebar-shrunk/);
  // Mobile layout may be scaled; the drawer still covers the visible viewport.
  assert.match(css, /--search-drawer-width:\s*calc\(\s*100vw\s*\/\s*var\(--app-layout-scale,\s*1\)\s*\)/);
  assert.match(css, /\.search-drawer\.active\s*\{\s*left:\s*0;/);
  assert.match(css, /@media \(max-width: 720px\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(appScript, /window\.VibeLinkNavigation = Object\.freeze/);
  assert.match(rules, /match \/public_profile_search\/\{document=\*\*\}[\s\S]*?if false/);
  assert.match(deletion, /"public_profile_search"/);
});

test("Search has complete English and Romanian interface copy", () => {
  const language = read("frontend/themes/language_manager.script.js");
  for (const key of [
    "search_input_placeholder",
    "search_people_initial_title",
    "search_app_initial_title",
    "search_empty_title",
    "search_error_title",
    "search_retry",
  ]) {
    assert.equal(language.match(new RegExp(`"${key}"`, "g"))?.length, 2, key);
  }
});
