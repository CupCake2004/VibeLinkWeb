// Read-only pre-deploy check: report unrelated workspace changes not already live.
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
const expected = new Set([
  "frontend/app/app.script.js", "frontend/app_feed/app_feed.html", "frontend/app_feed/app_feed.style.css",
  "frontend/themes/language_manager.script.js", "frontend/ads/adsense.config.mjs", "frontend/ads/adsense.slot.mjs",
  "frontend/ads/google_consent.runtime.mjs",
]);
const names = (args) => execFileSync("git", args, { encoding: "utf8" }).trim().split(/\r?\n/).filter(Boolean);
const files = [...new Set([...names(["diff", "--name-only", "--", "frontend"]),
  ...names(["ls-files", "--others", "--exclude-standard", "--", "frontend"])])];
const normalize = (text) => text.replace(/\r\n/g, "\n");
let checked = 0;
const conflicts = [];
for (let offset = 0; offset < files.length; offset += 4) {
  await Promise.all(files.slice(offset, offset + 4).map(async (file) => {
    if (expected.has(file) || file.startsWith("frontend/community/")) return;
    const response = await fetch(`https://vibelink3-888ba.web.app/${file.slice("frontend/".length)}`, {
      headers: { "Cache-Control": "no-cache" }, signal: AbortSignal.timeout(20000),
    });
    checked++;
    if (!response.ok || normalize(await response.text()) !== normalize(await readFile(file, "utf8"))) conflicts.push(file);
  }));
}
console.log(JSON.stringify({ unrelatedPublicFilesChecked: checked, unrelatedDifferences: conflicts }, null, 2));
if (conflicts.length) process.exitCode = 1;
