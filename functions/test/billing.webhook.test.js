const test = require('node:test');
const assert = require('node:assert/strict');
const Stripe = require('stripe');
const { database } = require('./fixtures/billing.cjs');
const {
  enqueueBillingEvent,
  processBillingEvent,
  processBillingEventWithRetry,
  processQueuedBillingEvent,
  queuedEventRecord,
} = require('../billing.webhook');
const prices = { monthly: 'price_month', annual: 'price_year' };
function fixture() {
  const db = database(); db.values.set('billing_accounts/alice', { customerId: 'cus_a' });
  const subscription = { id: 'sub_1', status: 'active', created: 100, items: { data: [{ price: 'price_month', current_period_end: Math.floor(Date.now() / 1000) + 3600 }] } };
  let retrieves = 0;
  const stripe = { subscriptions: { list: async () => { retrieves++; return { data: [subscription] }; } },
    customers: { retrieve: async () => ({ invoice_settings: {} }) },
    invoices: { retrieve: async () => ({ id: 'in_1', created: 100, amount_paid: 1999, amount_due: 1999, currency: 'ron', status: 'paid' }) },
    charges: { retrieve: async () => ({ id: 'ch_1', customer: 'cus_a' }) },
    disputes: { retrieve: async () => ({ id: 'dp_1', status: 'won', charge: 'ch_1' }) } };
  const event = { id: 'evt_1', type: 'invoice.paid', livemode: false, data: { object: { id: 'in_1', customer: 'cus_a', metadata: { uid: 'victim' } } } };
  return { db, stripe, subscription, event, get retrieves() { return retrieves; }, run: (e = event) => processBillingEvent(e, { db, stripe, prices, lock: (_, fn) => fn() }) };
}
test('Stripe signatures reject tampered raw payloads', () => {
  const stripe = new Stripe('sk_test_synthetic'); const payload = JSON.stringify({ id: 'evt_test' }), secret = 'whsec_synthetic';
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
  assert.equal(stripe.webhooks.constructEvent(payload, header, secret).id, 'evt_test');
  assert.throws(() => stripe.webhooks.constructEvent(payload + ' ', header, secret));
});
test('the HTTP webhook queues only a minimal server-side event envelope', async () => {
  const f = fixture();
  const record = queuedEventRecord(f.event);
  assert.deepEqual(Object.keys(record).sort(), [
    'attempts', 'created', 'customerId', 'receivedAt', 'resourceId', 'type',
  ]);
  assert.equal(JSON.stringify(record).includes('victim'), false);
  assert.deepEqual(await enqueueBillingEvent(f.event, f.db), { queued: true });
  assert.deepEqual(await enqueueBillingEvent(f.event, f.db), { queued: false, duplicate: true });
  assert.equal(f.db.values.get('billing_webhook_inbox/evt_1').customerId, 'cus_a');
});
test('the asynchronous worker absorbs temporary account-lock contention', async () => {
  let calls = 0; const delays = [];
  const process = async () => {
    calls += 1;
    if (calls < 3) throw Object.assign(new Error('busy'), { code: 'aborted' });
    return 'processed';
  };
  const result = await processBillingEventWithRetry({}, {}, {
    process,
    sleep: async (milliseconds) => delays.push(milliseconds),
    random: () => 0,
  });
  assert.equal(result, 'processed');
  assert.equal(calls, 3);
  assert.deepEqual(delays, [200, 400]);
});
test('the asynchronous worker does not hide permanent processing failures', async () => {
  let calls = 0;
  await assert.rejects(processBillingEventWithRetry({}, {}, {
    process: async () => { calls += 1; throw new Error('Stripe unavailable'); },
    sleep: async () => assert.fail('permanent errors must not wait'),
  }), /Stripe unavailable/);
  assert.equal(calls, 1);
});
test('the asynchronous worker processes and removes a durable inbox event', async () => {
  const f = fixture();
  const ref = f.db.collection('billing_webhook_inbox').doc(f.event.id);
  await ref.set(queuedEventRecord(f.event));
  await processQueuedBillingEvent(await ref.get(), {
    db: f.db,
    stripe: f.stripe,
    prices,
    lock: (_, action) => action(),
  });
  assert.equal(f.db.values.has('billing_webhook_inbox/evt_1'), false);
  assert.equal(f.db.values.has('billing_webhook_events/evt_1'), true);
  assert.equal(f.db.values.get('subscription_entitlements/alice').premium, true);
});
test('paid webhook uses server customer mapping, stores invoice and deduplicates', async () => {
  const f = fixture(); await f.run(); await f.run();
  assert.equal(f.retrieves, 1);
  assert.equal(f.db.values.get('subscription_entitlements/alice').premium, true);
  assert.equal(f.db.values.has('subscription_entitlements/victim'), false);
  assert.equal(f.db.values.get('billing_transactions/alice/items/in_1').amount, 1999);
});
test('delayed paid event cannot resurrect canceled subscription', async () => {
  const f = fixture(); f.subscription.status = 'canceled'; await f.run();
  assert.equal(f.db.values.get('subscription_entitlements/alice').premium, false);
});
test('failed processing remains retryable and live events cannot write', async () => {
  const f = fixture(); f.stripe.invoices.retrieve = async () => { throw new Error('offline'); };
  await assert.rejects(f.run()); assert.equal(f.db.values.has('billing_webhook_events/evt_1'), false);
  await assert.rejects(f.run({ ...f.event, livemode: true }));
});
test('payment failure revokes benefits and retains current status', async () => {
  const f = fixture(); f.subscription.status = 'past_due'; await f.run({ ...f.event, type: 'invoice.payment_failed' });
  assert.equal(f.db.values.get('subscription_entitlements/alice').adFree, false);
});
test('late invoice after final deletion retains invoice without recreating entitlement', async () => {
  const f = fixture(); f.subscription.status = 'canceled';
  f.db.values.set('billing_accounts/alice', { customerId: 'cus_a', deletionRequested: true, deletionFinal: true });
  await f.run(); assert.equal(f.db.values.has('subscription_entitlements/alice'), false);
  assert.equal(f.db.values.has('billing_transactions/alice/items/in_1'), true);
});
test('a dispute revokes Premium, cancels renewal and places a server-only risk hold', async () => {
  const f = fixture(); let canceled = 0;
  f.stripe.subscriptions.cancel = async () => {
    canceled += 1;
    return { ...f.subscription, status: 'canceled' };
  };
  const event = { id: 'evt_dispute', type: 'charge.dispute.created', livemode: false, created: 200,
    data: { object: { id: 'dp_1', charge: 'ch_1' } } };
  const queued = queuedEventRecord(event);
  assert.equal(queued.customerId, null);
  assert.equal(queued.relatedChargeId, 'ch_1');
  await f.run(event);
  assert.equal(canceled, 1);
  assert.equal(f.db.values.get('subscription_entitlements/alice').premium, false);
  assert.equal(f.db.values.get('billing_accounts/alice').billingRiskHold.active, true);
  assert.equal(f.db.values.get('billing_risk_events/alice/items/evt_dispute').kind, 'dispute');
});
test('an early fraud warning blocks access and a won dispute clears the checkout hold', async () => {
  const f = fixture();
  f.stripe.subscriptions.cancel = async () => ({ ...f.subscription, status: 'canceled' });
  await f.run({ id: 'evt_warning', type: 'radar.early_fraud_warning.created', livemode: false, created: 201,
    data: { object: { id: 'issfr_1', charge: 'ch_1' } } });
  assert.equal(f.db.values.get('billing_accounts/alice').billingRiskHold.kind, 'early_fraud_warning');
  await f.run({ id: 'evt_closed', type: 'charge.dispute.closed', livemode: false, created: 202,
    data: { object: { id: 'dp_1', charge: 'ch_1' } } });
  assert.equal(f.db.values.get('billing_accounts/alice').billingRiskHold, null);
});
