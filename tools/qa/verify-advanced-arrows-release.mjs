// Compare with live hosting, allowing only this UI change before deployment.
// --after verifies the new source exactly. No account access or writes.
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
const after = process.argv.includes("--after");
const names = args => execFileSync("git", args, {
  encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
}).trim().split(/\r?\n/).filter(Boolean);
const files = [...new Set([
  ...names(["diff", "--name-only", "--", "frontend"]),
  ...names(["ls-files", "--others", "--exclude-standard", "--", "frontend"]),
])];
const normalize = text => text.replace(/\r\n/g, "\n");
const newStyle = "frontend/advanced_settings/advanced_navigation.style.css";
const conflicts = [];
let checked = 0;
for (let offset = 0; offset < files.length; offset += 4) {
  await Promise.all(files.slice(offset, offset + 4).map(async file => {
    if (!after && file === newStyle) return;
    let local = normalize(await readFile(file, "utf8"));
    if (!after) {
      if (file.startsWith("frontend/advanced_settings/") && file.endsWith(".html")) {
        local = local.replace('class="advanced-navigation-header ', 'class="');
      }
      if (file === "frontend/settings/settings.style.css") {
        local = local.replace('@import url("../advanced_settings/advanced_navigation.style.css");\n\n', "");
      }
    }
    const response = await fetch(`https://vibelink3-888ba.web.app/${file.slice(9)}`, {
      headers: { "Cache-Control": "no-cache" }, signal: AbortSignal.timeout(20000),
    });
    checked++;
    let remote = normalize(await response.text());
    // Applying a markup patch may add the missing final newline to an HTML file.
    if (!after && file.startsWith("frontend/advanced_settings/") && file.endsWith(".html")) {
      local = local.replace(/\n$/, "");
      remote = remote.replace(/\n$/, "");
    }
    if (!response.ok || remote !== local) conflicts.push(file);
  }));
}
console.log(JSON.stringify({mode:after ? "published" : "pre-deploy", filesChecked:checked, differences:conflicts}, null, 2));
if (conflicts.length) process.exitCode = 1;
