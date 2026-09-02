import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { normalizeAdPreferences } from "../../frontend/ads/adsense.policy.mjs";
const read = name => readFileSync(new URL(`../../${name}`, import.meta.url), "utf8");
const base = "frontend/advanced_settings/ads_preferences/ad_topics/ad_topics";
const script = read(`${base}.script.js`);

function harness() {
  const listeners = [], messages = [], modes = [];
  const sandbox = {
    auth: {}, db: {}, normalizeAdPreferences,
    doc: (db, collection, uid) => ({ collection, uid }),
    onSnapshot(ref, options, next, error) {
      const listener = { ref, options, next, error, stopped: false };
      listeners.push(listener); return () => { listener.stopped = true; };
    },
    window: { clearTimeout() {}, setTimeout() {} },
    document: { getElementById: () => null },
    console: { warn() {} },
  };
  vm.runInNewContext(`${script.replace(/^import .*;$/gm, "").replaceAll("export function", "function")}\nglobalThis.page = AdTopicsPage;`, sandbox);
  const page = sandbox.page;
  page.root = { removeAttribute() {} };
  page.renderChoice = () => modes.push(page.mode);
  page.showLoadError = () => messages.push("error");
  const snapshot = (listener, data, fromCache = false) => listener.next({
    data: () => data, exists: () => data !== undefined, metadata: { fromCache },
  });
  return { page, listeners, messages, modes, snapshot };
}

test("Ad Topics is registered as a real module with shared navigation and a safe sibling link", () => {
  const html = read(`${base}.html`), settings = read("frontend/settings/settings.script.js");
  assert.doesNotMatch(html + script, /advanced-settings-placeholder|Route connected/);
  assert.match(html, /advanced-navigation-header ad-topics__header/);
  assert.match(html, /data-settings-target="personalized_ads"/);
  assert.match(settings, /ad_topics: Object\.freeze\(\{\s*init: "initAdTopics",\s*destroy: "destroyAdTopics"/);
  assert.match(html, /advanced-settings-tooltip__button/);
});

test("Ad Topics reads the same preference as Personalization without writes, consent or auth mutations", () => {
  const h = harness(); h.page.subscribe({ uid: "a", isAnonymous: false });
  assert.equal(h.listeners[0].ref.collection, "user_ad_preferences");
  assert.equal(h.listeners[0].ref.uid, "a");
  assert.doesNotMatch(script, /setDoc|updateDoc|addDoc|runTransaction|signOut|signIn|location\.|localStorage|sessionStorage|adsbygoogle|httpsCallable/);
});

test("registered preference changes synchronize in both directions", () => {
  const h = harness(); h.page.subscribe({ uid: "a" });
  h.snapshot(h.listeners[0], { personalizationEnabled: true }); assert.equal(h.page.mode, "personalized");
  h.snapshot(h.listeners[0], { personalizationEnabled: false }); assert.equal(h.page.mode, "contextual");
  h.snapshot(h.listeners[0], undefined); assert.equal(h.page.mode, "contextual");
});

test("cached data is labeled unconfirmed and a missing cache never becomes a saved opt-out", () => {
  const h = harness(); h.page.subscribe({ uid: "a" });
  h.snapshot(h.listeners[0], undefined, true); assert.equal(h.page.mode, "loading");
  h.snapshot(h.listeners[0], { personalizationEnabled: true }, true); assert.equal(h.page.mode, "cached_on");
  h.snapshot(h.listeners[0], { personalizationEnabled: false }, true); assert.equal(h.page.mode, "cached_off");
});

test("guest and signed-out visitors do not query Firestore", () => {
  const h = harness(); h.page.subscribe({ uid: "guest", isAnonymous: true });
  assert.equal(h.page.mode, "guest");
  h.page.subscribe(null); assert.equal(h.page.mode, "signed_out");
  assert.equal(h.listeners.length, 0); assert.equal(h.messages.length, 0);
});

test("account switch detaches the old stream and ignores late snapshots and errors", () => {
  const h = harness(); h.page.subscribe({ uid: "a" });
  const old = h.listeners[0]; h.page.subscribe({ uid: "b" });
  assert.equal(old.stopped, true);
  h.snapshot(old, { personalizationEnabled: true }); old.error(new Error("late"));
  assert.equal(h.page.mode, "loading"); assert.equal(h.messages.length, 0);
  h.snapshot(h.listeners[1], { personalizationEnabled: false }); assert.equal(h.page.mode, "contextual");
});

test("read failure allows retry without a redirect or false saved status", () => {
  const h = harness(); h.page.subscribe({ uid: "a" });
  h.listeners[0].error({ code: "unavailable" }); assert.equal(h.page.mode, "unavailable");
  assert.equal(h.messages.length, 1);
  h.page.subscribe({ uid: "a" }); h.snapshot(h.listeners[1], { personalizationEnabled: true });
  assert.equal(h.page.mode, "personalized");
});

test("destroy stops subscriptions and ignores pending callbacks", () => {
  const h = harness(); let authStopped = false, aborted = false;
  h.page.authUnsubscribe = () => { authStopped = true; };
  h.page.events = { abort() { aborted = true; } };
  h.page.subscribe({ uid: "a" }); const old = h.listeners[0]; h.page.destroy();
  h.snapshot(old, { personalizationEnabled: true }); old.error({ code: "unavailable" });
  assert.equal(h.page.root, null); assert.equal(h.page.mode, "loading");
  assert.equal(old.stopped && authStopped && aborted, true); assert.equal(h.messages.length, 0);
});

test("provider links are explicit external links, not fake per-topic preference controls", () => {
  const html = read(`${base}.html`);
  assert.doesNotMatch(html, /role="switch"|type="checkbox"|data-ad-topic-id/);
  for (const tag of html.matchAll(/<a\b[^>]*>/g)) {
    assert.match(tag[0], /href="https:\/\/(?:support\.google\.com|adssettings\.google\.com|myadcenter\.google\.com)\//);
    assert.match(tag[0], /target="_blank"/); assert.match(tag[0], /rel="noopener noreferrer"/);
    assert.match(tag[0], /data-i18n-aria-label=/);
  }
  assert.match(html, /They are not a category filter for VibeLink/);
  assert.match(html, /per-person category filter/);
  assert.match(html, /These links use your Google account or browser, not your VibeLink account/);
  assert.match(html, /Search &amp; YouTube only/);
  assert.match(html, /Opening the guide does not change any setting/);
  assert.equal([...html.matchAll(/<a\b[^>]*>/g)].length, 3);
});

test("Ad Topics follows the Personalization summary and two-panel layout", () => {
  const html = read(`${base}.html`), css = read(`${base}.style.css`);
  const referenceCss = read("frontend/advanced_settings/ads_preferences/personalized_ads/personalized_ads.style.css");
  assert.match(html, /<section class="ad-topics__hero"/);
  assert.ok(html.indexOf('class="ad-topics__hero"') < html.indexOf('class="ad-topics__layout"'));
  assert.equal([...html.matchAll(/class="ad-topics__card /g)].length, 2);
  for (const declaration of [
    "width: min(100%, 940px)",
    "padding: 20px clamp(16px, 2.6vw, 28px) 34px",
    "grid-template-columns: minmax(0, 1.2fr) minmax(280px, .8fr)",
    "border-radius: 18px",
  ]) {
    assert.ok(css.includes(declaration), declaration);
    assert.ok(referenceCss.includes(declaration), declaration);
  }
  assert.doesNotMatch(css, /min-height: 108px|\.ad-topics__grid/);
  assert.match(css, /\.settings-subpage-stage \.ad-topics\s*\{[^}]*box-sizing: border-box/);
});

test("interface and runtime status strings exist in both launch languages", () => {
  const language = read("frontend/themes/language_manager.script.js");
  const keys = new Set([...read(`${base}.html`).matchAll(/data-i18n(?:-aria-label)?="([^"]+)"/g)].map(m => m[1]));
  for (const mode of ["loading", "personalized", "contextual", "cached_on", "cached_off", "guest", "signed_out", "unavailable"]) {
    keys.add(`ad_topics_state_${mode}`); keys.add(`ad_topics_note_${mode}`);
  }
  keys.add("ad_topics_load_error");
  for (const key of keys) assert.equal(language.split(`"${key}":`).length - 1, 2, key);
});

test("theme and layout use shared tokens, responsive cards and reduced motion", () => {
  const css = read(`${base}.style.css`);
  for (const token of ["--nav-icon-active", "--card-bg", "--border-color", "--text-main", "--status-danger"]) assert.ok(css.includes(`var(${token}`));
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(/i);
  assert.match(css, /@media \(max-width: 760px\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.doesNotMatch(css, /\.ad-topics__card:hover[^}]*transform:/);
});
