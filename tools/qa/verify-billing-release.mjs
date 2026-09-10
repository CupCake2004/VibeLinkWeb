import { readFile, readdir } from 'node:fs/promises';
const origin = 'https://vibelink3-888ba.web.app';
const files = ['app/app.script.js', 'settings/settings.script.js', 'search/search.script.js',
  'themes/language_manager.script.js', 'ads/adsense.policy.mjs',
  'community/community.policy.mjs', 'community/community.runtime.mjs',
  'advanced_settings/account_ownership/deactivation/deactivation.html',
  'advanced_settings/account_ownership/deletion/deletion.html',
  'advanced_settings/payments_subscriptions/payments_subscriptions.html',
  'advanced_settings/payments_subscriptions/payments_subscriptions.script.js',
  'advanced_settings/payments_subscriptions/payments_subscriptions.style.css'];
for (const folder of ['billing', 'premium', ...['current_subscription', 'payment_methods', 'transaction_history', 'manage_subscription'].map(s => `advanced_settings/payments_subscriptions/${s}`)]) {
  for (const file of await readdir(`frontend/${folder}`)) files.push(`${folder}/${file}`);
}
const normalize = text => text.replace(/\r\n/g, '\n');
const mismatches = [];
for (let index = 0; index < files.length; index += 4) {
  const results = await Promise.allSettled(files.slice(index, index + 4).map(async file => {
    const response = await fetch(`${origin}/${file}`, { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(20000) });
    if (!response.ok || normalize(await response.text()) !== normalize(await readFile(`frontend/${file}`, 'utf8'))) mismatches.push(file);
  }));
  for (const result of results) if (result.status === 'rejected') throw result.reason;
}
console.log(JSON.stringify({ origin, checked: files.length, mismatches }, null, 2));
if (mismatches.length) process.exitCode = 1;
