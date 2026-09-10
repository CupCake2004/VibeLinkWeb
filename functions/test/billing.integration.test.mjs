import test from 'node:test';
import assert from 'node:assert/strict';
import fixture from './fixtures/billing.cjs';
const { database, loadBilling } = fixture;
const request = { auth: { uid: 'alice', token: { billingSandboxTester: true } }, data: { plan: 'monthly' } };
function setup(overrides) {
  const db = database(); let sessions = 0;
  const stripe = { customers: { create: async () => ({ id: 'cus_a' }) }, subscriptions: { list: async () => ({ data: [] }) },
    prices: { retrieve: async () => ({ active: true, livemode: false, currency: 'ron', unit_amount: 1999, recurring: { interval: 'month', interval_count: 1 } }) },
    checkout: { sessions: { create: async () => { sessions++; return { id: 'cs_1', url: 'https://checkout.stripe.com/test' }; },
      retrieve: async () => ({ id: 'cs_1', status: 'open', url: 'https://checkout.stripe.com/test' }) } } };
  return { db, stripe, api: loadBilling(db, stripe, overrides), get sessions() { return sessions; } };
}
test('checkout retries reuse one open session', async () => {
  const f = setup(); await f.api.createCheckoutSession(request); await f.api.createCheckoutSession(request); assert.equal(f.sessions, 1);
});
test('concurrent checkout requests cannot create duplicate subscriptions', async () => {
  const f = setup(); await Promise.allSettled([f.api.createCheckoutSession(request), f.api.createCheckoutSession(request)]); assert.equal(f.sessions, 1);
});
test('disabled checkout, signed-out requests and existing subscriptions are rejected', async () => {
  await assert.rejects(setup({ enabled: false }).api.createCheckoutSession(request));
  await assert.rejects(setup().api.createCheckoutSession({ data: request.data }));
  const f = setup(); f.stripe.subscriptions.list = async () => ({ data: [{ status: 'past_due' }] });
  await assert.rejects(f.api.createCheckoutSession(request)); assert.equal(f.sessions, 0);
});
test('Sandbox checkout is hidden from new public accounts and remains available to approved testers', async () => {
  const f = setup();
  const publicRequest = { auth: { uid: 'public-user', token: {} }, data: { plan: 'monthly' } };
  assert.deepEqual(await f.api.getBillingConfiguration(publicRequest), { enabled: false, mode: 'sandbox' });
  await assert.rejects(f.api.createCheckoutSession(publicRequest), (error) => error.code === 'permission-denied');

  f.db.values.set('billing_sandbox_testers/approved-user', { enabled: true });
  const approvedRequest = { auth: { uid: 'approved-user', token: {} }, data: { plan: 'monthly' } };
  assert.deepEqual(await f.api.getBillingConfiguration(approvedRequest), { enabled: true, mode: 'sandbox' });
  await f.api.createCheckoutSession(approvedRequest);
});
test('an existing pre-gate Sandbox billing account keeps portal and checkout access', async () => {
  const f = setup();
  f.db.values.set('billing_accounts/legacy-tester', { customerId: 'cus_legacy' });
  const legacy = { auth: { uid: 'legacy-tester', token: {} }, data: { plan: 'monthly' } };
  assert.deepEqual(await f.api.getBillingConfiguration(legacy), { enabled: true, mode: 'sandbox' });
});
test('deletion blocks future checkout even for a free account', async () => {
  const f = setup(); await f.api.stopBillingForDeletion('alice');
  await assert.rejects(f.api.createCheckoutSession(request)); assert.equal(f.sessions, 0);
});
test('deletion expires open checkout and stops renewal before returning', async () => {
  const f = setup(), calls = []; f.db.values.set('billing_accounts/alice', { customerId: 'cus_a' });
  f.stripe.checkout.sessions.list = async function* () { yield { id: 'cs_open' }; };
  f.stripe.checkout.sessions.expire = async (id) => calls.push(id);
  f.stripe.subscriptions.list = async function* () { yield { id: 'sub_active', status: 'active' }; yield { id: 'sub_old', status: 'canceled' }; };
  f.stripe.subscriptions.cancel = async (id) => calls.push(id);
  f.stripe.subscriptions.update = async (id, options) => { assert.equal(options.cancel_at_period_end, true); calls.push(id); };
  await f.api.stopBillingForDeletion('alice'); assert.deepEqual(calls, ['cs_open', 'sub_active']);
});
test('final deletion cancels subscriptions and fails closed on Stripe error', async () => {
  const f = setup(); f.db.values.set('billing_accounts/alice', { customerId: 'cus_a' });
  f.stripe.checkout.sessions.list = async function* () {};
  f.stripe.subscriptions.list = async function* () { yield { id: 'sub_a', status: 'active' }; };
  f.stripe.subscriptions.cancel = async () => { throw Error('Stripe unavailable'); };
  await assert.rejects(f.api.stopBillingForDeletion('alice', { final: true }));
  assert.equal(f.db.values.get('billing_accounts/alice').deletionFinal, true);
  await assert.rejects(f.api.createCheckoutSession(request));
});
