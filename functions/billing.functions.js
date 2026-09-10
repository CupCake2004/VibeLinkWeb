"use strict";
const { randomUUID } = require("node:crypto");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { getFirestore } = require("firebase-admin/firestore");
const { requireActiveAuthenticatedRequest } = require("./account_state_guard");
const { config, stripeClient, stripeSecret } = require("./billing.config");
const { TERMINAL, validatePrice } = require("./billing.logic");
const options = { region: "us-central1", enforceAppCheck: true, secrets: [stripeSecret], timeoutSeconds: 120 };
const accountRef = (uid) => getFirestore().collection("billing_accounts").doc(uid);
const SANDBOX_TESTERS = "billing_sandbox_testers";

async function hasSandboxBillingAccess(request, uid, database = getFirestore()) {
  const claims = request.auth?.token || {};
  if (claims.admin === true || claims.billingSandboxTester === true) return true;

  const [tester, existingAccount] = await Promise.all([
    database.collection(SANDBOX_TESTERS).doc(uid).get(),
    database.collection("billing_accounts").doc(uid).get(),
  ]);
  if (tester.exists && tester.data()?.enabled === true) return true;

  // Preserve access for the accounts that completed the pre-gate Sandbox test.
  // New accounts must be explicitly allowlisted or receive the custom claim.
  return Boolean(existingAccount.data()?.customerId);
}

async function requireSandboxBillingAccess(request, uid, settings, database = getFirestore()) {
  if (settings.mode !== "sandbox") return;
  if (await hasSandboxBillingAccess(request, uid, database)) return;
  throw new HttpsError("permission-denied", "Stripe Sandbox is restricted to approved test accounts.");
}

function requireEnabled() {
  const settings = config();
  if (!settings.enabled) throw new HttpsError("failed-precondition", "Premium purchases are not available yet.");
  const url = new URL(settings.origin);
  if (url.protocol !== "https:" || url.pathname !== "/" || url.search || url.hash) throw new Error("Invalid billing origin");
  return settings;
}
// Shared by checkout, portal and deletion: one external mutation per account at a time.
async function withBillingLock(uid, action) {
  const db = getFirestore(), ref = accountRef(uid), token = randomUUID();
  await db.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data() || {};
    if (data.lockUntil > Date.now()) throw new HttpsError("aborted", "Another billing action is in progress. Please retry.");
    tx.set(ref, { lockToken: token, lockUntil: Date.now() + 180000 }, { merge: true });
  });
  try { return await action(ref); }
  finally { await db.runTransaction(async (tx) => {
    if ((await tx.get(ref)).data()?.lockToken === token) tx.set(ref, { lockUntil: 0 }, { merge: true });
  }); }
}
const getBillingConfiguration = onCall({ region: "us-central1", enforceAppCheck: true }, async (request) => {
  const uid = await requireActiveAuthenticatedRequest(request), settings = config();
  const eligible = settings.enabled && (settings.mode !== "sandbox"
    || await hasSandboxBillingAccess(request, uid));
  return { enabled: eligible, mode: settings.mode };
});
const createCheckoutSession = onCall(options, async (request) => {
  const uid = await requireActiveAuthenticatedRequest(request), settings = requireEnabled();
  await requireSandboxBillingAccess(request, uid, settings);
  const plan = request.data?.plan;
  if (!["monthly", "annual"].includes(plan) || !settings.prices[plan]) throw new HttpsError("invalid-argument", "Select a configured plan.");
  const stripe = stripeClient();
  return withBillingLock(uid, async (ref) => {
    await requireActiveAuthenticatedRequest(request);
    let account = (await ref.get()).data() || {};
    if (account.deletionRequested) throw new HttpsError("failed-precondition", "Account deletion has stopped billing. Contact support before restarting.");
    if (account.billingRiskHold?.active === true) throw new HttpsError("failed-precondition", "Billing is restricted after a payment risk event. Contact support.");
    if (!account.customerId) {
      const customer = await stripe.customers.create({ metadata: { uid } }, { idempotencyKey: `billing-customer-${uid}` });
      await ref.set({ customerId: customer.id }, { merge: true });
      account.customerId = customer.id;
    }
    const subscriptions = await stripe.subscriptions.list({ customer: account.customerId, status: "all", limit: 100 });
    if (subscriptions.data.some((s) => !TERMINAL.has(s.status)) || subscriptions.has_more) {
      throw new HttpsError("already-exists", "An existing subscription needs to be managed in Billing.");
    }
    if (account.checkoutId) {
      const existing = await stripe.checkout.sessions.retrieve(account.checkoutId);
      if (existing.status === "open") {
        if (account.checkoutPlan === plan) return { url: existing.url };
        await stripe.checkout.sessions.expire(existing.id);
      }
      if (existing.status === "complete" && !subscriptions.data.some((s) => s.id === existing.subscription && TERMINAL.has(s.status))) {
        throw new HttpsError("failed-precondition", "Payment is being confirmed. Please retry shortly.");
      }
    }
    const price = await stripe.prices.retrieve(settings.prices[plan]);
    if (!validatePrice(price, plan)) throw new HttpsError("failed-precondition", "The configured price does not match the advertised plan.");
    // Persist the key BEFORE Stripe: an interrupted invocation can recover the same session.
    let attempt = account.checkoutAttempt;
    if (!attempt || account.checkoutId) {
      attempt = randomUUID();
      await ref.set({ checkoutAttempt: attempt, checkoutPlan: plan, checkoutId: null }, { merge: true });
    } else if (account.checkoutPlan !== plan) {
      throw new HttpsError("failed-precondition", "Retry the previously selected plan first.");
    }
    const session = await stripe.checkout.sessions.create({ customer: account.customerId, mode: "subscription",
      payment_method_types: ["card"], line_items: [{ price: settings.prices[plan], quantity: 1 }],
      client_reference_id: uid, subscription_data: { metadata: { uid } },
      success_url: `${settings.origin}/app/app.html?billing_return=success`,
      cancel_url: `${settings.origin}/app/app.html?billing_return=cancel`,
    }, { idempotencyKey: `checkout-${uid}-${attempt}` });
    await ref.set({ checkoutId: session.id }, { merge: true });
    return { url: session.url };
  });
});
const createBillingPortalSession = onCall(options, async (request) => {
  const uid = await requireActiveAuthenticatedRequest(request), settings = requireEnabled();
  await requireSandboxBillingAccess(request, uid, settings);
  return withBillingLock(uid, async (ref) => {
    const account = (await ref.get()).data();
    if (!account?.customerId || account.deletionRequested) throw new HttpsError("failed-precondition", "No manageable billing account.");
    const session = await stripeClient().billingPortal.sessions.create({ customer: account.customerId,
      return_url: `${settings.origin}/app/app.html?billing_return=portal` });
    return { url: session.url };
  });
});
async function stopBillingForDeletion(uid, { final = false } = {}) {
  await withBillingLock(uid, async (ref) => {
    // Keep this tombstone even if cancellation fails: checkout stays blocked on retry.
    await ref.set({ deletionRequested: true, ...(final ? { deletionFinal: true } : {}) }, { merge: true });
    const account = (await ref.get()).data();
    if (!account.customerId) return;
    const stripe = stripeClient();
    for await (const session of stripe.checkout.sessions.list({ customer: account.customerId, status: 'open', limit: 100 })) {
      await stripe.checkout.sessions.expire(session.id);
    }
    for await (const sub of stripe.subscriptions.list({ customer: account.customerId, status: "all", limit: 100 })) {
      if (TERMINAL.has(sub.status)) continue;
      if (final || sub.status === 'incomplete') await stripe.subscriptions.cancel(sub.id, { prorate: false, invoice_now: false });
      else await stripe.subscriptions.update(sub.id, { cancel_at_period_end: true });
    }
  });
}
module.exports = {
  SANDBOX_TESTERS,
  createBillingPortalSession,
  createCheckoutSession,
  getBillingConfiguration,
  hasSandboxBillingAccess,
  requireSandboxBillingAccess,
  stopBillingForDeletion,
  withBillingLock,
};
