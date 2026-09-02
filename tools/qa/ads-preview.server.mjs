// Local-only UI harness. Firebase is replaced in responses, never in production files.
// Run: node tools/qa/ads-preview.server.mjs
import http from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../../frontend/", import.meta.url));
const pagePath = "/advanced_settings/ads_preferences/personalized_ads/personalized_ads";
const stub = `
export const auth = { currentUser: { uid: 'local-ui-fixture' } };
export const db = {};
let stored, subscriber;
const snapshot = () => ({ exists: () => Boolean(stored), data: () => stored, metadata: { fromCache: false } });
export const doc = (...args) => args;
export const serverTimestamp = () => 'local-fixture';
export function onAuthStateChanged(auth, cb) { queueMicrotask(() => cb(auth.currentUser)); return () => {}; }
export function onSnapshot(ref, options, cb) { subscriber = cb; queueMicrotask(() => cb(snapshot())); return () => {}; }
export async function runTransaction(db, fn) {
 const result = await fn({ get: async () => snapshot(),
  set(ref, value) { stored = value; }, update(ref, value) { stored = { ...stored, ...value }; } });
 setTimeout(() => subscriber?.(snapshot()), 0); return result;
}`;

const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, "http://127.0.0.1").pathname;
  res.setHeader("Cache-Control", "no-store");
  if (pathname === "/favicon.ico") { res.writeHead(204); res.end(); return; }
  if (pathname === "/community-mobile") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end('<!doctype html><html><head><title>Community mobile QA</title></head><body style="margin:0"><iframe title="390px community viewport" src="/community/community.html" style="width:390px;height:844px;border:0;display:block"></iframe></body></html>'); return;
  }
  if (pathname === "/fixture-community.mjs") {
    res.setHeader("Content-Type", "text/javascript; charset=utf-8");
    res.end(await readFile(new URL("./community-fixture.mjs", import.meta.url), "utf8")); return;
  }
  if (pathname === "/fixture-firebase.mjs") {
    res.setHeader("Content-Type", "text/javascript; charset=utf-8"); res.end(stub); return;
  }
  if (pathname === "/") {
    const html = await readFile(path.join(root, `${pagePath}.html`), "utf8");
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(`<!doctype html><html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ad preferences — isolated UI check</title>
      <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
      <link rel="stylesheet" href="/settings/settings.style.css"><link rel="stylesheet" href="${pagePath}.style.css">
      <style>
      :root { --nav-icon-active:#b06cff; --text-main:#fff; --card-bg:#2c3e50; --border-color:#ffffff33; --status-safe:#2ecc71; --status-danger:#e74c3c; --text-color-subtitle:color-mix(in srgb,var(--text-main) 76%,transparent); }
      :root[data-theme="light"] { --nav-icon-active:#4361ee; --text-main:#000; --card-bg:#b4d2ff; --border-color:#0003; }
      * { box-sizing:border-box } body { margin:0; font-family:Arial,sans-serif; background:linear-gradient(130deg,#14123c,#502c79); }
      :root[data-theme="light"] body { background:linear-gradient(130deg,#e6f0ff,#e8d2f8); }
      nav { padding:12px; display:flex; gap:12px; align-items:center; color:var(--text-main); font-size:12px }
      nav button { padding:8px; cursor:pointer } main.settings-subpage-stage { display:block; width:100%; height:auto; min-height:100vh; overflow:visible; }
      </style></head><body><nav>Local UI check — no real accounts or ads <button id="theme">Switch theme</button><button id="lang">English / Română</button></nav>
      <main class="settings-subpage-stage" id="settings-subpage-content">${html}</main>
      <script src="/themes/language_manager.script.js"></script>
      <script type="module">
      import { initPersonalizedAds } from '${pagePath}.script.js';
      initPersonalizedAds();
      document.getElementById('theme').onclick = () => { document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; };
      document.getElementById('lang').onclick = () => { window.LanguageProvider.currentLang = window.LanguageProvider.currentLang === 'en' ? 'ro' : 'en'; document.documentElement.lang = window.LanguageProvider.currentLang; window.dispatchEvent(new Event('vibelink:language-changed')); };
      </script></body></html>`);
    return;
  }
  const target = path.resolve(root, `.${decodeURIComponent(pathname)}`);
  if (!target.startsWith(root) || !/\.(?:js|mjs|css|html)$/.test(target)) { res.writeHead(404); res.end(); return; }
  try {
    let text = await readFile(target, "utf8");
    if (pathname === "/community/community.script.js" || pathname === "/themes/theme_manager.script.js") {
      text = text.replace(/from ["'](?:\.\.\/login\/firebase-config\.js|\.\.\/security_alerts\.bootstrap\.js|https:\/\/www\.gstatic\.com\/firebasejs\/[^"']+)["']/g,
        'from "/fixture-community.mjs"');
    }
    if (pathname === "/community/community.html") {
      text = text.replace("<body class=\"community-page\">", `<body class="community-page"><nav style="padding:12px;display:flex;gap:12px;font:12px sans-serif">Local UI check — synthetic posts, no real accounts or ads <button id="qa-theme">Theme</button><button id="qa-language">EN / RO</button></nav>
        <script type="module">
        document.getElementById('qa-theme').onclick = () => window.ThemeProvider.setThemeMode(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', false);
        document.getElementById('qa-language').onclick = () => { window.LanguageProvider.currentLang = window.LanguageProvider.currentLang === 'en' ? 'ro' : 'en'; window.dispatchEvent(new Event('vibelink:language-changed')); };
        </script>`);
    }
    if (pathname === `${pagePath}.script.js`) {
      text = text.replace(/from "(?:\.\.\/\.\.\/\.\.\/login\/firebase-config\.js|https:\/\/www\.gstatic\.com\/firebasejs\/[^\"]+)"/g,
        'from "/fixture-firebase.mjs"');
    }
    res.setHeader("Content-Type", /\.css$/.test(target) ? "text/css; charset=utf-8" : /\.html$/.test(target) ? "text/html; charset=utf-8" : "text/javascript; charset=utf-8");
    res.end(text);
  } catch { res.writeHead(404); res.end("Not found"); }
});
server.listen(5598, "127.0.0.1", () => console.log("Local UI fixture: http://127.0.0.1:5598/"));
