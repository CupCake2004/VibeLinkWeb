import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { ADSENSE_CONFIG } from "../../frontend/ads/adsense.config.mjs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const base = "frontend/advanced_settings/ads_preferences/advertiser_activity/advertiser_activity";
const html = read(`${base}.html`);
const css = read(`${base}.style.css`);
const script = read(`${base}.script.js`);

function harness(siteApproved = ADSENSE_CONFIG.siteApproved) {
  const nodes = new Map();
  const makeNode = () => ({ dataset: {}, textContent: "", attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; },
  });
  const root = { dataset: {},
    querySelectorAll() { return []; },
    querySelector(selector) {
      if (!nodes.has(selector)) nodes.set(selector, makeNode());
      return nodes.get(selector);
    },
  };
  const events = [];
  const sandbox = {
    ADSENSE_CONFIG: { ...ADSENSE_CONFIG, siteApproved },
    AbortController,
    document: { getElementById: id => id === "settings-subpage-content" ? { querySelector: () => root } : null },
    window: {
      LanguageProvider: { getText: key => key },
      addEventListener(type, callback, options) { events.push({ type, callback, options }); },
    },
  };
  vm.runInNewContext(
    `${script.replace(/^import .*;$/gm, "").replaceAll("export function", "function")}\nglobalThis.page = AdvertiserActivityPage;`,
    sandbox,
  );
  sandbox.page.init();
  return { page: sandbox.page, sandbox, root, events, node: selector => root.querySelector(selector) };
}

test("Advertiser Activity replaces the placeholder and is registered as a real screen", () => {
  const settings = read("frontend/settings/settings.script.js");
  assert.doesNotMatch(html + css + script, /advanced-settings-placeholder|Route connected/);
  assert.match(settings, /advertiser_activity: Object\.freeze\(\{\s*init: "initAdvertiserActivity",\s*destroy: "destroyAdvertiserActivity"/);
  assert.match(html, /advanced-navigation-header advertiser-activity__header/);
  assert.match(html, /advanced-settings-tooltip__button/);
  assert.match(html, /data-settings-target="personalized_ads"/);
  assert.equal([...html.matchAll(/class="advertiser-activity__card /g)].length, 4);
  assert.equal([...html.matchAll(/class="advertiser-activity__card advertiser-activity__(?:provider|google)-card"/g)].length, 2);
  assert.match(html, /class="advertiser-activity__column"/);
  assert.match(css, /\.advertiser-activity__column,\s*\.advertiser-activity__side-stack\s*\{\s*display: contents;/);
  assert.doesNotMatch(css, /\.advertiser-activity__internal-link\s*\{[^}]*margin-top: auto/);
});

test("provider destinations are official external links with safe tab isolation", () => {
  for (const url of [
    "https://support.google.com/My-Ad-Center-Help/answer/12155361",
    "https://adssettings.google.com/partnerads",
    "https://adstransparency.google.com/",
  ]) assert.match(html, new RegExp(`href="${url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}" target="_blank" rel="noopener noreferrer"`));
  assert.equal([...html.matchAll(/<a\b[^>]*target="_blank"/g)].length, 3);
});

test("the screen is an honest passive explanation, not a fabricated advertiser history", () => {
  assert.match(html, /does not currently keep a per-person list/);
  assert.match(html, /Advertiser names are not exposed to this page/);
  assert.match(html, /No direct sponsor activity system is configured/);
  assert.doesNotMatch(html, /role="switch"|type="checkbox"|data-advertiser-id|data-history-filter/);
  assert.doesNotMatch(script, /firebase|firestore|onAuthStateChanged|fetch\(|localStorage|sessionStorage|adsbygoogle|createAdSlot|getGoogleConsent|signOut|signIn|location\.(?:href|assign|replace)/i);
});

test("closed release gates render a paused state without requesting ads", () => {
  const h = harness(false);
  assert.equal(h.page.mode, "paused");
  assert.equal(h.node("[data-advertiser-activity-mode]").dataset.advertiserActivityMode, "paused");
  assert.equal(h.node("[data-advertiser-activity-status-title]").textContent, "advertiser_activity_state_paused");
  assert.equal(h.node("[data-advertiser-activity-status]").textContent, "advertiser_activity_badge_paused");
  assert.equal(h.node("[data-advertiser-activity-empty]").textContent, "advertiser_activity_empty_paused");
  assert.equal(h.events[0].type, "vibelink:language-changed");
});

test("an approved site changes only the explanatory provider state", () => {
  const h = harness(true);
  assert.equal(h.page.mode, "provider");
  assert.equal(h.node("[data-advertiser-activity-mode]").dataset.advertiserActivityMode, "provider");
  assert.equal(h.node("[data-advertiser-activity-status-note]").textContent, "advertiser_activity_state_provider_note");
  assert.equal(h.node("[data-advertiser-activity-empty]").textContent, "advertiser_activity_empty_provider");
  h.page.destroy();
  assert.equal(h.root.dataset.ready, undefined);
});

test("all static and dynamic copy exists in English and Romanian", () => {
  const language = read("frontend/themes/language_manager.script.js");
  const keys = new Set([...html.matchAll(/data-i18n(?:-aria-label)?="([^"]+)"/g)].map(match => match[1]));
  for (const mode of ["paused", "provider"]) {
    keys.add(`advertiser_activity_state_${mode}`);
    keys.add(`advertiser_activity_state_${mode}_note`);
    keys.add(`advertiser_activity_badge_${mode}`);
    keys.add(`advertiser_activity_empty_${mode}`);
  }
  for (const key of keys) assert.equal(language.split(`"${key}":`).length - 1, 2, key);
});

test("layout follows global themes, desktop proportions and mobile stability", () => {
  assert.match(css, /width: min\(100%, 1040px\)/);
  assert.match(css, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /grid-template-areas:\s*"history provider"\s*"account google"/);
  assert.match(css, /\.advertiser-activity__column,\s*\.advertiser-activity__side-stack\s*\{\s*display: contents;/);
  assert.match(css, /@media \(max-width: 760px\)/);
  assert.match(css, /@media \(max-width: 560px\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(/i);
  for (const token of ["--nav-icon-active", "--card-bg", "--border-color", "--text-main", "--text-color-subtitle"]) {
    assert.ok(css.includes(`var(${token}`), token);
  }
  assert.doesNotMatch(css, /\.advertiser-activity__card:hover[^}]*transform:/);
});
