import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const root = path.resolve('frontend');
const screens = ['premium', 'payments_subscriptions', 'current_subscription', 'payment_methods', 'transaction_history', 'manage_subscription'];
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/billing/billing.client.js') {
      res.setHeader('Content-Type', 'text/javascript');
      return res.end(`const params = new URLSearchParams(location.search);
const status = params.get('state') || 'free';
const plan = params.get('plan') === 'monthly' ? 'monthly' : 'annual';
const loading = status === 'loading';
const enabled = status !== 'disabled';
export const billingClient = {
  auth: fn => { queueMicrotask(() => fn({uid:'synthetic-preview'})); return () => {}; },
  configuration: async () => ({enabled}),
  watch: (uid, fn, error) => { queueMicrotask(() => {
    if (status === 'error') return error();
    if (loading) return fn(null, false);
    const active = ['active', 'scheduled'].includes(status);
    return fn({status:status === 'scheduled' ? 'active' : status, premium:active, adFree:active,
      plan:active ? plan : null, subscriptionId:active ? 'sub_preview' : null,
      cancelAtPeriodEnd:status === 'scheduled', periodEnd:active ? Date.now()+86400000 : null,
      paymentMethod:active ? {brand:'visa',last4:'4242',expMonth:12,expYear:2030} : null}, true);
  }); return () => {}; },
  transactions: (uid,fn) => { queueMicrotask(() => fn(['free','loading','error','disabled'].includes(status) ? [] :
    [{id:'in_preview',amount:plan === 'monthly' ? 1999 : 19999,currency:'ron',status:'paid',created:Date.now(),plan}])); return () => {}; },
  checkout:async()=>{throw Error('Preview only')},portal:async()=>{throw Error('Preview only')}
};`);
    }
    if (url.pathname === '/') {
      const screen = screens.includes(url.searchParams.get('screen')) ? url.searchParams.get('screen') : 'current_subscription';
      const base = screen === 'premium'
        ? '/premium/premium'
        : screen === 'payments_subscriptions'
          ? '/advanced_settings/payments_subscriptions/payments_subscriptions'
          : `/advanced_settings/payments_subscriptions/${screen}/${screen}`;
      const html = await readFile(path.join(root, base + '.html'), 'utf8');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      const state = url.searchParams.get('state') || 'free';
      const plan = url.searchParams.get('plan') === 'monthly' ? 'monthly' : 'annual';
      const bootstrap = screen === 'payments_subscriptions'
        ? `import {initPaymentsSubscriptions} from '${base}.script.js';initPaymentsSubscriptions();`
        : `import {mountBilling} from '/billing/billing.ui.js';mountBilling(document.querySelector('${screen === 'premium' ? '#premium-wrapper' : '.billing-page'}'),'${screen}');`;
      return res.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/settings/settings.style.css"><link rel="stylesheet" href="${base}.style.css"><style>:root{--text-main:#f5f3ff;--card-bg:#27233b;--border-color:#ffffff26;--nav-icon-active:#8362d9;--text-color-subtitle:#bbb5cc}body{margin:0;background:#171421;font-family:Arial,sans-serif}nav{padding:16px;display:flex;gap:12px;flex-wrap:wrap}a{color:#ccb6ff}button{font:inherit}</style></head><body><nav>${screens.map(s=>`<a href="/?screen=${s}&state=${state}&plan=${plan}">${s}</a>`).join('')}</nav><main id="settings-subpage-content" class="settings-subpage-stage">${html}</main><script type="module">window.VibeLinkNavigation={openPage:async()=>location.assign('/?screen=premium'),openSettings:async({subpages})=>location.assign('/?screen='+subpages.at(-1))};${bootstrap}</script></body></html>`);
    }
    const file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    const data = await readFile(file);
    res.setHeader('Content-Type', file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'text/javascript' : 'text/html'); res.end(data);
  } catch { res.writeHead(404); res.end('Not found'); }
}).listen(4182, '127.0.0.1', () => console.log('Billing preview: http://127.0.0.1:4182'));
