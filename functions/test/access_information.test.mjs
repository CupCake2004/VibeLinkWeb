import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const base = "frontend/advanced_settings/information_permissions/access_information/access_information";
const html = read(`${base}.html`);
const css = read(`${base}.style.css`);
const script = read(`${base}.script.js`);
const backend = read("functions/access_information.functions.js");
const index = read("functions/index.js");
const settings = read("frontend/settings/settings.script.js");
const language = read("frontend/themes/language_manager.script.js");

test("Access Your Information is a real advanced-settings screen", () => {
  assert.doesNotMatch(html + css + script, /advanced-settings-placeholder|Route connected/);
  assert.match(html, /advanced-navigation-header access-information__header/);
  assert.match(html, /advanced-settings-tooltip__button/);
  assert.equal([...html.matchAll(/data-access-category="/g)].length, 6);
  assert.match(settings, /access_information: Object\.freeze\(\{\s*init: "initAccessInformation",\s*destroy: "destroyAccessInformation"/);
  assert.match(script, /window\.initAccessInformation = initAccessInformation/);
});

test("the dashboard is stable, balanced and responsive", () => {
  assert.match(css, /width: min\(100%, 1040px\)/);
  assert.match(css, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /grid-auto-rows: 1fr/);
  assert.match(css, /min-height: 148px/);
  assert.match(css, /category--preferences\s*\{\s*--category-accent:\s*var\(--status-warn\)/);
  assert.match(css, /category--support\s*\{\s*--category-accent:\s*var\(--status-danger\)/);
  assert.match(css, /@media \(max-width: 760px\)/);
  assert.match(css, /@media \(max-width: 560px\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(/i);
  for (const token of ["--nav-icon-active", "--card-bg", "--border-color", "--text-main", "--text-color-subtitle"]) {
    assert.ok(css.includes(`var(${token}`), token);
  }
});

test("categories and linked settings keep contextual slide navigation", () => {
  assert.match(html, /data-access-information-viewport/);
  assert.match(css, /\.access-information__viewport\.is-detail \.access-information__overview\s*\{[^}]*translateX\(-100%\)/s);
  assert.match(css, /\.access-information__viewport\.is-detail \.access-information__detail\s*\{[^}]*translateX\(0\)/s);
  assert.match(script, /VIEW_TRANSITION_MS = 420/);
  assert.match(script, /viewport\.classList\.add\("is-detail"\)/);
  assert.match(script, /viewport\.classList\.remove\("is-detail"\)/);
  assert.match(script, /syncHeaderBackNavigation\(true\)/);
  assert.match(script, /delete backButton\.dataset\.settingsBack/);
  assert.match(script, /backButton\.dataset\.accessInformationDetailBack = ""/);
  assert.match(script, /syncHeaderBackNavigation\(false\)/);
  assert.match(settings, /function prepareSettingsSubpageBackNavigation\(layer\)/);
  assert.match(settings, /backButton\.dataset\.settingsBack = ""/);
  assert.match(settings, /header\.classList\.add\("advanced-navigation-header"\)/);
  assert.match(settings, /prepareSettingsSubpageBackNavigation\(layer\)/);
  assert.match(settings, /button\.onclick = null/);
  assert.match(settings, /button\.dataset\.i18nAriaLabel = "settings_back"/);
});

test("the client loads a whitelisted callable without direct Firestore reads", () => {
  assert.match(script, /httpsCallable\(functions, "getAccessInformationOverview"\)/);
  assert.doesNotMatch(script, /firebase-firestore|\bgetDoc\(|\bgetDocs\(|\bonSnapshot\(|\bcollection\(/);
  assert.match(script, /memoryCache/);
  assert.doesNotMatch(script, /localStorage|sessionStorage/);
});

test("activity totals use the same canonical history collection as Activity Log", () => {
  assert.match(
    backend,
    /collection\("users"\)\s*\.doc\(uid\)\s*\.collection\("activity_logs"\)/s,
  );
  assert.doesNotMatch(
    backend,
    /collection\("activity_logs"\)\.where\("uid",\s*"==",\s*uid\)/,
  );
});

test("the callable is authenticated, exported and omits credential material", () => {
  assert.match(backend, /requireActiveAuthenticatedRequest\(request\)/);
  assert.match(backend, /schemaVersion: 1/);
  assert.match(index, /exports\.getAccessInformationOverview\s*=\s*getAccessInformationOverview/);
  assert.doesNotMatch(backend, /return\s+\{[^]*passwordHash|return\s+\{[^]*accessToken|return\s+\{[^]*refreshToken/i);
  assert.doesNotMatch(backend, /recoverySettings\.codes\s*[,}]/);
});

test("detail rows navigate only to registered settings targets", () => {
  const targets = new Set([...script.matchAll(/target: "([^"]+)"/g)].map(match => match[1]));
  for (const target of targets) {
    assert.ok(settings.includes(`"${target}"`) || settings.includes(`${target}:`), target);
  }
});

test("all access-information interface keys exist in English and Romanian", () => {
  const sources = `${html}\n${script}`;
  const keys = new Set([...sources.matchAll(/["'](access_information_[a-z0-9_]+)["']/g)].map(match => match[1]));
  for (const key of keys) {
    assert.equal(language.split(`"${key}":`).length - 1, 2, key);
  }
  assert.match(language, /"access_information_metric_areas": "information categories"/);
  assert.match(language, /"access_information_metric_areas": "categorii de informații"/);
  assert.doesNotMatch(language, /"access_information_metric_areas": "(?:data areas|zone de date)"/);
});
