"use strict";
const { defineSecret, defineString, defineBoolean } = require("firebase-functions/params");
const { BILLING_ENVIRONMENTS } = require("./billing.environments");
const stripeSecret = defineSecret("STRIPE_SECRET_KEY");
const webhookSecret = defineSecret("STRIPE_WEBHOOK_SECRET");
const enabled = defineBoolean("BILLING_SANDBOX_ENABLED", { default: false });
const origin = defineString("BILLING_APP_ORIGIN", { default: "https://vibelink3-888ba.web.app" });
// Price identifiers are public catalog references. Secrets remain in Firebase Secret Manager.
const monthly = defineString("STRIPE_MONTHLY_PRICE_ID", { default: "price_1UCOPuLpZ6u7FotKaZwtctXD" });
const annual = defineString("STRIPE_ANNUAL_PRICE_ID", { default: "price_1UCOSSLpZ6u7FotKtmCujAsd" });
function config() {
  return { enabled: enabled.value(), mode: BILLING_ENVIRONMENTS.sandbox.mode, origin: origin.value(), prices: { monthly: monthly.value(), annual: annual.value() } };
}
function stripeClient() {
  const key = stripeSecret.value();
  // This release deliberately cannot process live payments.
  if (!/^sk_test_/.test(key)) throw new Error("A Stripe Sandbox secret key is required.");
  const Stripe = require("stripe");
  return new Stripe(key, { maxNetworkRetries: 2, timeout: 20000 });
}
module.exports = { config, stripeClient, stripeSecret, webhookSecret };
