import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";
import { normalizeAdPreferences } from "../../frontend/ads/adsense.policy.mjs";
import { ADSENSE_CONFIG } from "../../frontend/ads/adsense.config.mjs";

const path = new URL("../../frontend/advanced_settings/ads_preferences/personalized_ads/personalized_ads.script.js", import.meta.url);
const source = readFileSync(path, "utf8").replace(/^import[\s\S]*?;\r?$/gm, "").replaceAll("export function", "function");

function harness() {
  const writes = [], toasts = [], caches = [], events = [];
  let observer;
  let data;
  let get = async () => ({ exists: () => data !== undefined, data: () => data });
  const auth = { currentUser: { uid: "account-a" } };
  const sandbox = {
    auth, db: {}, normalizeAdPreferences, ADSENSE_CONFIG,
    doc: (db, collection, uid) => ({ collection, uid }),
    serverTimestamp: () => "server-time",
    onSnapshot(ref, options, cb) { observer = cb; return () => {}; },
    async runTransaction(db, callback) {
      return callback({ get: (...args) => get(...args),
        set: (ref, payload) => writes.push({ type: "set", ref, payload }),
        update: (ref, payload) => writes.push({ type: "update", ref, payload }) });
    },
    window: { dispatchEvent: (event) => events.push(event) },
    localStorage: { getItem: () => null },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    console: { error() {}, warn() {} },
  };
  vm.runInNewContext(`${source}\nglobalThis.testPage = PersonalizedAdsPage;`, sandbox);
  const page = sandbox.testPage;
  page.currentUser = auth.currentUser;
  page.cloudReady = true;
  page.renderControls = () => {};
  page.showToast = (...args) => toasts.push(args);
  page.writeCache = (uid) => caches.push(uid);
  return { page, auth, writes, toasts, caches, events,
    setData(value) { data = value; },
    setGet(callback) { get = callback; },
    snapshot(fromCache, value) { observer({ metadata: { fromCache }, exists: () => value !== undefined, data: () => value }); },
  };
}

test("opening preferences never creates a database document or grants from cache", () => {
  const h = harness(); h.page.subscribeToPreferences(h.auth.currentUser);
  h.snapshot(true, { personalizationEnabled: true });
  assert.equal(h.page.state.personalizationEnabled, true);
  assert.equal(h.page.cloudReady, false);
  h.snapshot(false, undefined);
  assert.equal(h.page.state.personalizationEnabled, false);
  assert.equal(h.page.cloudReady, true);
  assert.equal(h.writes.length, 0);
});

test("an explicit first choice creates all rule-required fields with data-sharing defaults off", async () => {
  const h = harness();
  await h.page.updatePreference("personalizationEnabled");
  assert.equal(h.writes.length, 1);
  const { payload, ref, type } = h.writes[0];
  assert.equal(type, "set"); assert.equal(ref.uid, "account-a");
  assert.equal(payload.personalizationEnabled, true);
  assert.equal(payload.useVibeLinkActivity, false);
  assert.equal(payload.useCrossDeviceActivity, false);
  for (const field of ["createdAt", "updatedAt", "personalizationChoiceUpdatedAt"]) assert.equal(payload[field], "server-time");
  assert.equal(payload.schemaVersion, 1);
  assert.equal(payload.personalizationPolicyVersion, 1);
  assert.equal(h.toasts[0][0], "success");
  assert.equal(h.events[0].type, "vibelink:ad-preferences-changed");
});

test("concurrent tab already saved same choice: don't write an invalid duplicate timestamp", async () => {
  const h = harness(); h.setData({ personalizationEnabled: true, useVibeLinkActivity: true });
  await h.page.updatePreference("personalizationEnabled");
  assert.equal(h.writes.length, 0);
  assert.equal(h.page.state.personalizationEnabled, true);
  assert.equal(h.page.state.useVibeLinkActivity, true); // Preserve existing user choices without using them for Google.
});

test("existing documents update only the choice and required timestamps", async () => {
  const h = harness(); h.setData({ personalizationEnabled: false });
  await h.page.updatePreference("personalizationEnabled");
  assert.equal(h.writes[0].type, "update");
  assert.deepEqual(Object.keys(h.writes[0].payload).sort(), ["personalizationChoiceUpdatedAt", "personalizationEnabled", "updatedAt"]);
});

test("failed save rolls back and gives error toast, without navigation", async () => {
  const h = harness(); h.setGet(async () => { throw new Error("permission-denied"); });
  await h.page.updatePreference("personalizationEnabled");
  assert.equal(h.page.state.personalizationEnabled, false);
  assert.equal(h.page.isSaving, false);
  assert.equal(h.toasts[0][0], "error");
  assert.equal(h.events.length, 0);
});

test("account changes during a transaction cannot save or toast into the new account", async () => {
  const h = harness(); let resolve;
  h.setGet(() => new Promise((done) => { resolve = done; }));
  const pending = h.page.updatePreference("personalizationEnabled");
  h.auth.currentUser = { uid: "account-b" };
  h.page.currentUser = h.auth.currentUser;
  h.page.syncRevision++;
  resolve({ exists: () => false, data: () => undefined });
  await pending;
  assert.equal(h.writes.length, 0);
  assert.equal(h.toasts.length, 0);
  assert.equal(h.caches.length, 0);
});

test("unimplemented activity controls cannot mutate preferences", async () => {
  const h = harness();
  await h.page.updatePreference("useCrossDeviceActivity");
  await h.page.updatePreference("useVibeLinkActivity");
  assert.equal(h.writes.length, 0);
});

test("not configured consent control is informative and does not call Google", async () => {
  const h = harness();
  await h.page.openConsentChoices();
  assert.deepEqual(h.toasts[0], ["info", "ads_consent_title", "ads_consent_not_configured"]);
});
