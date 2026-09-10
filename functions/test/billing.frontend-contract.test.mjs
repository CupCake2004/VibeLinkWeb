import test from 'node:test';
import assert from 'node:assert/strict';
import { createBillingState } from '../../frontend/billing/billing.state.js';
import { billingView, billingUrl } from '../../frontend/billing/billing.logic.js';
import { evaluateAdRequest } from '../../frontend/ads/adsense.policy.mjs';
import { readFileSync } from 'node:fs';
const read = (relative) => readFileSync(new URL(relative, import.meta.url), 'utf8');
test('switching account drops entitlement and ignores queued old snapshots', async () => {
  let auth; const watches = [];
  const client = { auth: (fn) => { auth = fn; return () => {}; }, configuration: async () => ({ enabled: true }),
    watch: (_, fn) => { watches.push(fn); return () => {}; }, transactions: () => () => {} };
  const state = createBillingState(client), stop = state.subscribe(() => {});
  await auth({ uid: 'alice' }); watches[0]({ premium: true }, true);
  await auth({ uid: 'bob' }); watches[0]({ premium: true }, true);
  assert.equal(state.getState().entitlement, null); assert.equal(state.getState().uid, 'bob'); stop();
});
test('URL returns and expired periods cannot grant client Premium', () => {
  assert.equal(billingView({ ready: true, billing_return: 'success' }).active, false);
  assert.equal(billingView({ ready: true, entitlement: { premium: true, adFree: true, status: 'active', periodEnd: 100 } }, 100).active, false);
  assert.equal(billingUrl('https://checkout.stripe.com.evil.test', 'checkout'), null);
  assert.equal(billingUrl('javascript:alert(1)', 'portal'), null);
});
test('billing documents are owner-readable and never browser-writable', () => {
  const rules = readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');
  for (const name of ['subscription_entitlements', 'billing_transactions']) {
    const section = rules.slice(rules.indexOf(`match /${name}`));
    assert.match(section, /allow read: if isOwner\(userId\)/); assert.match(section, /allow write: if false/);
  }
  for (const name of ['billing_accounts', 'billing_sandbox_testers', 'billing_webhook_inbox',
    'billing_webhook_events', 'billing_risk_events']) {
    const section = rules.slice(rules.indexOf(`match /${name}`), rules.indexOf(`match /${name}`) + 140);
    assert.match(section, /allow read, write: if false/, `${name} must remain server-only`);
  }
});
test('Premium and unknown billing state block otherwise eligible advertisements', () => {
  const config = { siteApproved: true, privacyReviewed: true, consentMessagePublished: true, autoAdsDisabled: true,
    allowedHosts: ['example.test'], publisherId: 'ca-pub-1234567890123456', slots: { feed: '1234567890' }, contentPaths: ['/community/feed'], minPosts: 1 };
  const context = { location: { protocol: 'https:', hostname: 'example.test', pathname: '/community/feed' },
    uid: 'alice', isAnonymous: false, isAdult: true, accountActive: true, preferencesReady: true,
    surface: 'content-feed', reviewedContent: true, postCount: 3, consent: { ready: true, adsAllowed: true }, billingReady: true };
  assert.equal(evaluateAdRequest(config, context).allowed, true);
  assert.equal(evaluateAdRequest(config, { ...context, adFree: true }).reason, 'premium-ad-free');
  assert.equal(evaluateAdRequest(config, { ...context, billingReady: false }).reason, 'billing-pending');
});

test('the public Stripe catalog matches the two advertised RON plans and the Sandbox backend is connected', () => {
  const serverConfig = read('../billing.config.js');
  const frontendConfig = read('../../frontend/billing/billing.config.js');
  const premium = read('../../frontend/premium/premium.html');
  assert.match(serverConfig, /price_1UCOPuLpZ6u7FotKaZwtctXD/);
  assert.match(serverConfig, /price_1UCOSSLpZ6u7FotKtmCujAsd/);
  assert.match(premium, /data-plan="monthly"[\s\S]*?19,99/);
  assert.match(premium, /data-plan="annual"[\s\S]*?199,99/);
  assert.match(frontendConfig, /BILLING_BACKEND_DEPLOYED\s*=\s*true/);
});

test('Premium and the four billing destinations have distinct production layouts', () => {
  const premium = read('../../frontend/premium/premium.html');
  const payments = read('../../frontend/advanced_settings/payments_subscriptions/payments_subscriptions.html');
  const current = read('../../frontend/advanced_settings/payments_subscriptions/current_subscription/current_subscription.html');
  const methods = read('../../frontend/advanced_settings/payments_subscriptions/payment_methods/payment_methods.html');
  const history = read('../../frontend/advanced_settings/payments_subscriptions/transaction_history/transaction_history.html');
  const manage = read('../../frontend/advanced_settings/payments_subscriptions/manage_subscription/manage_subscription.html');
  const css = read('../../frontend/premium/premium.style.css');
  assert.match(premium, /premium-options[\s\S]*premium-plan--featured/);
  assert.match(css, /grid-template-columns:\s*repeat\(2/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*grid-template-columns:\s*1fr/);
  assert.match(current, /billing_benefits_title[\s\S]*billing_timeline_title/);
  assert.match(methods, /billing-card-visual[\s\S]*billing_security_title/);
  assert.match(history, /billing-history-summary[\s\S]*data-billing-transactions/);
  assert.match(manage, /billing_manage_plan_title[\s\S]*billing_manage_renewal_title/);
  for (const html of [payments, current, methods, history, manage]) {
    assert.match(html, /class="[^"]*billing-tooltip-wrap[^"]*advanced-settings-tooltip[^"]*"[\s\S]*class="[^"]*billing-info[^"]*advanced-settings-tooltip__button[^"]*"[\s\S]*fa-info[\s\S]*class="[^"]*billing-tooltip[^"]*advanced-settings-tooltip__bubble[^"]*"/);
    assert.match(html, /data-billing-info/);
  }
  for (const html of [current, methods, history, manage]) {
    assert.match(html, /data-settings-back/);
    assert.doesNotMatch(html, /data-billing-availability/);
  }
  assert.doesNotMatch([premium, current, methods, history, manage].join('\n'), /Stripe Sandbox|Test payments only|Billing mode/);
});

test('billing navigation preserves the open Settings drawer transition', () => {
  const navigation = read('../../frontend/billing/billing.navigation.js');
  assert.match(navigation, /drawer\?\.classList\.contains\('is-open'\)/);
  assert.match(navigation, /window\.openSettingsSubpage\(/);
  assert.match(navigation, /activeLayer\.dataset\.settingsModule/);
});

test('every concrete billing interface key exists in English and Romanian', () => {
  const source = [
    read('../../frontend/premium/premium.html'),
    read('../../frontend/advanced_settings/payments_subscriptions/current_subscription/current_subscription.html'),
    read('../../frontend/advanced_settings/payments_subscriptions/payment_methods/payment_methods.html'),
    read('../../frontend/advanced_settings/payments_subscriptions/transaction_history/transaction_history.html'),
    read('../../frontend/advanced_settings/payments_subscriptions/manage_subscription/manage_subscription.html'),
  ].join('\n');
  const language = read('../../frontend/themes/language_manager.script.js');
  const keys = new Set([...source.matchAll(/data-i18n(?:-aria-label)?="([^"]+)"/g)].map((match) => match[1]));
  for (const key of keys) {
    const occurrences = language.match(new RegExp(`"${key}"\\s*:`, 'g')) || [];
    assert.equal(occurrences.length, 2, `missing EN/RO billing translation for ${key}`);
  }
});
