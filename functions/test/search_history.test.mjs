import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = relativePath => readFileSync(
  new URL(`../../${relativePath}`, import.meta.url),
  "utf8",
);

test("Search History is a functional advanced-settings screen", () => {
  const html = read("frontend/advanced_settings/information_permissions/search_history/search_history.html");
  const css = read("frontend/advanced_settings/information_permissions/search_history/search_history.style.css");
  const script = read("frontend/advanced_settings/information_permissions/search_history/search_history.script.js");
  const settings = read("frontend/settings/settings.script.js");

  assert.doesNotMatch(html + css + script, /Route connected|advanced-settings-placeholder__card/);
  assert.match(html, /advanced-navigation-header search-history__header/);
  assert.match(html, /data-settings-back/);
  assert.match(html, /advanced-settings-tooltip__button/);
  assert.match(html, /id="search-history-list"/);
  assert.match(html, /id="search-history-clear-all"/);
  assert.match(html, /id="search-history-confirm"/);
  assert.match(script, /onSnapshot\(/);
  assert.match(script, /deleteDoc\(/);
  assert.match(script, /writeBatch\(/);
  assert.match(script, /createEntry\(entry, index\)/);
  assert.match(script, /search-history__item-marker/);
  assert.match(script, /search-history__item-category/);
  assert.match(script, /search-history__item-date/);
  assert.match(css, /\.search-history__list\s*\{[^}]*overflow-y:\s*auto;/);
  assert.match(css, /\.search-history__item\s*\{[^}]*border-radius:\s*14px;/);
  assert.match(css, /\.search-history__content\s*\{[^}]*height:\s*clamp\(350px, 44vh, 500px\);/);
  assert.match(css, /\.search-history__modal-backdrop\s*\{[^}]*background:\s*transparent;[^}]*backdrop-filter:\s*none;/);
  assert.match(script, /window\.initSearchHistory = initSearchHistory/);
  assert.match(settings, /search_history: Object\.freeze\(\{\s*init: "initSearchHistory",\s*destroy: "destroySearchHistory"/);
});

test("Search records stable signed-in searches without coupling search availability to history", () => {
  const search = read("frontend/search/search.script.js");

  assert.match(search, /SEARCH_HISTORY_COLLECTION = "search_history_entries"/);
  assert.match(search, /SEARCH_HISTORY_RETENTION_MS = 30 \* 24 \* 60 \* 60 \* 1000/);
  assert.match(search, /SEARCH_HISTORY_WRITE_DELAY_MS = 1000/);
  assert.match(search, /user\.isAnonymous/);
  assert.match(search, /serverTimestamp\(\)/);
  assert.match(search, /Timestamp\.fromMillis\(Date\.now\(\) \+ SEARCH_HISTORY_RETENTION_MS\)/);
  assert.match(search, /console\.warn\("Search history could not be saved:"/);
  assert.doesNotMatch(search, /resultsContainer\.innerHTML\s*=\s*`/);
  assert.doesNotMatch(search, /el\.innerHTML\s*=/);
});

test("Search keeps the Instagram-style navigation rail without washing out or shifting the app", () => {
  const html = read("frontend/app/app.html");
  const css = read("frontend/search/search.style.css");
  const search = read("frontend/search/search.script.js");

  assert.doesNotMatch(html, /class="search-eyebrow"/);
  assert.match(css, /\.search-overlay\s*\{[\s\S]*?background:\s*transparent;/);
  assert.match(css, /top:\s*var\(--header-height\);[\s\S]*?bottom:\s*0;/);
  assert.match(css, /\.search-drawer\s*\{[\s\S]*?background-image:\s*linear-gradient\(/);
  assert.match(css, /background-size:\s*var\(--app-viewport-width, 100vw\) var\(--app-viewport-height, 100vh\) !important;/);
  assert.match(css, /left:\s*calc\(0px - var\(--search-drawer-width\)\)/);
  assert.match(css, /\.search-drawer\.active\s*\{\s*left:\s*var\(--sidebar-shrunk-width\)/);
  assert.doesNotMatch(css, /\.search-drawer\s*\{[^}]*transform:\s*translate3d/);
  assert.match(css, /\.search-drawer\s*\{[\s\S]*?box-shadow:\s*none;/);
  assert.match(css, /body\.search-active \.sidebar-area\.narrow::after,\s*\.search-drawer::after\s*\{[\s\S]*?width:\s*1px;[\s\S]*?background:\s*var\(--border-color\);/);
  assert.match(css, /body\.search-active \.sidebar-area\.narrow #open-search-button/);
  assert.match(css, /#open-search-button\s*\{[\s\S]*?box-shadow:\s*var\(--navigation-item-shadow\) !important;/);
  assert.doesNotMatch(css, /#open-search-button\s*\{[^}]*inset 3px/);
  assert.match(css, /#search-drawer \.search-input:hover/);
  assert.match(css, /#search-drawer \.search-input:focus-visible\s*\{\s*outline:\s*none;/);
  assert.match(search, /sidebar\?\.classList\.add\("narrow"\)/);
  assert.match(search, /sidebar\?\.classList\.remove\("narrow"\)/);
  assert.match(search, /contentWrapper\.inert = isInert/);
  assert.doesNotMatch(search, /sidebar-shrunk|appShell\.inert/);
});

test("Search history is owner-only, expires through TTL, exports, and is deleted with the account", () => {
  const rules = read("firestore.rules");
  const indexes = JSON.parse(read("firestore.indexes.json"));
  const exportsSource = read("functions/index.js");
  const deletion = read("functions/account_deletion.functions.js");
  const accessBackend = read("functions/access_information.functions.js");
  const accessClient = read("frontend/advanced_settings/information_permissions/access_information/access_information.script.js");

  assert.match(rules, /match \/search_history_entries\/\{entryId\}/);
  assert.match(rules, /hasValidSearchHistoryEntry\(request\.resource\.data, request\.auth\.uid\)/);
  assert.match(rules, /resource\.data\.uid == request\.auth\.uid/);
  assert.match(rules, /sign_in_provider != 'anonymous'/);
  assert.equal(indexes.fieldOverrides.some(entry => (
    entry.collectionGroup === "search_history_entries" &&
    entry.fieldPath === "expiresAt" &&
    entry.ttl === true
  )), true);
  assert.match(exportsSource, /key: "searchHistory"[\s\S]*?collection: "search_history_entries"/);
  assert.match(deletion, /\["search_history_entries", \["uid"\]\]/);
  assert.match(accessBackend, /collection\("search_history_entries"\)\.where\("uid", "==", uid\)/);
  assert.match(accessClient, /searchHistory: finiteNumber\(activity\.searchHistory\)/);
});

test("Search History has complete English and Romanian text coverage", () => {
  const language = read("frontend/themes/language_manager.script.js");

  for (const key of [
    "search_history_title",
    "search_history_retention_title",
    "search_history_clear_all",
    "search_history_confirm_title",
    "search_history_removed_toast",
    "search_history_clear_error",
  ]) {
    assert.equal(
      language.match(new RegExp(`"${key}"`, "g"))?.length,
      2,
      `${key} must exist once per supported language`,
    );
  }
});
