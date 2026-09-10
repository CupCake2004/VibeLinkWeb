"use strict";

// This file is a deployment blueprint, never a place for Stripe secret values.
// Sandbox remains the only executable billing environment in this release.
const LIVE_BILLING_CODE_ENABLED = false;

const BILLING_ENVIRONMENTS = Object.freeze({
  sandbox: Object.freeze({
    mode: "sandbox",
    livemode: false,
    apiSecretName: "STRIPE_SECRET_KEY",
    webhookSecretName: "STRIPE_WEBHOOK_SECRET",
    monthlyPriceParameter: "STRIPE_MONTHLY_PRICE_ID",
    annualPriceParameter: "STRIPE_ANNUAL_PRICE_ID",
    webhookFunction: "billingWebhook",
    accountCollection: "billing_accounts",
    entitlementCollection: "subscription_entitlements",
    transactionCollection: "billing_transactions",
    inboxCollection: "billing_webhook_inbox",
    markerCollection: "billing_webhook_events",
    riskCollection: "billing_risk_events",
  }),
  live: Object.freeze({
    mode: "live",
    livemode: true,
    apiSecretName: "STRIPE_LIVE_SECRET_KEY",
    webhookSecretName: "STRIPE_LIVE_WEBHOOK_SECRET",
    monthlyPriceParameter: "STRIPE_LIVE_MONTHLY_PRICE_ID",
    annualPriceParameter: "STRIPE_LIVE_ANNUAL_PRICE_ID",
    webhookFunction: "billingLiveWebhook",
    accountCollection: "billing_live_accounts",
    entitlementCollection: "subscription_live_entitlements",
    transactionCollection: "billing_live_transactions",
    inboxCollection: "billing_live_webhook_inbox",
    markerCollection: "billing_live_webhook_events",
    riskCollection: "billing_live_risk_events",
  }),
});

function liveActivationReadiness(values = {}) {
  const missing = [];
  if (!LIVE_BILLING_CODE_ENABLED) missing.push("code_release_lock");
  if (!/^https:\/\//.test(String(values.origin || ""))) missing.push("https_origin");
  if (!/^price_/.test(String(values.monthlyPriceId || ""))) missing.push("monthly_price");
  if (!/^price_/.test(String(values.annualPriceId || ""))) missing.push("annual_price");
  if (values.monthlyPriceId && values.monthlyPriceId === values.annualPriceId) missing.push("distinct_prices");
  if (values.apiSecretConfigured !== true) missing.push("api_secret");
  if (values.webhookSecretConfigured !== true) missing.push("webhook_secret");
  if (values.webhookDestinationConfigured !== true) missing.push("webhook_destination");
  if (values.portalConfigured !== true) missing.push("customer_portal");
  return { ready: missing.length === 0, missing };
}

module.exports = { BILLING_ENVIRONMENTS, LIVE_BILLING_CODE_ENABLED, liveActivationReadiness };
