"use strict";
const TERMINAL = new Set(["canceled", "incomplete_expired"]);
const objectId = (value) => typeof value === "string" ? value : value?.id || null;
function entitlement(subscription, prices, now = Date.now()) {
  const items = subscription.items?.data || [];
  const item = items.length === 1 ? items[0] : null;
  const plan = Object.keys(prices).find((key) => prices[key] && prices[key] === objectId(item?.price)) || null;
  const periodEnd = Number(item?.current_period_end || subscription.current_period_end || 0) * 1000;
  const active = Boolean(plan && subscription.status === "active" && periodEnd > now && !subscription.pause_collection);
  return { plan, status: subscription.status, premium: active, adFree: active, periodEnd,
    cancelAtPeriodEnd: subscription.cancel_at_period_end === true || Boolean(subscription.cancel_at),
    subscriptionId: subscription.id, mode: "sandbox", updatedAt: now };
}
function safeStripeUrl(value, hosts = ["invoice.stripe.com", "pay.stripe.com", "payments.stripe.com"]) {
  try { const url = new URL(value); return url.protocol === "https:" && hosts.includes(url.hostname) ? url.href : null; } catch { return null; }
}
function invoiceRecord(invoice, prices = {}) {
  const invoicePrices = (invoice.lines?.data || []).map((line) => objectId(line.pricing?.price_details?.price || line.price));
  const plan = Object.keys(prices).find((key) => prices[key] && invoicePrices.includes(prices[key])) || null;
  return { id: invoice.id, created: invoice.created * 1000, amount: invoice.status === 'paid' ? invoice.amount_paid : invoice.amount_due, plan,
    amountDue: invoice.amount_due, currency: invoice.currency, status: invoice.status,
    url: safeStripeUrl(invoice.hosted_invoice_url), mode: "sandbox" };
}
function validatePrice(price, plan) {
  return price.active === true && price.livemode === false && price.currency === "ron"
    && price.unit_amount === (plan === "monthly" ? 1999 : 19999)
    && price.recurring?.interval === (plan === "monthly" ? "month" : "year")
    && price.recurring?.interval_count === 1;
}
module.exports = { TERMINAL, objectId, entitlement, safeStripeUrl, invoiceRecord, validatePrice };
