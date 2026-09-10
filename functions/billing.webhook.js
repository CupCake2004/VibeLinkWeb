"use strict";
const { onRequest } = require("firebase-functions/v2/https");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { FieldValue, getFirestore } = require("firebase-admin/firestore");
const { logger } = require("firebase-functions");
const { config, stripeClient, stripeSecret, webhookSecret } = require("./billing.config");
const { entitlement, invoiceRecord, objectId, TERMINAL } = require("./billing.logic");
const { withBillingLock } = require("./billing.functions");
const EVENTS = new Set(["checkout.session.completed", "checkout.session.expired",
  "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted",
  "invoice.paid", "invoice.payment_failed", "invoice.payment_action_required", "invoice.updated",
  "payment_method.attached", "payment_method.detached", "customer.updated", "charge.refunded",
  "charge.dispute.created", "charge.dispute.closed", "radar.early_fraud_warning.created"]);
const EVENT_INBOX = "billing_webhook_inbox";
const EVENT_MARKERS = "billing_webhook_events";
const RISK_EVENTS = "billing_risk_events";
const RISK_EVENT_TYPES = new Set([
  "charge.dispute.created",
  "charge.dispute.closed",
  "radar.early_fraud_warning.created",
]);

async function resolveRiskEvent(event, stripe) {
  if (!RISK_EVENT_TYPES.has(event.type)) return null;
  const object = event.data.object || {};
  const chargeId = objectId(object.charge);
  let status = event.type === "radar.early_fraud_warning.created" ? "early_fraud_warning" : "open";
  if (event.type === "charge.dispute.closed") {
    const dispute = await stripe.disputes.retrieve(object.id);
    status = String(dispute.status || "closed");
  }
  return {
    active: event.type !== "charge.dispute.closed" || status !== "won",
    chargeId,
    created: Number(event.created || 0) * 1000,
    eventId: event.id,
    kind: event.type.startsWith("charge.dispute") ? "dispute" : "early_fraud_warning",
    mode: "sandbox",
    resourceId: objectId(object),
    status,
  };
}

async function processBillingEvent(event, { db, stripe, prices, lock = withBillingLock }) {
  if (event.livemode !== false) throw new Error("Live events are not accepted");
  if (!EVENTS.has(event.type)) return;
  const eventObject = event.data.object || {};
  const relatedChargeId = objectId(eventObject.charge);
  let customerId = objectId(eventObject.customer) || (event.type === "customer.updated" ? eventObject.id : null);
  if (!customerId && relatedChargeId && RISK_EVENT_TYPES.has(event.type)) {
    const charge = await stripe.charges.retrieve(relatedChargeId);
    customerId = objectId(charge.customer);
  }
  if (!customerId) return;
  const accounts = await db.collection("billing_accounts").where("customerId", "==", customerId).limit(1).get();
  if (accounts.empty) return; // Never trust a UID supplied in an event's metadata.
  const ref = accounts.docs[0].ref, uid = accounts.docs[0].id;
  await lock(uid, async () => {
    const marker = db.collection(EVENT_MARKERS).doc(event.id);
    if ((await marker.get()).exists) return;
    // Retrieve current Stripe state under the same lock as checkout/deletion.
    // Delayed events cannot restore an older subscription state.
    const subscriptions = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 100 });
    if (subscriptions.has_more) throw new Error("Billing account requires subscription reconciliation");
    const managed = subscriptions.data.filter((s) => s.items.data.some((i) => Object.values(prices).includes(objectId(i.price))));
    let current = managed.find((s) => !TERMINAL.has(s.status)) || managed.sort((a, b) => b.created - a.created)[0];
    const account = (await ref.get()).data();
    if (account.deletionRequested && current && !TERMINAL.has(current.status) && !current.cancel_at_period_end) {
      await stripe.subscriptions.cancel(current.id, { prorate: false, invoice_now: false });
      throw new Error("Late subscription canceled; retry to synchronize");
    }
    const riskEvent = await resolveRiskEvent(event, stripe);
    let riskHold = account.billingRiskHold || null;
    if (riskEvent) {
      riskHold = riskEvent.active ? {
        active: true,
        eventId: riskEvent.eventId,
        kind: riskEvent.kind,
        status: riskEvent.status,
        updatedAt: Date.now(),
      } : null;
      if (riskEvent.active && current && !TERMINAL.has(current.status)) {
        current = await stripe.subscriptions.cancel(current.id, { prorate: false, invoice_now: false });
      }
    }
    const state = current ? entitlement(current, prices) : { status: "free", premium: false, adFree: false, mode: "sandbox" };
    if (riskHold?.active) {
      state.premium = false;
      state.adFree = false;
      state.billingRestricted = true;
    }
    const customer = await stripe.customers.retrieve(customerId);
    const methodId = objectId(current?.default_payment_method) || objectId(customer.invoice_settings?.default_payment_method);
    const method = methodId ? await stripe.paymentMethods.retrieve(methodId) : null;
    state.paymentMethod = method?.card ? { brand: method.card.brand, last4: method.card.last4,
      expMonth: method.card.exp_month, expYear: method.card.exp_year } : null;
    const records = [];
    if (event.type.startsWith("invoice.")) {
      const invoice = await stripe.invoices.retrieve(event.data.object.id);
      records.push(invoiceRecord(invoice, prices));
    }
    if (event.type === "charge.refunded") {
      const charge = await stripe.charges.retrieve(event.data.object.id);
      records.push({ id: `refund_${charge.id}`, created: event.created * 1000, amount: -charge.amount_refunded,
        currency: charge.currency, status: charge.refunded ? "refunded" : "partially_refunded", url: null, mode: "sandbox" });
    }
    await db.runTransaction(async (tx) => {
      if ((await tx.get(marker)).exists) return;
      if (!account.deletionFinal) tx.set(db.collection("subscription_entitlements").doc(uid), state);
      for (const record of records) tx.set(db.collection("billing_transactions").doc(uid).collection("items").doc(record.id), record);
      if (riskEvent) {
        tx.set(ref, { billingRiskHold: riskHold }, { merge: true });
        tx.set(db.collection(RISK_EVENTS).doc(uid).collection("items").doc(event.id), riskEvent);
      }
      if (current && TERMINAL.has(current.status) && event.type === 'customer.subscription.deleted'
          && event.data.object.id === current.id) tx.set(ref, { checkoutId: null, checkoutAttempt: null }, { merge: true });
      tx.set(marker, { processedAt: Date.now(), type: event.type });
    });
  });
}

function queuedEventRecord(event) {
  const object = event?.data?.object || {};
  const customerId = objectId(object.customer)
    || (event.type === "customer.updated" ? objectId(object) : null);
  const relatedChargeId = objectId(object.charge);
  const resourceId = objectId(object);
  if ((!customerId && !relatedChargeId) || !resourceId) return null;
  const record = {
    type: event.type,
    created: Number(event.created) || 0,
    customerId,
    resourceId,
    attempts: 0,
    receivedAt: FieldValue.serverTimestamp(),
  };
  if (relatedChargeId) record.relatedChargeId = relatedChargeId;
  return record;
}

async function enqueueBillingEvent(event, db = getFirestore()) {
  if (!EVENTS.has(event.type)) return { queued: false, ignored: true };
  const record = queuedEventRecord(event);
  if (!record) return { queued: false, ignored: true };
  const marker = db.collection(EVENT_MARKERS).doc(event.id);
  const inbox = db.collection(EVENT_INBOX).doc(event.id);
  return db.runTransaction(async (tx) => {
    if ((await tx.get(marker)).exists) return { queued: false, duplicate: true };
    if ((await tx.get(inbox)).exists) return { queued: false, duplicate: true };
    tx.set(inbox, record);
    return { queued: true };
  });
}

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
async function processBillingEventWithRetry(event, dependencies, options = {}) {
  const attempts = Math.max(1, Number(options.attempts) || 10);
  const run = options.process || processBillingEvent;
  const pause = options.sleep || wait;
  const random = options.random || Math.random;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await run(event, dependencies);
    } catch (error) {
      if (error?.code !== "aborted" || attempt === attempts - 1) throw error;
      const base = Math.min(2500, 200 * (2 ** attempt));
      await pause(base + Math.floor(base * 0.35 * random()));
    }
  }
}

async function processQueuedBillingEvent(snapshot, dependencies) {
  const queued = snapshot.data() || {};
  const event = {
    id: snapshot.id,
    type: queued.type,
    livemode: false,
    created: Number(queued.created) || 0,
    data: { object: { id: queued.resourceId, customer: queued.customerId, charge: queued.relatedChargeId } },
  };
  try {
    await processBillingEventWithRetry(event, dependencies);
    await snapshot.ref.delete();
  } catch (error) {
    await snapshot.ref.set({
      attempts: FieldValue.increment(1),
      lastAttemptAt: FieldValue.serverTimestamp(),
      lastError: String(error?.code || error?.message || "processing-error").slice(0, 120),
    }, { merge: true });
    throw error;
  }
}

const processBillingWebhookEvent = onDocumentCreated({
  document: `${EVENT_INBOX}/{eventId}`,
  region: "europe-west1",
  secrets: [stripeSecret],
  retry: true,
  timeoutSeconds: 120,
  memory: "256MiB",
}, async (cloudEvent) => {
  if (!cloudEvent.data) return;
  await processQueuedBillingEvent(cloudEvent.data, {
    db: getFirestore(),
    stripe: stripeClient(),
    prices: config().prices,
  });
});

const billingWebhook = onRequest({ region: "us-central1", secrets: [stripeSecret, webhookSecret], timeoutSeconds: 120 }, async (req, res) => {
  if (req.method !== "POST") return res.status(405).send("Method not allowed");
  let event, stripe;
  try {
    stripe = stripeClient();
    event = stripe.webhooks.constructEvent(req.rawBody, req.headers["stripe-signature"], webhookSecret.value());
    if (event.livemode !== false) return res.status(400).send("Sandbox events only");
  } catch { return res.status(400).send("Invalid webhook signature or configuration"); }
  try {
    const result = await enqueueBillingEvent(event);
    logger.info("Stripe event accepted", { eventId: event.id, eventType: event.type, ...result });
    return res.status(200).send(result.queued ? "Queued" : "Received");
  } catch (error) {
    logger.error("Stripe event could not be queued", {
      eventId: event.id,
      eventType: event.type,
      error: String(error?.message || error),
    });
    return res.status(500).send("Retry required");
  }
});
module.exports = {
  billingWebhook,
  enqueueBillingEvent,
  EVENTS,
  RISK_EVENT_TYPES,
  processBillingEvent,
  processBillingEventWithRetry,
  processBillingWebhookEvent,
  processQueuedBillingEvent,
  queuedEventRecord,
  resolveRiskEvent,
};
