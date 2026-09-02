// Read-only visual fixture: real headers/styles, no application scripts or accounts.
// Run: node tools/qa/advanced-arrows.server.mjs
import http from "node:http";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../frontend/", import.meta.url));
async function walk(folder) {
  const entries = await readdir(folder, { withFileTypes: true });
  return (await Promise.all(entries.map(e => e.isDirectory()
    ? walk(path.join(folder, e.name)) : path.join(folder, e.name)))).flat();
}
const assets = await walk(path.join(root, "advanced_settings"));
const urlFor = file => `/${path.relative(root, file).split(path.sep).join("/")}`;
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  res.setHeader("Cache-Control", "no-store");
  if (url.pathname === "/favicon.ico") { res.writeHead(204); res.end(); return; }
  if (url.pathname === "/narrow") {
    const width = [320, 390, 480, 600, 601].includes(Number(url.searchParams.get("width")))
      ? Number(url.searchParams.get("width")) : 390;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(`<!doctype html><title>${width}px arrow check</title><body style="margin:0"><iframe title="${width}px advanced navigation" src="/?theme=${url.searchParams.get("theme") === "light" ? "light" : "dark"}" style="width:${width}px;height:900px;border:0"></iframe>`);
    return;
  }
  if (url.pathname === "/") {
    const baseline = url.searchParams.has("baseline");
    const files = assets.filter(file => file.endsWith(".html"))
      .sort((a, b) => Number(!a.endsWith(`${path.sep}advanced_settings.html`)) - Number(!b.endsWith(`${path.sep}advanced_settings.html`)) || a.localeCompare(b));
    const cells = await Promise.all(files.map(async file => {
      const html = await readFile(file, "utf8");
      let header = html.match(/<header\b[^>]*>[\s\S]*?<\/header>/)[0];
      if (baseline) header = header.replace("advanced-navigation-header ", "");
      const section = html.match(/<section\b[^>]*>/)[0];
      const label = path.basename(file, ".html");
      return `<article class="qa-cell" data-page="${label}"><div class="qa-label">${label}</div><div class="settings-subpage-stage">${section}${header}</section></div></article>`;
    }));
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(`<!doctype html><html lang="en" data-theme="${url.searchParams.get("theme") === "light" ? "light" : "dark"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Advanced navigation — isolated visual check</title>
      <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
      <link rel="stylesheet" href="/settings/settings.style.css">
      ${assets.filter(file => file.endsWith(".css") && !file.endsWith("advanced_navigation.style.css")).map(file => `<link rel="stylesheet" href="${urlFor(file)}">`).join("\n")}
      <style>
      :root { --nav-icon-active:#b06cff; --text-main:#fff; --card-bg:#2c3e50; --border-color:#ffffff33; --accessibility-focus-ring:#b06cff; }
      :root[data-theme="light"] { --nav-icon-active:#853be0; --text-main:#18243b; --card-bg:#fff; --border-color:#192d4d33; --accessibility-focus-ring:#853be0; }
      body { margin:0; font-family:Arial,sans-serif; background:linear-gradient(130deg,#14123c,#502c79); color:var(--text-main); }
      :root[data-theme="light"] body { background:#f2f0fa; }
      .qa-toolbar { padding:12px; display:flex; gap:12px; align-items:center; flex-wrap:wrap; }
      .qa-toolbar button { padding:8px; cursor:pointer; }
      #settings-subpage-content { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; padding:12px; }
      .qa-cell { border:1px solid var(--border-color); min-width:0; }
      .qa-label { padding:8px 12px; font:12px monospace; }
      .qa-cell .settings-subpage-stage { position:static; min-height:0; overflow:visible; }
      .qa-cell .settings-subpage-stage > section { min-height:0; box-sizing:border-box; }
      @media(max-width:600px) { #settings-subpage-content { grid-template-columns:minmax(0,1fr); padding:0; } }
      </style></head><body><nav class="qa-toolbar">Headers only — no authentication or data requests
      <button id="qa-theme">Switch theme</button><button id="qa-check">Compare all arrows</button><output id="qa-result"></output></nav>
      <main id="settings-subpage-content">${cells.join("\n")}</main>
      <script>
      document.getElementById('qa-theme').onclick = () => { document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; };
      document.getElementById('qa-check').onclick = () => {
        const properties = ['width','height','minWidth','minHeight','maxWidth','maxHeight','color','backgroundColor','borderColor','borderWidth','borderRadius','padding','margin','boxShadow','transition','transform','alignSelf','justifySelf'];
        const iconProperties = ['width','height','fontFamily','fontSize','fontWeight','lineHeight','color'];
        const rows = [...document.querySelectorAll('.qa-cell')].map(cell => {
          const header = cell.querySelector('header'); const button = header.querySelector('button'); const icon = button.querySelector('i');
          const rect = button.getBoundingClientRect(), hr = header.getBoundingClientRect(), ir = icon.getBoundingClientRect();
          const style = getComputedStyle(button), iconStyle = getComputedStyle(icon);
          return {page:cell.dataset.page, shape:properties.map(p=>style[p]), icon:iconProperties.map(p=>iconStyle[p]), gap:getComputedStyle(header).columnGap,
            aligned:Math.abs(rect.x-hr.x)<0.1 && Math.abs(rect.y-hr.y)<0.1,
            centered:Math.abs(ir.x+ir.width/2-rect.x-rect.width/2)<0.1 && Math.abs(ir.y+ir.height/2-rect.y-rect.height/2)<0.1};
        });
        const reference=rows[0]; const failures=rows.filter(row=>JSON.stringify(row.shape)!==JSON.stringify(reference.shape)||JSON.stringify(row.icon)!==JSON.stringify(reference.icon)||row.gap!==reference.gap||!row.aligned||!row.centered);
        document.getElementById('qa-result').textContent=JSON.stringify({pages:rows.length, size:reference.shape[0],gap:reference.gap,failures:failures.map(row=>row.page)});
      };
      </script></body></html>`);
    return;
  }
  const target = path.resolve(root, `.${decodeURIComponent(url.pathname)}`);
  if (!target.startsWith(root) || !target.endsWith(".css")) { res.writeHead(404); res.end(); return; }
  try { res.setHeader("Content-Type", "text/css; charset=utf-8"); res.end(await readFile(target, "utf8")); }
  catch { res.writeHead(404); res.end("Not found"); }
});
server.listen(5599, "127.0.0.1", () => console.log("Advanced arrows QA: http://127.0.0.1:5599/"));
