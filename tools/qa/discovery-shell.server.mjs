// Local UI fixture. Real shell/router/fragments/styles and neural/achievement renderers.
// Auth/Discovery/progress use explicit in-memory adapters; this does NOT verify Firebase.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root = resolve('frontend');
const read = file => readFile(resolve(root, file), 'utf8');
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    res.setHeader('Cache-Control', 'no-store');
    if (url.pathname === '/qa-shell') {
      let html = (await read('app/app.html')).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<link\b[^>]*>/gi, '');
      const source = await read('app/app.script.js');
      const one = source.slice(source.indexOf('    function switchPage('), source.indexOf('    function openSettingsOverlay('));
      const two = source.slice(source.indexOf('    function loadModule('), source.indexOf('    function reInitializeModule('));
      const threeStart = source.indexOf('    function reInitializeModule(');
      const threeEnd = source.indexOf('\n    function ', threeStart + 10);
      const three = source.slice(threeStart, threeEnd);
      const theme = url.searchParams.get('theme') === 'light' ? 'light' : 'dark';
      html = html.replace('<html lang="en">', `<html lang="en" data-theme="${theme}">`);
      html = html.replace('<head>', `<head><link rel="stylesheet" href="/app/app.style.css"><link rel="stylesheet" href="/search/search.style.css"><link rel="stylesheet" href="/home/home.css"><link rel="stylesheet" href="/home/chat.css"><link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
        <style>:root{--text-main:#ececf8;--card-bg:#182136;--nav-icon-active:#9576dc;--bg-gradient-start:#0d1527;--bg-gradient-end:#281637;--universal-gradient:linear-gradient(135deg,var(--bg-gradient-start),var(--bg-gradient-end));--text-muted:#adb5c7;--border-color:#8884;--nav-hover-bg:#8881}:root[data-theme=light]{--text-main:#17243a;--card-bg:#b9cef4;--nav-icon-active:#a936ca;--bg-gradient-start:#73dff3;--bg-gradient-end:#bf81d1}body{opacity:1!important}.qa-note{position:fixed;right:12px;top:7px;z-index:10000;font:10px system-ui;color:var(--text-main)}.qa-note button{margin-left:6px}</style>`);
      html = html.replace('</body>', `<span class="qa-note">LOCAL · date simulate · fără Firebase <button id="qa-dark">Dark</button><button id="qa-light">Light</button><button id="qa-contrast">Contrast</button></span><script type="module">
        const BASE_PATH='/__qa'; const views=document.querySelectorAll('.view-section');
        window.LanguageProvider={currentLang:'ro',translatePage(){}};
        function destroyAchievementsSafely(){window.destroyAchievements?.();}
        ${one}\n${two}\n${three}
        window.VibeLinkNavigation={openPage: async page=>switchPage(page)};
        document.addEventListener('click',event=>{const link=event.target.closest('button[data-app-page]');if(link)switchPage(link.dataset.appPage);});
        for(const theme of ['dark','light']) document.getElementById('qa-'+theme).onclick=()=>{document.documentElement.dataset.theme=theme;document.documentElement.style.removeProperty('--card-bg');document.documentElement.style.removeProperty('--nav-icon-active');};
        document.getElementById('qa-contrast').onclick=()=>{document.documentElement.style.setProperty('--card-bg','#65507a');document.documentElement.style.setProperty('--nav-icon-active','#df7ab8');};
        document.querySelectorAll('.nav-action[data-page]').forEach(button=>button.onclick=()=>{
          document.querySelectorAll('.nav-action').forEach(b=>b.classList.remove('active'));button.classList.add('active');switchPage(button.dataset.page);
        }); switchPage(${JSON.stringify(['home', 'analytics', 'discovery', 'achievements'].includes(url.searchParams.get('page')) ? url.searchParams.get('page') : 'discovery')});
        </script></body>`);
      res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(html); return;
    }
    if (url.pathname.startsWith('/__qa/') && url.pathname.endsWith('.script.js')) {
      let source = '// Presentation-only route in local fixture.';
      if (url.pathname.includes('/discovery/')) {
        source = (await read('discovery/discovery.script.js')).replace(/^import[\s\S]*?;\s*/gm, '');
        source = `import { FACTS, CHOICES, ageAt, normalizeDiscovery, planDiscoverySave } from '/discovery/discovery.model.mjs';
          import { createDiscoverySession } from '/discovery/discovery.session.mjs';
          import { publishDiscoveryReadiness } from '/__qa/conversation-flow.runtime.mjs';
          const auth={currentUser:{uid:'fixture-owner'}},db={};const records=new Map();
          const doc=(_, ...path)=>path.join('/');const serverTimestamp=()=>Date.now();
          const onAuthStateChanged=(_, callback)=>{queueMicrotask(()=>callback(auth.currentUser));return ()=>{};};
          const beforeAuthStateChanged=()=>()=>{};
          const getDoc=async ref=>({exists:()=>records.has(ref),data:()=>records.get(ref)});
          const getDocFromServer=getDoc;
          const runTransaction=async (_, handler)=>handler({get:getDoc,set:(ref,value)=>records.set(ref,value)});
          ` + source;
      }
      if (url.pathname.includes('/analytics/')) {
        source = (await read('analytics/analytics.script.js')).replace(/^import[^\n]*(?:firebase-config|gstatic)[^\n]*\n/gm, '');
        source = `const auth={currentUser:{uid:'fixture-owner'}};
          const getApp=()=>({}),getFunctions=()=>({}),httpsCallable=()=>async()=>({data:{}});
          const beforeAuthStateChanged=()=>()=>{};
          const onAuthStateChanged=(_, callback)=>{queueMicrotask(()=>callback(auth.currentUser));return ()=>{};};\n` + source;
      }
      if (url.pathname.includes('/achievements/')) {
        source = (await read('achievements/achievements.script.js')).replace(/^import[^\n]*(?:firebase-config|gstatic)[^\n]*\n/gm, '');
        source = `const auth={currentUser:{uid:'fixture-owner'}},db={};
          const doc=()=>({});const onSnapshot=(_, callback)=>{queueMicrotask(()=>callback({exists:()=>true,data:()=>({stats:{}})}));return ()=>{};};
          const onAuthStateChanged=(_, callback)=>{queueMicrotask(()=>callback(auth.currentUser));return ()=>{};};\n` + source;
      }
      res.setHeader('Content-Type', 'text/javascript'); res.end(source); return;
    }
    const path = url.pathname.replace(/^\/__qa/, '').replace(/^\/frontend\//, '/');
    const file = resolve(root, '.' + decodeURIComponent(path));
    if (!file.startsWith(root + sep)) { res.writeHead(403); res.end(); return; }
    const body = await readFile(file);
    res.setHeader('Content-Type', ({ '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' })[extname(file)] || 'application/octet-stream');
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
}).listen(Number(process.argv[2]) || 4180, '127.0.0.1', () => console.log('Discovery shell fixture ready.'));
