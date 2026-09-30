import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root = resolve('frontend');
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/fixture') {
      const home = await readFile(resolve(root, 'home/home.html'), 'utf8');
      const body = home.split('<body>')[1].split('</body>')[0].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(`<!doctype html><html lang="ro"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Home — visual fixture</title>
        <link rel="stylesheet" href="/home/home.css"><link rel="stylesheet" href="/home/chat.css">
        <style>:root{--text-main:#edf0ff;--card-bg:#171e30;--nav-icon-active:#b5a0ff}body{margin:0;background:#0b1020;font:14px system-ui;color:#edf0ff}.hidden{display:none!important}</style></head>
        <body>${body}<script type="module">import { createConversationLibraryDialog, ensureLibraryStyle } from '/home/conversation-library.mjs';
        ensureLibraryStyle(); const library = createConversationLibraryDialog({});
        document.querySelectorAll('[data-open-conversation-library]').forEach(button => button.onclick = () => library.open());</script></body></html>`);
      return;
    }
    const file = resolve(root, '.' + decodeURIComponent(url.pathname));
    if (!file.startsWith(root + sep)) { res.writeHead(403); res.end(); return; }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': ({ '.mjs': 'text/javascript', '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' })[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
}).listen(4175, '127.0.0.1', () => console.log('Catalog: http://127.0.0.1:4175/home/ideas.html'));
