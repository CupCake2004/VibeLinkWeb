import assert from "node:assert/strict";
import test from "node:test";
import { ADSENSE_CONFIG } from "../../frontend/ads/adsense.config.mjs";
import { normalizeAdPreferences, evaluateTcfConsent, evaluateAdRequest } from "../../frontend/ads/adsense.policy.mjs";
import { createGoogleConsent } from "../../frontend/ads/google_consent.runtime.mjs";
import { createAdSlot } from "../../frontend/ads/adsense.slot.mjs";

// Synthetic IDs/consent exist only in tests. No Google or Firebase requests are made.
const config = { ...ADSENSE_CONFIG, siteApproved: true, privacyReviewed: true,
  consentMessagePublished: true, autoAdsDisabled: true,
  slots: { feed: "1234567890" }, contentPaths: ["/community/feed.html"] };
const location = { hostname: "vibelink3-888ba.web.app", protocol: "https:", pathname: "/community/feed.html" };
const tc = () => ({ cmpStatus: "loaded", gdprApplies: true, eventStatus: "useractioncomplete", tcString: "synthetic-test-only",
  listenerId: 9, vendor: { consents: { 755: true }, legitimateInterests: {} },
  purpose: { consents: Object.fromEntries([1, 2, 3, 4, 7, 9, 10].map((id) => [id, true])), legitimateInterests: {} } });
const context = () => ({ location, uid: "test-account", isAnonymous: false, isAdult: true, accountActive: true,
  preferencesReady: true, billingReady: true, adFree: false, preferences: { personalizationEnabled: true },
  surface: "content-feed", reviewedContent: true, postCount: 10, consent: evaluateTcfConsent(tc()) });

test("shipped configuration never authorizes advertising, even with consent", () => {
  assert.equal(evaluateAdRequest(ADSENSE_CONFIG, context()).allowed, false);
  assert.equal(ADSENSE_CONFIG.siteApproved, false);
  assert.equal(ADSENSE_CONFIG.privacyReviewed, false);
  assert.equal(ADSENSE_CONFIG.consentMessagePublished, false);
  assert.deepEqual(ADSENSE_CONFIG.contentPaths, ["/community/community.html"]);
});

test("owner-supplied display unit is configured without enabling live delivery", () => {
  assert.equal(ADSENSE_CONFIG.publisherId, "ca-pub-6708708145167938");
  assert.equal(ADSENSE_CONFIG.slots.feed, "2056991114");
  assert.equal(ADSENSE_CONFIG.autoAdsDisabled, true);
  // Even a future approval alone cannot bypass privacy/CMP or content review.
  assert.equal(evaluateAdRequest({ ...ADSENSE_CONFIG, siteApproved: true }, context()).allowed, false);
  assert.equal(evaluateAdRequest({ ...ADSENSE_CONFIG, siteApproved: true,
    privacyReviewed: true, consentMessagePublished: true }, context()).reason, "ineligible-document");
});

test("malformed preferences never become affirmative consent", () => {
  for (const input of [null, undefined, {}, { personalizationEnabled: "true" }, { personalizationEnabled: 1 }]) {
    assert.deepEqual(normalizeAdPreferences(input), {
      personalizationEnabled: false, useVibeLinkActivity: false, useCrossDeviceActivity: false,
    });
  }
});

test("TCF readiness is not consent, and unsupported regions fail closed", () => {
  for (const input of [null, {}, { ...tc(), cmpStatus: "loading" }, { ...tc(), eventStatus: "cmpuishown" },
    { ...tc(), gdprApplies: false }, { ...tc(), gdprApplies: undefined }, { ...tc(), tcString: "" }]) {
    assert.equal(evaluateTcfConsent(input).adsAllowed, false);
  }
  assert.equal(evaluateTcfConsent(tc(), false).adsAllowed, false);
});

test("Google vendor, purposes and publisher restrictions are respected", () => {
  const input = tc();
  assert.equal(evaluateTcfConsent(input).personalizedAllowed, true);
  input.purpose.consents[3] = false;
  assert.equal(evaluateTcfConsent(input).adsAllowed, true);
  assert.equal(evaluateTcfConsent(input).personalizedAllowed, false);
  input.purpose.consents[1] = false;
  assert.equal(evaluateTcfConsent(input).adsAllowed, false);
  const restricted = tc();
  restricted.publisher = { restrictions: { 2: { 755: 0 } } };
  assert.equal(evaluateTcfConsent(restricted).adsAllowed, false);
  restricted.publisher.restrictions[2][755] = 2;
  assert.equal(evaluateTcfConsent(restricted).adsAllowed, false);
  restricted.vendor.legitimateInterests[755] = true;
  restricted.purpose.legitimateInterests[2] = true;
  assert.equal(evaluateTcfConsent(restricted).adsAllowed, true);
  restricted.publisher.restrictions[1] = { 755: 2 };
  assert.equal(evaluateTcfConsent(restricted).adsAllowed, false);
  const noVendor = tc();
  noVendor.vendor.consents[755] = false;
  assert.equal(evaluateTcfConsent(noVendor).adsAllowed, false);
});

test("both account preference and TCF are required for personalized delivery", () => {
  assert.equal(evaluateAdRequest(config, context()).mode, "personalized");
  assert.equal(evaluateAdRequest(config, { ...context(), preferences: {} }).mode, "non-personalized");
  assert.equal(evaluateAdRequest(config, { ...context(), consent: { ready: true, adsAllowed: true, personalizedAllowed: false } }).mode, "non-personalized");
  assert.equal(evaluateAdRequest(config, { ...context(), consent: { ready: true, adsAllowed: false } }).allowed, false);
});

test("unknown accounts, minors, inactive accounts, cache and thin content cannot request ads", () => {
  for (const change of [{ uid: null }, { isAnonymous: true }, { isAnonymous: undefined }, { isAdult: false },
    { isAdult: undefined }, { accountActive: false }, { preferencesReady: false },
    { reviewedContent: false }, { postCount: 0 }, { postCount: NaN }, { surface: "dropdown" }]) {
    assert.equal(evaluateAdRequest(config, { ...context(), ...change }).allowed, false, JSON.stringify(change));
  }
});

test("explicit document allowlist never permits app shell, authentication or settings", () => {
  for (const pathname of ["/app/app.html", "/login/index.html", "/settings/settings.html", "/home/home.html",
    "/advanced_settings/ads_preferences/x.html", "/account_recovery/index.html", "/privacy_policy/x.html", "/login"]) {
    assert.equal(evaluateAdRequest({ ...config, contentPaths: [pathname] }, { ...context(), location: { ...location, pathname } }).allowed, false);
  }
  for (const change of [{ siteApproved: "true" }, { autoAdsDisabled: false }, { privacyReviewed: false },
    { slots: { feed: "" } }, { slots: { feed: "not-an-id" } }, { minPosts: undefined }, { contentPaths: [] }]) {
    assert.equal(evaluateAdRequest({ ...config, ...change }, context()).allowed, false);
  }
  assert.equal(evaluateAdRequest(config, { ...context(), location: { ...location, protocol: "http:" } }).allowed, false);
  assert.equal(evaluateAdRequest(config, { ...context(), location: { ...location, hostname: "example.test" } }).allowed, false);
});

function environment() {
  const timers = new Map();
  const scripts = [];
  let id = 0;
  let tcfListener;
  const removed = [];
  const win = {
    location,
    setTimeout(fn) { timers.set(++id, fn); return id; },
    clearTimeout(key) { timers.delete(key); },
    __tcfapi(command, version, cb, listenerId) {
      assert.equal(version, 2);
      if (command === "addEventListener") tcfListener = cb;
      if (command === "removeEventListener") removed.push(listenerId);
    },
  };
  const doc = { head: { appendChild(script) { scripts.push(script); } },
    getElementById: (id) => scripts.find((script) => script.id === id), createElement: () => ({}) };
  return { win, doc, scripts, removed, timers,
    captureListener: () => tcfListener,
    consent(data, success = true) { tcfListener(data, success); },
    expire() { [...timers.values()].forEach((fn) => fn()); },
    apiReady() { win.googlefc.callbackQueue.forEach((item) => item.CONSENT_API_READY?.()); } };
}

test("disabled configuration does not insert any Google script", async () => {
  const env = environment();
  const consent = createGoogleConsent({ ...env, config: ADSENSE_CONFIG });
  assert.equal(await consent.start(), false);
  assert.equal(await consent.openChoices(), false);
  assert.equal(env.scripts.length, 0);
  consent.destroy();
});

test("Google tag is inserted once, paused before load; API readiness alone never grants consent", async () => {
  const env = environment();
  const consent = createGoogleConsent({ ...env, config });
  const first = consent.start();
  assert.equal(consent.start(), first);
  assert.equal(env.scripts.length, 1);
  assert.equal(env.win.adsbygoogle.pauseAdRequests, 1);
  env.scripts[0].onload();
  assert.equal(await first, true);
  env.apiReady();
  assert.equal(consent.getState().adsAllowed, false);
  env.consent(tc());
  assert.equal(consent.getState().personalizedAllowed, true);
  assert.equal(env.win.adsbygoogle.length, 0);
  consent.destroy();
  assert.deepEqual(env.removed, [9]);
});

test("network failure/timeout leaves requests paused and late load cannot reopen them", async () => {
  for (const mode of ["timeout", "error"]) {
    const env = environment();
    const consent = createGoogleConsent({ ...env, config });
    const result = consent.start();
    if (mode === "timeout") env.expire(); else env.scripts[0].onerror();
    assert.equal(await result, false);
    env.scripts[0].onload();
    assert.equal(consent.getState().adsAllowed, false);
    assert.equal(env.win.adsbygoogle.pauseAdRequests, 1);
    assert.equal(await consent.start(), false);
    consent.destroy();
  }
});

test("revocation pauses first, opens only through Google callback and has a bounded wait", async () => {
  const env = environment();
  const consent = createGoogleConsent({ ...env, config });
  const start = consent.start(); env.scripts[0].onload(); await start;
  env.consent(tc());
  let shown = 0;
  env.win.googlefc.showRevocationMessage = () => shown++;
  const opened = consent.openChoices();
  assert.equal(env.win.adsbygoogle.pauseAdRequests, 1);
  assert.equal(consent.getState().adsAllowed, false);
  await Promise.resolve();
  env.apiReady();
  assert.equal(await opened, true);
  assert.equal(shown, 1);
  const blocked = consent.openChoices();
  await Promise.resolve(); env.expire();
  assert.equal(await blocked, false);
  env.apiReady(); assert.equal(shown, 1);
  consent.destroy();
});

test("destroy cancels a pending consent load and detaches late TCF listeners", async () => {
  const env = environment();
  const consent = createGoogleConsent({ ...env, config });
  const result = consent.start();
  env.apiReady();
  consent.destroy();
  assert.equal(await result, false);
  env.consent(tc());
  assert.equal(consent.getState().adsAllowed, false);
  assert.deepEqual(env.removed, [9]);
  assert.equal(env.timers.size, 0);
});

test("restoring a history page invalidates old consent and reads the current CMP decision", async () => {
  const env = environment();
  const consent = createGoogleConsent({ ...env, config });
  const loaded = consent.start(); env.scripts[0].onload(); await loaded;
  env.consent(tc()); assert.equal(consent.getState().adsAllowed, true);
  const refreshed = consent.refresh();
  assert.equal(consent.getState().adsAllowed, false);
  assert.equal(env.win.adsbygoogle.pauseAdRequests, 1);
  assert.equal(await refreshed, true);
  assert.equal(env.scripts.length, 1);
  const refused = tc(); refused.purpose.consents[1] = false;
  env.consent(refused);
  assert.equal(consent.getState().adsAllowed, false);
  consent.destroy();
});

test("a late TCF callback cannot replace the active listener after a history restore", async () => {
  const env = environment();
  const consent = createGoogleConsent({ ...env, config });
  const loaded = consent.start(); env.scripts[0].onload(); await loaded;
  env.consent(tc()); const oldListener = env.captureListener();
  await consent.refresh();
  env.consent({ ...tc(), listenerId: 10 });
  oldListener(tc(), true);
  consent.destroy();
  assert.equal(env.removed.at(-1), 10);
});

function placement() {
  class Element {
    children = []; dataset = {}; style = {}; isConnected = true; hidden = true;
    classList = { add() {} };
    closest() { return this.inPopup ? {} : null; }
    getBoundingClientRect() { return { width: 400 }; }
    appendChild(child) { this.children.push(child); }
    replaceChildren() { this.children = []; }
    remove() {}
  }
  let intersect;
  let listener;
  let state = evaluateTcfConsent(null);
  let starts = 0;
  const account = context();
  const container = new Element();
  const win = { location, adsbygoogle: [],
    IntersectionObserver: class { constructor(cb) { intersect = cb; } observe() {} disconnect() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
  };
  const doc = { createElement: () => new Element(), documentElement: { lang: "en" } };
  const consent = {
    start() { starts++; return Promise.resolve(true); },
    pause() { win.adsbygoogle.pauseAdRequests = 1; },
    getState: () => state,
    subscribe(cb) { listener = cb; cb(); return () => { listener = null; }; },
  };
  return { container, win, doc, consent, getContext: () => account, account,
    starts: () => starts,
    allow() { state = evaluateTcfConsent(tc()); listener?.(); },
    deny() { state = evaluateTcfConsent(null); listener?.(); },
    visible() { intersect([{ isIntersecting: true }]); },
  };
}
const tick = async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); };

test("placement requests consent without deadlock, and requests exactly one visible ad", async () => {
  const env = placement();
  const slot = createAdSlot({ ...env, config });
  await tick();
  assert.equal(env.starts(), 1);
  assert.equal(env.container.hidden, true);
  env.visible(); await tick();
  assert.equal(env.win.adsbygoogle.length, 0);
  env.allow(); await tick();
  assert.equal(env.container.hidden, false);
  assert.equal(env.win.adsbygoogle.length, 1);
  assert.equal(env.win.adsbygoogle.requestNonPersonalizedAds, 0);
  assert.equal(env.container.children[1].dataset.adSlot, "1234567890");
  env.visible(); slot.refreshEligibility(); await tick();
  assert.equal(env.win.adsbygoogle.length, 1);
  env.deny();
  assert.equal(env.container.hidden, true);
  assert.equal(env.container.children.length, 0);
  assert.equal(env.win.adsbygoogle.pauseAdRequests, 1);
  env.allow(); await tick();
  assert.equal(env.win.adsbygoogle.length, 1);
  slot.destroy();
});

test("missing configuration or popup placement never downloads Google or reserves blank ad space", async () => {
  for (const inPopup of [false, true]) {
    const env = placement(); env.container.inPopup = inPopup;
    const slot = createAdSlot({ ...env, config: inPopup ? config : ADSENSE_CONFIG });
    env.allow(); env.visible(); await tick();
    assert.equal(env.starts(), 0);
    assert.equal(env.container.hidden, true);
    assert.equal(env.win.adsbygoogle.length, 0);
    slot.destroy();
  }
});

test("account preference off requests NPA; account change removes the unit without refresh", async () => {
  const env = placement(); env.account.preferences.personalizationEnabled = false;
  const slot = createAdSlot({ ...env, config });
  env.allow(); env.visible(); await tick();
  assert.equal(env.win.adsbygoogle.requestNonPersonalizedAds, 1);
  env.account.uid = "different-account";
  slot.refreshEligibility(); await tick();
  assert.equal(env.container.hidden, true);
  assert.equal(env.win.adsbygoogle.length, 1);
  slot.destroy();
});
