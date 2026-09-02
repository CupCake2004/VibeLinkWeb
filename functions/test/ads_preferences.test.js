"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const projectRoot = path.resolve(__dirname, "..", "..");

function read(relativePath) {
  return fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
}

test("ad personalization is a real settings module instead of a placeholder", () => {
  const html = read("frontend/advanced_settings/ads_preferences/personalized_ads/personalized_ads.html");
  const script = read("frontend/advanced_settings/ads_preferences/personalized_ads/personalized_ads.script.js");
  const settings = read("frontend/settings/settings.script.js");

  assert.doesNotMatch(html, /advanced-settings-placeholder|Route connected/);
  assert.doesNotMatch(html, /personalized-ads__sync|personalized-ads__privacy-note/);
  assert.doesNotMatch(script, /advanced_settings_placeholder/);
  assert.doesNotMatch(script, /setSyncState/);
  assert.match(script, /window\.initPersonalizedAds = initPersonalizedAds/);
  assert.match(settings, /personalized_ads: Object\.freeze\(\{[\s\S]*init: "initPersonalizedAds"[\s\S]*destroy: "destroyPersonalizedAds"/);
});

test("ad personalization is account-synchronized with a contextual privacy default", () => {
  const script = read("frontend/advanced_settings/ads_preferences/personalized_ads/personalized_ads.script.js");

  assert.match(script, /const COLLECTION = "user_ad_preferences"/);
  assert.match(script, /personalizationEnabled: false/);
  assert.match(script, /onSnapshot\(/);
  assert.match(script, /personalizationChoiceUpdatedAt: serverTimestamp\(\)/);
  assert.doesNotMatch(script, /mock|demoAdvertiser|fakeAdvertiser/i);
});

test("Firestore rules validate every ad-personalization field and consent timestamp", () => {
  const rules = read("firestore.rules");
  const section = rules.slice(rules.indexOf("match /user_ad_preferences/{userId}"));

  assert.match(section, /hasValidAdPreferences/);
  assert.match(section, /personalizationEnabled is bool/);
  assert.match(section, /useVibeLinkActivity is bool/);
  assert.match(section, /useCrossDeviceActivity is bool/);
  assert.match(section, /personalizationPolicyVersion == 1/);
  assert.match(section, /personalizationChoiceUpdatedAt == request\.time/);
  assert.match(section, /affectedKeys\(\)\.hasOnly/);
});

test("permanent account deletion includes advertising preferences", () => {
  const deletion = read("functions/account_deletion.functions.js");
  assert.match(deletion, /"user_ad_preferences"/);
});

test("every ad-personalization interface key has English and Romanian translations", () => {
  const html = read("frontend/advanced_settings/ads_preferences/personalized_ads/personalized_ads.html");
  const language = read("frontend/themes/language_manager.script.js");
  const keys = new Set(
    Array.from(html.matchAll(/data-i18n(?:-aria-label)?="([^"]+)"/g), (match) => match[1]),
  );

  keys.forEach((key) => {
    const occurrences = language.split(`"${key}"`).length - 1;
    assert.ok(occurrences >= 2, `${key} must exist in English and Romanian`);
  });
});

test("the page uses global theme surfaces and responsive layout", () => {
  const style = read("frontend/advanced_settings/ads_preferences/personalized_ads/personalized_ads.style.css");

  assert.match(style, /--adp-accent: var\(--nav-icon-active\)/);
  assert.match(style, /--adp-surface: var\(--card-bg\)/);
  assert.match(style, /@media \(max-width: 760px\)/);
  assert.match(style, /prefers-reduced-motion/);
});

test("ad-preference toasts use success and error theme colors", () => {
  const style = read("frontend/advanced_settings/ads_preferences/personalized_ads/personalized_ads.style.css");
  const script = read("frontend/advanced_settings/ads_preferences/personalized_ads/personalized_ads.script.js");

  for (const [type, token] of [["success", "status-safe"], ["error", "status-danger"]]) {
    const toastSelector = `.personalized-ads__toast[data-type="${type}"]`;
    const iconSelector = `${toastSelector} .personalized-ads__toast-icon`;
    const toastRule = style.slice(style.indexOf(`${toastSelector} {`)).split("}")[0];
    const iconRule = style.slice(style.indexOf(`${iconSelector} {`)).split("}")[0];
    assert.ok(toastRule.includes(`border-color: var(--${token})`));
    assert.ok(iconRule.includes(`color: var(--${token})`));
    assert.ok(iconRule.includes(`color-mix(in srgb, var(--${token})`));
  }
  assert.match(script, /toast\.dataset\.type = type/);
  assert.match(script, /fa-solid fa-circle-check/);
  assert.match(script, /fa-solid fa-circle-exclamation/);
});
