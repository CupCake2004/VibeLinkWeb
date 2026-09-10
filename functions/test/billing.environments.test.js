const test = require('node:test');
const assert = require('node:assert/strict');
const { BILLING_ENVIRONMENTS, LIVE_BILLING_CODE_ENABLED, liveActivationReadiness } = require('../billing.environments');

test('Sandbox and Live billing have isolated external configuration and storage names', () => {
  const sandbox = BILLING_ENVIRONMENTS.sandbox;
  const live = BILLING_ENVIRONMENTS.live;
  for (const field of ['apiSecretName', 'webhookSecretName', 'monthlyPriceParameter', 'annualPriceParameter',
    'webhookFunction', 'accountCollection', 'entitlementCollection', 'transactionCollection',
    'inboxCollection', 'markerCollection', 'riskCollection']) {
    assert.notEqual(live[field], sandbox[field], field);
  }
  assert.equal(sandbox.livemode, false);
  assert.equal(live.livemode, true);
});

test('Live billing remains release-locked even when its future external checklist is complete', () => {
  assert.equal(LIVE_BILLING_CODE_ENABLED, false);
  const result = liveActivationReadiness({
    origin: 'https://vibelink.example',
    monthlyPriceId: 'price_live_monthly',
    annualPriceId: 'price_live_annual',
    apiSecretConfigured: true,
    webhookSecretConfigured: true,
    webhookDestinationConfigured: true,
    portalConfigured: true,
  });
  assert.equal(result.ready, false);
  assert.deepEqual(result.missing, ['code_release_lock']);
});

test('Live readiness reports every missing commercial dependency without accepting secrets', () => {
  const result = liveActivationReadiness();
  assert.equal(result.ready, false);
  for (const name of ['https_origin', 'monthly_price', 'annual_price', 'api_secret',
    'webhook_secret', 'webhook_destination', 'customer_portal']) assert.ok(result.missing.includes(name));
});
