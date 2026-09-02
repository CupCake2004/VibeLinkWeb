import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { normalizeAdPreferences, canLoadGoogleConsent } from "../../frontend/ads/adsense.policy.mjs";
import { ADSENSE_CONFIG } from "../../frontend/ads/adsense.config.mjs";
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const base = "frontend/advanced_settings/ads_preferences/data_used_for_ads/data_used_for_ads";
const script = read(`${base}.script.js`);

function harness() {
  const streams = [], authStreams = [], consentStreams = [], errors = [], elements = new Map();
  let openCalls = 0, open = async () => true;
  const node = () => ({ dataset: {}, textContent: "", disabled: false, hidden: false, attributes: {}, events: {},
    setAttribute(key, value) { this.attributes[key] = value; },
    addEventListener(type, callback) { this.events[type] = callback; },
  });
  const root = { ...node(), querySelectorAll: () => [],
    querySelector(selector) { if (selector === ".ads-data__protected") return null; if (!elements.has(selector)) elements.set(selector, node()); return elements.get(selector); },
    removeAttribute(key) { if (key === "data-ready") delete this.dataset.ready; },
  };
  const consent = {
    subscribe(next) { const stream = { next, stopped: false }; consentStreams.push(stream); next({ ready: false }); return () => { stream.stopped = true; }; },
    openChoices() { openCalls++; return open(); },
    start() { throw new Error("This page must not start the CMP automatically"); },
    destroy() { throw new Error("This page must not destroy the shared consent service"); },
  };
  const sandbox = {
    ADSENSE_CONFIG: { ...ADSENSE_CONFIG }, normalizeAdPreferences, canLoadGoogleConsent, AbortController,
    auth: { currentUser: null }, db: {},
    doc: (db, collection, uid) => ({ collection, uid }),
    onSnapshot(ref, options, next, error) { const stream = { ref, options, next, error, stopped: false }; streams.push(stream); return () => { stream.stopped = true; }; },
    onAuthStateChanged(auth, next) { const stream = { next, stopped: false }; authStreams.push(stream); return () => { stream.stopped = true; }; },
    getGoogleConsent: () => consent,
    document: { getElementById: id => id === "settings-subpage-content" ? { querySelector: () => root } : null },
    window: { location: { protocol: "https:", hostname: "vibelink3-888ba.web.app" }, LanguageProvider: { getText: key => key }, clearTimeout() {}, setTimeout() {}, addEventListener() {} },
    console: { warn() {} },
  };
  vm.runInNewContext(`${script.replace(/^import .*;$/gm, "").replaceAll("export function", "function")}\nglobalThis.page = AdsDataPage; globalThis.describeConsent = consentMode;`, sandbox);
  const page = sandbox.page;
  page.showError = key => errors.push(key);
  page.init();
  return { page, sandbox, streams, authStreams, consentStreams, errors, root, elements,
    node: selector => root.querySelector(`[data-ads-data-${selector}]`),
    configured() { sandbox.ADSENSE_CONFIG = { ...ADSENSE_CONFIG, privacyReviewed: true, consentMessagePublished: true, siteApproved: true }; page.render(); },
    setOpen: callback => { open = callback; }, openCalls: () => openCalls,
    user(user) { sandbox.auth.currentUser = user; authStreams.at(-1).next(user); },
    snapshot(stream, data, metadata = {}) { stream.next({ exists: () => data !== undefined, data: () => data, metadata: { fromCache: false, hasPendingWrites: false, ...metadata } }); },
  };
}

test("Data Used for Ads is a real routed screen with shared navigation and layout", () => {
  const html = read(`${base}.html`), css = read(`${base}.style.css`), settings = read("frontend/settings/settings.script.js");
  assert.doesNotMatch(html + css + script, /advanced-settings-placeholder|Route connected/);
  assert.match(settings, /data_used_for_ads: Object\.freeze\(\{\s*init: "initDataUsedForAds",\s*destroy: "destroyDataUsedForAds"/);
  assert.match(html, /advanced-navigation-header ads-data__header/);
  assert.match(html, /advanced-settings-tooltip__button/);
  assert.match(html, /data-settings-target="personalized_ads"/);
  assert.match(css, /box-sizing: border-box/);
  assert.match(css, /width: min\(100%, 940px\)/);
  assert.match(css, /grid-template-columns: minmax\(0, 1\.2fr\) minmax\(280px, \.8fr\)/);
  assert.equal([...html.matchAll(/class="ads-data__card /g)].length, 3);
});

test("the explanation link stays inside the drawer and right controls are separate cards", () => {
  const html = read(`${base}.html`), css = read(`${base}.style.css`);
  const details = html.match(/<details class="ads-data__protected">([\s\S]*?)<\/details>/)?.[1];
  assert.ok(details);
  assert.match(details, /class="ads-data__protected-content"/);
  assert.match(details, /class="ads-data__text-button ads-data__help"/);
  assert.equal([...html.matchAll(/class="ads-data__text-button ads-data__help"/g)].length, 1);
  assert.match(css, /\.ads-data__layout\s*\{[^}]*align-items: stretch;/);
  assert.match(css, /\.ads-data__controls\s*\{[^}]*align-content: start;/);
  assert.doesNotMatch(html, /class="ads-data__card ads-data__controls"/);
  assert.equal([...html.matchAll(/class="ads-data__card ads-data__control-section"/g)].length, 2);
  assert.match(html, /<h3 id="ads-data-controls-title" data-i18n="ads_data_preference_title">/);
  assert.doesNotMatch(html, /data-i18n="ads_data_controls_title"|<h4/);
  assert.doesNotMatch(script, /addEventListener\("(?:mouseover|mouseenter|pointerenter)"/);
});

function disclosureHarness({ reduced = false, supported = true, throws = false } = {}) {
  const events = {}, animations = [], controller = new AbortController();
  const summary = { offsetHeight: 44, attributes: {},
    setAttribute(key, value) { this.attributes[key] = value; },
    removeAttribute(key) { delete this.attributes[key]; },
    addEventListener(type, callback, options) { events[type] = { callback, options }; },
  };
  const content = { offsetHeight: 240, inert: false };
  const motion = { matches: reduced, addEventListener(type, callback) { events.motion = { callback }; } };
  const page = { offsetHeight: 700, scrollHeight: 920, style: {} };
  const details = { open: false, dataset: {}, style: {}, height: 46,
    get offsetHeight() { return this.height; }, get clientHeight() { return this.height - 2; },
    querySelector(selector) { return selector === "summary" ? summary : content; },
    closest(selector) { return selector === ".ads-data" ? page : null; },
  };
  if (supported) details.animate = (frames, options) => {
    if (throws) throw new Error("Animation unavailable");
    const animation = { frames, options, cancelled: false, cancel() { this.cancelled = true; } };
    animations.push(animation); return animation;
  };
  const sandbox = { window: { matchMedia: () => motion,
    addEventListener(type, callback) { events[type] = { callback }; },
  } };
  vm.runInNewContext(`${script.replace(/^import .*;$/gm, "").replaceAll("export function", "function")}\nglobalThis.enhance = enhanceAdsDataDisclosure;`, sandbox);
  sandbox.enhance(details, controller.signal);
  return { details, summary, content, page, animations, events, controller, motion,
    click() {
      let prevented = false;
      events.click?.callback({ preventDefault() { prevented = true; } });
      if (!prevented) details.open = !details.open;
      return prevented;
    },
  };
}

test("drawer opens and closes smoothly, restoring natural height and native accessibility", () => {
  const h = disclosureHarness();
  assert.equal(h.click(), true); assert.equal(h.details.open, true);
  assert.equal(h.summary.attributes["aria-expanded"], "true");
  const opening = h.animations[0];
  assert.equal(opening.frames[0].height, "46px"); assert.equal(opening.frames[1].height, "286px");
  assert.equal(opening.options.duration, 280); assert.equal(h.details.style.overflow, "hidden");
  opening.onfinish();
  assert.equal(h.details.open, true); assert.equal(h.details.style.height, "");
  assert.equal(h.details.style.overflow, ""); assert.equal(h.summary.attributes["aria-expanded"], undefined);
  h.details.height = 286; h.click();
  const closing = h.animations[1];
  assert.equal(closing.frames[1].height, "46px"); assert.equal(h.content.inert, true);
  assert.equal(h.summary.attributes["aria-expanded"], "false");
  assert.equal(h.page.style.minHeight, "920px");
  closing.onfinish();
  assert.equal(h.details.open, false); assert.equal(h.content.inert, false);
  assert.equal(h.details.dataset.collapsing, undefined);
});

test("returning to Ads Preferences restores its scroll position before the transition", () => {
  const settings = read("frontend/settings/settings.script.js");
  const close = settings.slice(settings.indexOf("window.closeSettingsSubpage = function"));
  const savedPosition = close.indexOf("const returnScrollTop = previousEntry.scrollTop || 0");
  const compensation = close.indexOf("currentEntry.layer.style.top = `${outgoingYOffset}px`");
  const restore = close.indexOf("drawer.scrollTop = returnScrollTop");
  const animation = close.indexOf("window.requestAnimationFrame");
  assert.ok(savedPosition >= 0 && compensation > savedPosition && restore > compensation && animation > restore);
  assert.match(close, /currentEntry\.layer\.style\.transform = "translateX\(100%\)"/);
  assert.doesNotMatch(close, /drawer\.scrollTop = previousEntry\.scrollTop/);
});

test("rapid toggles reverse from the current height and stale animation callbacks cannot win", () => {
  const h = disclosureHarness(); h.click(); const opening = h.animations[0];
  h.details.height = 128; h.click(); const closing = h.animations[1];
  assert.equal(opening.cancelled, true); assert.equal(closing.frames[0].height, "128px");
  opening.onfinish(); assert.equal(h.details.style.height, "128px");
  h.details.height = 92; h.click(); const reopened = h.animations[2];
  assert.equal(closing.cancelled, true); assert.equal(reopened.frames[0].height, "92px");
  closing.onfinish(); assert.equal(h.summary.attributes["aria-expanded"], "true");
  reopened.onfinish(); assert.equal(h.details.open, true); assert.equal(h.details.style.height, "");
});

test("reduced motion and unsupported browsers keep native click and keyboard activation", () => {
  for (const options of [{ reduced: true }, { supported: false }]) {
    const h = disclosureHarness(options);
    assert.equal(h.click(), false); assert.equal(h.details.open, true);
    assert.equal(h.click(), false); assert.equal(h.details.open, false);
    assert.equal(h.animations.length, 0);
  }
  assert.doesNotMatch(script, /addEventListener\("key(?:down|up)"/);
});

test("resize, language, reduced-motion changes and teardown never leave a clipped drawer", () => {
  for (const trigger of ["resize", "vibelink:language-changed", "motion", "abort"]) {
    const h = disclosureHarness(); h.click();
    if (trigger === "abort") h.controller.abort(); else h.events[trigger].callback();
    assert.equal(h.animations[0].cancelled, true); assert.equal(h.details.open, true);
    assert.equal(h.details.style.height, ""); assert.equal(h.details.style.overflow, "");
    assert.equal(h.content.inert, false); assert.equal(h.summary.attributes["aria-expanded"], undefined);
    assert.equal(h.events.click.options.signal, h.controller.signal);
  }
  const h = disclosureHarness(); h.click(); h.animations[0].onfinish();
  h.click(); h.controller.abort();
  assert.equal(h.details.open, false); assert.equal(h.details.dataset.collapsing, undefined);
});

test("animation errors fall back to the requested state without blocking the disclosure", () => {
  const h = disclosureHarness({ throws: true }); h.click();
  assert.equal(h.details.open, true); assert.equal(h.details.style.height, "");
  h.click(); assert.equal(h.details.open, false); assert.equal(h.content.inert, false);
});

test("initialization stays passive and correctly displays the closed release gates", () => {
  const h = harness();
  assert.equal(h.openCalls(), 0); assert.equal(h.streams.length, 0);
  assert.equal(h.node("release-title").textContent, "ads_data_release_paused");
  assert.equal(h.node("consent").textContent, "ads_data_consent_not_configured");
  assert.equal(h.node("manage-consent").disabled, true);
  assert.equal(h.node("personalization").disabled, true);
  assert.doesNotMatch(script, /\.start\(|createAdSlot|adsbygoogle|fetch\(|localStorage|sessionStorage|setDoc|updateDoc|runTransaction|signOut|signIn|location\.(?:href|assign|replace)/);
  h.page.init(); assert.equal(h.authStreams.length, 1); assert.equal(h.consentStreams.length, 1);
});

test("only the signed-in user's existing preference is read and stays in sync", () => {
  const h = harness(); h.user({ uid: "a", isAnonymous: false });
  assert.equal(h.streams[0].ref.collection, "user_ad_preferences");
  assert.equal(h.streams[0].ref.uid, "a"); assert.equal(h.node("personalization").disabled, false);
  h.snapshot(h.streams[0], { personalizationEnabled: true });
  assert.equal(h.page.mode, "personalized"); assert.equal(h.node("preference").dataset.mode, "personalized");
  assert.equal(h.node("consent").textContent, "ads_data_consent_not_configured");
  assert.equal(h.node("release-title").textContent, "ads_data_release_paused");
  h.snapshot(h.streams[0], { personalizationEnabled: false }); assert.equal(h.page.mode, "contextual");
  h.snapshot(h.streams[0], undefined); assert.equal(h.page.mode, "contextual");
});

test("cached and pending preference writes are explicitly unconfirmed", () => {
  const h = harness(); h.user({ uid: "a" });
  h.snapshot(h.streams[0], undefined, { fromCache: true }); assert.equal(h.page.mode, "loading");
  h.snapshot(h.streams[0], { personalizationEnabled: true }, { fromCache: true }); assert.equal(h.page.mode, "unconfirmed_on");
  h.snapshot(h.streams[0], { personalizationEnabled: false }, { hasPendingWrites: true }); assert.equal(h.page.mode, "unconfirmed_off");
  h.snapshot(h.streams[0], { personalizationEnabled: false }); assert.equal(h.page.mode, "contextual");
});

test("guest, signed-out and account-switch states never reuse another account's choice", () => {
  const h = harness(); h.user({ uid: "a" }); const old = h.streams[0];
  h.snapshot(old, { personalizationEnabled: true }); h.user({ uid: "b" });
  assert.equal(old.stopped, true); assert.equal(h.page.mode, "loading");
  h.snapshot(old, { personalizationEnabled: true }); old.error({ code: "late" });
  assert.equal(h.page.mode, "loading"); assert.equal(h.errors.length, 0);
  h.user({ uid: "guest", isAnonymous: true }); assert.equal(h.page.mode, "guest");
  h.user(null); assert.equal(h.page.mode, "signed_out");
  assert.equal(h.streams.length, 2); assert.equal(h.node("personalization").disabled, true);
});

test("read failures give retry and a toast, not a redirect or an invented saved state", () => {
  const h = harness(); h.user({ uid: "a" }); h.streams[0].error({ code: "unavailable" });
  assert.equal(h.page.mode, "unavailable"); assert.equal(h.node("retry").hidden, false);
  assert.deepEqual(h.errors, ["ads_data_load_error"]);
  h.node("retry").events.click(); h.snapshot(h.streams[1], { personalizationEnabled: true });
  assert.equal(h.page.mode, "personalized"); assert.equal(h.node("retry").hidden, true);
});

test("consent status remains independent from the account's personalization preference", () => {
  const h = harness(); h.configured(); h.user({ uid: "a" }); h.snapshot(h.streams[0], { personalizationEnabled: true });
  assert.equal(h.node("release-title").textContent, "ads_data_release_conditional");
  for (const [state, mode] of [
    [{ ready: false }, "unknown"],
    [{ ready: true, adsAllowed: false, personalizedAllowed: true }, "declined"],
    [{ ready: true, adsAllowed: true, personalizedAllowed: false }, "non_personalized_only"],
    [{ ready: true, adsAllowed: true, personalizedAllowed: true }, "personalized_allowed"],
    [{ ready: false, reason: "unsupported-region" }, "unsupported"],
    [{ ready: false, reason: "unavailable" }, "unavailable"],
  ]) {
    h.consentStreams[0].next(state);
    assert.equal(h.node("consent").dataset.mode, mode); assert.equal(h.page.mode, "personalized");
  }
  assert.equal(h.openCalls(), 0);
});

test("consent is opened only by action, blocked before configuration, and protected from double click", async () => {
  const h = harness(); await h.page.openConsent(); assert.equal(h.openCalls(), 0);
  h.configured(); let complete; h.setOpen(() => new Promise(resolve => { complete = resolve; }));
  const pending = h.page.openConsent();
  assert.equal(h.openCalls(), 1); assert.equal(h.node("manage-consent").disabled, true);
  assert.equal(h.node("manage-consent").attributes["aria-busy"], "true");
  await h.page.openConsent(); assert.equal(h.openCalls(), 1);
  complete(true); await pending;
  assert.equal(h.node("manage-consent").disabled, false); assert.equal(h.errors.length, 0);
});

test("failed consent opening reports an error without granting consent", async () => {
  const h = harness(); h.configured(); h.setOpen(async () => false); await h.page.openConsent();
  assert.deepEqual(h.errors, ["ads_data_consent_error"]);
  assert.equal(h.node("consent").dataset.mode, "unknown");
  h.setOpen(async () => { throw new Error("unavailable"); }); await h.page.openConsent();
  assert.equal(h.errors.length, 2); assert.equal(h.page.openingConsent, false);
});

test("cleanup detaches views, preserves the shared consent client, and ignores late responses", async () => {
  const h = harness(); h.configured(); h.user({ uid: "a" });
  let complete; h.setOpen(() => new Promise(resolve => { complete = resolve; }));
  const pending = h.page.openConsent(); const signal = h.page.events.signal;
  h.page.destroy(); complete(false); await pending;
  h.authStreams[0].next({ uid: "late" }); h.snapshot(h.streams[0], { personalizationEnabled: true });
  h.consentStreams[0].next({ ready: true, adsAllowed: true, personalizedAllowed: true });
  assert.equal(h.page.root, null); assert.equal(h.page.mode, "loading"); assert.equal(h.errors.length, 0);
  assert.ok(signal.aborted && h.authStreams[0].stopped && h.streams[0].stopped && h.consentStreams[0].stopped);
});

test("data descriptions match the adapter: no imaginary per-data switches or private-data upload", () => {
  const html = read(`${base}.html`), adapter = read("frontend/ads/adsense.slot.mjs");
  assert.doesNotMatch(html, /role="switch"|type="checkbox"|data-preference-key/);
  assert.match(html, /does not add these to Google's ad request/);
  assert.match(html, /Google may still process its URL and visible content/);
  assert.match(html, /href="https:\/\/policies.google.com\/technologies\/partner-sites" target="_blank" rel="noopener noreferrer"/);
  assert.deepEqual([...adapter.matchAll(/unit\.dataset\.(\w+)\s*=/g)].map(m => m[1]), ["adClient", "adSlot"]);
  assert.match(adapter, /ads\.push\(\{\}\)/);
});

test("all static and dynamic text is translated, with global themes and responsive layout", () => {
  const language = read("frontend/themes/language_manager.script.js"), css = read(`${base}.style.css`);
  const keys = new Set([...read(`${base}.html`).matchAll(/data-i18n(?:-aria-label)?="([^"]+)"/g)].map(m => m[1]));
  for (const mode of ["loading", "personalized", "contextual", "unconfirmed_on", "unconfirmed_off", "guest", "signed_out", "unavailable"]) {
    keys.add(`ads_data_choice_${mode}`); keys.add(`ads_data_note_${mode}`);
  }
  for (const mode of ["not_configured", "unknown", "declined", "personalized_allowed", "non_personalized_only", "unsupported", "unavailable"]) {
    keys.add(`ads_data_consent_${mode}`); keys.add(`ads_data_consent_${mode}_note`);
  }
  for (const mode of ["paused", "conditional"]) { keys.add(`ads_data_release_${mode}`); keys.add(`ads_data_release_${mode}_note`); }
  keys.add("ads_data_load_error"); keys.add("ads_data_consent_error");
  for (const key of keys) assert.equal(language.split(`"${key}":`).length - 1, 2, key);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(/i);
  for (const token of ["--nav-icon-active", "--card-bg", "--border-color", "--text-main", "--status-danger"]) assert.ok(css.includes(`var(${token}`));
  assert.match(css, /@media \(max-width: 760px\)/); assert.match(css, /prefers-reduced-motion/);
  assert.doesNotMatch(css, /\.ads-data__card:hover[^}]*transform:/);
});
