import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const paths = ["community/community.html", "community/community.style.css", "community/community.script.js",
  "community/community.runtime.mjs", "community/community.policy.mjs", "ads/adsense.config.mjs",
  "ads/google_consent.runtime.mjs", "ads/adsense.slot.mjs", "app_feed/app_feed.html", "app_feed/app_feed.style.css",
  "themes/language_manager.script.js", "app/app.script.js"];
const normalize = (text) => text.replace(/\r\n/g, "\n");
for (const path of paths) {
  const response = await fetch(`https://vibelink3-888ba.web.app/${path}`, {
    headers: { "Cache-Control": "no-cache" }, signal: AbortSignal.timeout(20000),
  });
  assert.equal(response.status, 200, path);
  const content = await response.text();
  assert.equal(normalize(content), normalize(await readFile(new URL(`../../frontend/${path}`, import.meta.url), "utf8")), path);
  if (path.endsWith(".mjs")) assert.match(response.headers.get("content-type"), /javascript/);
  console.log(`Verified HTTP 200 + exact content: ${path}`);
}
const { ADSENSE_CONFIG } = await import("../../frontend/ads/adsense.config.mjs");
assert.equal(ADSENSE_CONFIG.siteApproved, false);
assert.equal(ADSENSE_CONFIG.privacyReviewed, false);
assert.equal(ADSENSE_CONFIG.consentMessagePublished, false);
console.log("All 12 deployed assets match. Live ad release gates remain closed.");
