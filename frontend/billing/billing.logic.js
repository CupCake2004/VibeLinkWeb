export function billingView(state, now = Date.now()) {
  const data = state.entitlement || {};
  const active = data.premium === true && data.adFree === true && data.status === 'active' && data.periodEnd > now;
  const labels = { free: 'Free account', active: 'Active', incomplete: 'Payment pending', past_due: 'Payment failed',
    unpaid: 'Payment failed', canceled: 'Expired', incomplete_expired: 'Expired', paused: 'Paused', trialing: 'Trial' };
  return { active, hasSubscription: Boolean(data.subscriptionId) && !['canceled', 'incomplete_expired'].includes(data.status),
    label: state.error ? 'Unable to load billing' : !state.ready ? 'Loading billing…'
      : active && data.cancelAtPeriodEnd ? 'Cancellation scheduled'
      : data.status === 'active' && !active ? 'Expired' : labels[data.status] || 'Free account',
    plan: active ? `VibeLink Premium · ${data.plan === 'annual' ? 'Annual' : 'Monthly'}` : 'VibeLink Free' };
}
export function billingUrl(value, type) {
  try { const url = new URL(value); return url.protocol === 'https:' && (type === 'checkout'
    ? url.hostname === 'checkout.stripe.com' : url.hostname === 'billing.stripe.com') ? url.href : null; } catch { return null; }
}
