// Local UI check with the production router, HTML/CSS and page controllers.
// Only Firebase transport and unrelated startup are replaced in served responses.
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../frontend/", import.meta.url));
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  res.setHeader("Cache-Control", "no-store");
  if (url.pathname === "/favicon.ico") { res.writeHead(204); res.end(); return; }
  if (url.pathname === "/fixture.mjs") {
    res.setHeader("Content-Type", "text/javascript; charset=utf-8");
    res.end(await readFile(new URL("./ad-topics.fixture.mjs", import.meta.url), "utf8")); return;
  }
  if (url.pathname === "/") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(`<!doctype html><html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ad Topics — local UI check</title>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap">
      <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
      <link rel="stylesheet" href="/frontend/settings/settings.style.css">
      <style>
      :root { --nav-icon-active:#b06cff; --text-main:#fff; --card-bg:#2c3e50; --border-color:#ffffff33; --status-safe:#2ecc71; --status-danger:#e74c3c; --accessibility-focus-ring:#b06cff; }
      :root[data-theme="light"] { --nav-icon-active:#853be0; --text-main:#18243b; --card-bg:#fff; --border-color:#192d4d33; --accessibility-focus-ring:#853be0; }
      body { margin:0; height:100vh; display:flex; flex-direction:column; font-family:Roboto,sans-serif; color:var(--text-main); background:linear-gradient(130deg,#14123c,#502c79); }
      :root[data-theme="light"] body { background:#f2f0fa; }
      .qa-tools { padding:10px; display:flex; flex-shrink:0; flex-wrap:wrap; gap:8px; align-items:center; font-size:12px; }
      .qa-tools button, .qa-tools select { padding:7px; }
      .settings-content.qa-settings { position:relative; flex:1; min-height:0; width:100%; height:auto !important; overflow:hidden; padding:0; }
      #settings-subpage-drawer { overflow:auto; inset:0; width:100%; height:100%; padding:0; }
      #settings-primary-content { position:relative; }
      </style>
      <script src="/frontend/themes/language_manager.script.js"></script><script src="/frontend/settings/settings.script.js"></script>
      </head><body><nav class="qa-tools">Local synthetic accounts
      <select id="qa-account" aria-label="Test account"><option value="a">Account A — on</option><option value="b">Account B — off</option><option value="guest">Guest</option><option value="none">Signed out</option></select>
      <button id="qa-theme">Theme</button><button id="qa-lang">EN / RO</button><button id="qa-remote">Remote choice</button><button id="qa-error">Read error</button><output id="qa-calls"></output></nav>
      <main class="settings-content qa-settings"><div id="settings-primary-content"></div><div id="settings-subpage-drawer" class="settings-subpage-drawer" hidden><div id="settings-subpage-content" class="settings-subpage-content"></div></div></main>
      <script type="module">
      import { switchAccount, toggleRemoteChoice, failRead } from '/fixture.mjs';
      document.getElementById('qa-account').onchange = event => switchAccount(event.target.value);
      document.getElementById('qa-theme').onclick = () => { document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; };
      document.getElementById('qa-lang').onclick = () => { window.LanguageProvider.currentLang = window.LanguageProvider.currentLang === 'en' ? 'ro' : 'en'; document.documentElement.lang = window.LanguageProvider.currentLang; window.dispatchEvent(new Event('vibelink:language-changed')); };
      document.getElementById('qa-remote').onclick = toggleRemoteChoice;
      document.getElementById('qa-error').onclick = failRead;
      await window.openSettingsSubpage('ads_preferences', null);
      </script></body></html>`); return;
  }
  const pathname = url.pathname.replace(/^\/frontend\//, "/");
  const file = path.resolve(root, `.${decodeURIComponent(pathname)}`);
  if (!file.startsWith(root) || !/\.(html|css|js|mjs)$/.test(file)) { res.writeHead(404); res.end(); return; }
  try {
    let source = await readFile(file, "utf8");
    if (pathname === "/settings/settings.script.js") source = source.slice(0, source.lastIndexOf('if (document.readyState === "loading")'));
    if (/\/(ad_topics|personalized_ads|data_used_for_ads)\.script\.js$/.test(pathname)) {
      source = source.replace(/from ["'](?:[^"']*firebase-config\.js|https:\/\/www\.gstatic\.com\/firebasejs\/[^"']+)["']/g, 'from "/fixture.mjs"');
    }
    res.setHeader("Content-Type", file.endsWith(".css") ? "text/css; charset=utf-8" : file.endsWith(".html") ? "text/html; charset=utf-8" : "text/javascript; charset=utf-8");
    res.end(source);
  } catch { res.writeHead(404); res.end("Not found"); }
});
server.listen(5597, "127.0.0.1", () => console.log("Ad Topics UI check: http://127.0.0.1:5597/"));
