// Read-only guard: this release must include only the disclosure UI fix.
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
const after = process.argv.includes("--after");
const expected = new Set([
  "frontend/advanced_settings/ads_preferences/data_used_for_ads/data_used_for_ads.html",
  "frontend/advanced_settings/ads_preferences/data_used_for_ads/data_used_for_ads.style.css",
  "frontend/advanced_settings/ads_preferences/data_used_for_ads/data_used_for_ads.script.js",
  "frontend/settings/settings.script.js",
]);
const names = args => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim().split(/\r?\n/).filter(Boolean);
const files = [...new Set([...names(["diff", "--name-only", "--", "frontend"]), ...names(["ls-files", "--others", "--exclude-standard", "--", "frontend"])])];
const normalize = text => text.replace(/\r\n/g, "\n");
const unexpected = [], missing = [];
for (let offset = 0; offset < files.length; offset += 4) {
  await Promise.all(files.slice(offset, offset + 4).map(async file => {
    const response = await fetch(`https://vibelink3-888ba.web.app/${file.slice(9)}`, { headers: { "Cache-Control": "no-cache" }, signal: AbortSignal.timeout(20000) });
    const same = response.ok && normalize(await response.text()) === normalize(await readFile(file, "utf8"));
    if (!after && expected.has(file) && same) missing.push(file);
    if (!same && (after || !expected.has(file))) unexpected.push(file);
  }));
}
for (const file of expected) if (!files.includes(file)) missing.push(file);
console.log(JSON.stringify({ mode: after ? "published" : "pre-deploy", filesChecked: files.length, unexpected, missing }, null, 2));
if (unexpected.length || missing.length) process.exitCode = 1;
