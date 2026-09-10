const test = require('node:test');
const assert = require('node:assert/strict');
const { entitlement, invoiceRecord, validatePrice } = require('../billing.logic');
const prices = { monthly: 'price_month', annual: 'price_year' };
const subscription = (status = 'active') => ({ id: 'sub_1', status, items: { data: [{ price: { id: 'price_month' }, current_period_end: 2000 }] } });
test('only an active configured unexpired paid subscription grants Premium', () => {
  assert.equal(entitlement(subscription(), prices, 1000).adFree, true);
  for (const status of ['incomplete', 'past_due', 'unpaid', 'paused', 'trialing', 'canceled', 'incomplete_expired']) {
    assert.equal(entitlement(subscription(status), prices, 1000).premium, false, status);
  }
  assert.equal(entitlement(subscription(), prices, 2000000).premium, false);
  assert.equal(entitlement(subscription(), { monthly: 'other' }, 1000).premium, false);
  assert.equal(entitlement({ ...subscription(), pause_collection: {} }, prices, 1000).premium, false);
});
test('scheduled cancellation preserves access only through the paid period', () => {
  const value = entitlement({ ...subscription(), cancel_at_period_end: true }, prices, 1000);
  assert.equal(value.premium, true); assert.equal(value.cancelAtPeriodEnd, true);
});
test('advertised amount, currency, interval and Sandbox must all match', () => {
  const price = { active: true, livemode: false, currency: 'ron', unit_amount: 1999, recurring: { interval: 'month', interval_count: 1 } };
  assert.equal(validatePrice(price, 'monthly'), true);
  for (const change of [{ livemode: true }, { currency: 'eur' }, { unit_amount: 2000 }, { active: false }, { recurring: { interval: 'year', interval_count: 1 } }]) assert.equal(validatePrice({ ...price, ...change }, 'monthly'), false);
});
test('invoice records expose no payment credentials and reject untrusted links', () => {
  const record = invoiceRecord({ id: 'in_1', created: 10, amount_paid: 1999, amount_due: 1999, currency: 'ron', status: 'paid', hosted_invoice_url: 'https://evil.test', customer: 'private' });
  assert.equal(record.url, null); assert.equal(record.amount, 1999); assert.equal('customer' in record, false);
});
