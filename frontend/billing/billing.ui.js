import { billingClient } from './billing.client.js';
import { createBillingState } from './billing.state.js';
import { billingView, billingUrl } from './billing.logic.js';
import { openBilling, openPremium } from './billing.navigation.js';

export const billingState = createBillingState(billingClient);

const FALLBACK = {
  billing_back: 'Back to Payments and Subscriptions', billing_info_aria: 'More information about secure billing',
  billing_status_loading: 'Checking account', billing_status_free: 'Free account', billing_status_active: 'Premium active',
  billing_status_scheduled: 'Cancellation scheduled', billing_status_pending: 'Payment pending', billing_status_failed: 'Payment needs attention',
  billing_status_expired: 'Premium expired', billing_status_paused: 'Subscription paused', billing_status_error: 'Unable to load billing',
  billing_plan_free: 'VibeLink Free', billing_plan_monthly: 'VibeLink Premium · Monthly', billing_plan_annual: 'VibeLink Premium · Annual',
  billing_free_desc: 'There is no active Premium subscription on this account.', billing_active_desc: 'Your ad-free Premium benefit is active on this account.',
  billing_inactive_desc: 'Premium is not active. Review the billing status or choose a new plan.',
  billing_cycle: 'Billing cycle', billing_no_cycle: 'No paid billing cycle', billing_monthly_price: '19.99 RON / month', billing_annual_price: '199.99 RON / year',
  billing_next_renewal: 'Next renewal', billing_access_ends: 'Premium access ends', billing_period_ends: 'Billing period ends', billing_no_event: 'No upcoming billing event',
  billing_waiting_data: 'Waiting for account data', billing_manage: 'Manage subscription', billing_explore: 'Explore Premium', billing_view_billing: 'View billing',
  billing_manage_stripe: 'Manage securely with Stripe', billing_checkout_monthly: 'Continue monthly', billing_checkout_annual: 'Continue annually', billing_coming_soon: 'Coming soon',
  billing_method_checking: 'Checking payment method', billing_method_none: 'No renewal card', billing_method_none_desc: 'A safe card summary will appear after a confirmed Premium subscription.',
  billing_method_saved: 'Renewal card ready', billing_method_saved_desc: 'This card summary was securely synchronized from Stripe.', billing_card_expiry: 'EXPIRES {value}',
  billing_sign_in: 'Sign in to view billing for your account.',
  billing_error: 'This action could not be completed. Retry later; a checkout return never activates Premium by itself.', billing_retry: 'Retry',
  billing_history_empty_title: 'No transactions yet', billing_history_empty_desc: 'Confirmed payments and refunds will appear here.', billing_history_loading: 'Your transaction history is loading.', billing_history_archive: 'Open invoice archive',
  billing_history_records_value: '{count} of 50', billing_history_never: 'No activity', billing_history_paid: 'Paid', billing_history_refunded: 'Refunded',
  billing_history_failed: 'Failed', billing_history_pending: 'Pending', billing_history_invoice: 'Invoice', billing_history_receipt: 'Payment receipt', billing_history_refund: 'Refund',
  premium_monthly: 'Monthly', premium_annual: 'Annual', billing_return_success: 'Stripe received the checkout. Premium will appear only after server confirmation.',
  billing_return_cancel: 'Checkout was closed. No purchase was confirmed.', billing_return_portal: 'Billing changes are synchronizing from Stripe.'
};

function t(key, replacements = {}) {
  const translated = window.LanguageProvider?.getText?.(key);
  let value = translated && translated !== key ? translated : FALLBACK[key] || key;
  for (const [name, replacement] of Object.entries(replacements)) value = value.replace(`{${name}}`, replacement);
  return value;
}

function locale() { return document.documentElement.lang?.toLowerCase().startsWith('ro') ? 'ro-RO' : undefined; }
function date(value) {
  const parsed = Number(value);
  if (!parsed || !Number.isFinite(parsed)) return t('billing_waiting_data');
  return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium' }).format(new Date(parsed));
}
function money(amount, currency = 'ron') {
  return new Intl.NumberFormat(locale(), { style: 'currency', currency: String(currency || 'ron').toUpperCase() }).format(Number(amount || 0) / 100);
}
function setText(root, selector, value) { const node = root.querySelector(selector); if (node) node.textContent = value; return node; }
function setButton(button, label, action, disabled) {
  if (!button) return;
  const labelNode = button.querySelector('span');
  if (labelNode) labelNode.textContent = label; else button.textContent = label;
  button.dataset.billingAction = action;
  button.disabled = Boolean(disabled);
}
function statusInfo(state, view) {
  const status = state.entitlement?.status;
  if (state.error) return { label: t('billing_status_error'), tone: 'danger' };
  if (!state.ready) return { label: t('billing_status_loading'), tone: 'neutral' };
  if (view.active && state.entitlement?.cancelAtPeriodEnd) return { label: t('billing_status_scheduled'), tone: 'warning' };
  if (view.active) return { label: t('billing_status_active'), tone: 'success' };
  if (['incomplete'].includes(status)) return { label: t('billing_status_pending'), tone: 'warning' };
  if (['past_due', 'unpaid'].includes(status)) return { label: t('billing_status_failed'), tone: 'danger' };
  if (status === 'paused') return { label: t('billing_status_paused'), tone: 'warning' };
  if (['canceled', 'incomplete_expired'].includes(status)) return { label: t('billing_status_expired'), tone: 'neutral' };
  return { label: t('billing_status_free'), tone: 'neutral' };
}
function planInfo(state, view) {
  const plan = state.entitlement?.plan;
  if (!view.active) return { name: t('billing_plan_free'), price: t('billing_no_cycle'), cycle: t('billing_cycle'), description: state.entitlement?.status && state.entitlement.status !== 'free' ? t('billing_inactive_desc') : t('billing_free_desc') };
  return plan === 'annual'
    ? { name: t('billing_plan_annual'), price: t('billing_annual_price'), cycle: t('billing_cycle'), description: t('billing_active_desc') }
    : { name: t('billing_plan_monthly'), price: t('billing_monthly_price'), cycle: t('billing_cycle'), description: t('billing_active_desc') };
}
function eventInfo(state, view) {
  const end = state.entitlement?.periodEnd;
  if (!end) return { label: t('billing_no_event'), value: t('billing_waiting_data') };
  if (state.entitlement?.cancelAtPeriodEnd) return { label: t('billing_access_ends'), value: date(end) };
  if (view.active) return { label: t('billing_next_renewal'), value: date(end) };
  return { label: t('billing_period_ends'), value: date(end) };
}
function safeInvoiceUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && ['invoice.stripe.com', 'pay.stripe.com', 'payments.stripe.com'].includes(url.hostname) ? url.href : null;
  } catch { return null; }
}
function translateStatic(root) {
  window.LanguageProvider?.translatePage?.();
  root.querySelectorAll('[data-i18n-aria-label]').forEach((node) => {
    node.setAttribute('aria-label', t(node.dataset.i18nAriaLabel));
  });
}

function renderShared(root, state, busy) {
  const view = billingView(state), status = statusInfo(state, view), plan = planInfo(state, view), event = eventInfo(state, view);
  root.querySelectorAll('[data-billing-status]').forEach((node) => { node.textContent = status.label; node.dataset.tone = status.tone; });
  root.querySelectorAll('[data-billing-plan-name]').forEach((node) => { node.textContent = plan.name; node.classList.toggle('billing-skeleton', !state.ready); });
  root.querySelectorAll('[data-billing-plan-description]').forEach((node) => { node.textContent = plan.description; });
  root.querySelectorAll('[data-billing-cycle-label]').forEach((node) => { node.textContent = plan.cycle; });
  root.querySelectorAll('[data-billing-price]').forEach((node) => { node.textContent = plan.price; node.classList.toggle('billing-skeleton', !state.ready); });
  root.querySelectorAll('[data-billing-period]').forEach((node) => { node.textContent = event.value; });
  root.querySelectorAll('[data-billing-event-label]').forEach((node) => { node.textContent = event.label; });
  root.querySelectorAll('[data-billing-event-date]').forEach((node) => { node.textContent = event.value; });
  root.querySelector('[data-billing-body]')?.setAttribute('aria-busy', String((!state.ready && !state.error) || busy));
  return { view, blocked: !state.ready || !state.uid || Boolean(state.error) || busy };
}

function renderPremium(root, state, busy) {
  const { view, blocked } = renderShared(root, state, busy);
  const primary = root.querySelector('[data-billing-primary]');
  if (state.error || state.configurationError) setButton(primary, t('billing_retry'), 'retry', busy || !state.uid);
  else setButton(primary, t('billing_view_billing'), 'current', blocked);
  root.querySelectorAll('[data-billing-plan]').forEach((button) => {
    const plan = button.dataset.billingPlan;
    const label = view.hasSubscription ? t('billing_manage') : state.enabled ? t(plan === 'annual' ? 'billing_checkout_annual' : 'billing_checkout_monthly') : t('billing_coming_soon');
    setButton(button, label, view.hasSubscription ? 'manage' : 'checkout', blocked || (!view.hasSubscription && !state.enabled));
  });
}

function renderCurrent(root, state, busy) {
  const { view, blocked } = renderShared(root, state, busy);
  if (state.error || state.configurationError) setButton(root.querySelector('[data-billing-primary]'), t('billing_retry'), 'retry', busy || !state.uid);
  else setButton(root.querySelector('[data-billing-primary]'), view.hasSubscription ? t('billing_manage') : t('billing_explore'), view.hasSubscription ? 'manage' : 'premium', blocked);
}

function renderMethods(root, state, busy) {
  const { view, blocked } = renderShared(root, state, busy), card = state.entitlement?.paymentMethod;
  setText(root, '[data-billing-card-brand]', card?.brand ? card.brand : 'VIBELINK');
  setText(root, '[data-billing-card-number]', card?.last4 ? `•••• •••• •••• ${card.last4}` : '•••• •••• •••• ————');
  setText(root, '[data-billing-card-expiry]', card?.expMonth && card?.expYear ? t('billing_card_expiry', { value: `${String(card.expMonth).padStart(2, '0')} / ${String(card.expYear).slice(-2)}` }) : 'MM / YY');
  setText(root, '[data-billing-method-title]', card ? t('billing_method_saved') : state.ready ? t('billing_method_none') : t('billing_method_checking'));
  setText(root, '[data-billing-method-description]', card ? t('billing_method_saved_desc') : t('billing_method_none_desc'));
  if (state.error || state.configurationError) setButton(root.querySelector('[data-billing-primary]'), t('billing_retry'), 'retry', busy || !state.uid);
  else setButton(root.querySelector('[data-billing-primary]'), t('billing_manage_stripe'), 'portal', blocked || !state.enabled || !view.hasSubscription);
}

function historyStatus(status) {
  if (status === 'paid') return t('billing_history_paid');
  if (['refunded', 'partially_refunded'].includes(status)) return t('billing_history_refunded');
  if (['failed', 'uncollectible', 'void'].includes(status)) return t('billing_history_failed');
  return t('billing_history_pending');
}
function renderTransactions(root, state) {
  const list = root.querySelector('[data-billing-transactions]');
  if (!list) return;
  list.replaceChildren();
  if (!state.transactionsReady) {
    const empty = document.createElement('div'); empty.className = 'billing-empty'; empty.innerHTML = '<span class="billing-empty__icon"><i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i></span>';
    const title = document.createElement('h3'); title.textContent = t('billing_status_loading');
    const copy = document.createElement('p'); copy.textContent = t('billing_history_loading'); empty.append(title, copy); list.append(empty); return;
  }
  if (!state.transactions?.length) {
    const empty = document.createElement('div'); empty.className = 'billing-empty'; empty.innerHTML = '<span class="billing-empty__icon"><i class="fa-solid fa-receipt" aria-hidden="true"></i></span>';
    const title = document.createElement('h3'); title.textContent = t('billing_history_empty_title');
    const copy = document.createElement('p'); copy.textContent = t('billing_history_empty_desc'); empty.append(title, copy); list.append(empty); return;
  }
  for (const item of state.transactions) {
    const row = document.createElement('article'); row.className = 'billing-transaction';
    const icon = document.createElement('span'); icon.className = 'billing-transaction__icon'; icon.innerHTML = `<i class="fa-solid ${Number(item.amount) < 0 ? 'fa-arrow-rotate-left' : 'fa-receipt'}" aria-hidden="true"></i>`;
    const meta = document.createElement('div'); meta.className = 'billing-transaction__meta';
    const title = document.createElement('strong'); title.textContent = Number(item.amount) < 0 ? t('billing_history_refund') : t('billing_history_receipt');
    const detail = document.createElement('span'); detail.textContent = `${date(item.created)} · ${historyStatus(item.status)}${item.plan ? ` · ${item.plan === 'annual' ? t('premium_annual') : t('premium_monthly')}` : ''}`; meta.append(title, detail);
    const actions = document.createElement('div'); actions.className = 'billing-transaction__actions';
    const amount = document.createElement('span'); amount.className = 'billing-transaction__amount'; amount.textContent = money(item.amount, item.currency); actions.append(amount);
    row.append(icon, meta, actions);
    const invoice = safeInvoiceUrl(item.url);
    if (invoice) {
      const link = document.createElement('a'); link.className = 'billing-transaction__link'; link.href = invoice; link.target = '_blank'; link.rel = 'noopener noreferrer';
      const linkIcon = document.createElement('i'); linkIcon.className = 'fa-solid fa-arrow-up-right-from-square'; linkIcon.setAttribute('aria-hidden', 'true');
      const linkLabel = document.createElement('span'); linkLabel.textContent = t('billing_history_invoice'); link.append(linkIcon, linkLabel); actions.append(link);
    }
    list.append(row);
  }
}
function renderHistory(root, state, busy) {
  const { view, blocked } = renderShared(root, state, busy), transactions = state.transactions || [];
  setText(root, '[data-billing-history-count]', state.transactionsReady ? t('billing_history_records_value', { count: String(transactions.length) }) : '—');
  setText(root, '[data-billing-history-latest]', state.transactionsReady && transactions[0] ? date(transactions[0].created) : state.transactionsReady ? t('billing_history_never') : '—');
  renderTransactions(root, state);
  if (state.error || state.configurationError) setButton(root.querySelector('[data-billing-primary]'), t('billing_retry'), 'retry', busy || !state.uid);
  else setButton(root.querySelector('[data-billing-primary]'), t('billing_history_archive'), 'portal', blocked || !state.enabled || !view.hasSubscription);
}
function renderManage(root, state, busy) {
  const { view, blocked } = renderShared(root, state, busy);
  if (state.error || state.configurationError) setButton(root.querySelector('[data-billing-primary]'), t('billing_retry'), 'retry', busy || !state.uid);
  else setButton(root.querySelector('[data-billing-primary]'), view.hasSubscription ? t('billing_manage_stripe') : t('billing_explore'), view.hasSubscription ? 'portal' : 'premium', blocked || (view.hasSubscription && !state.enabled));
}

const renderers = { premium: renderPremium, current_subscription: renderCurrent, payment_methods: renderMethods, transaction_history: renderHistory, manage_subscription: renderManage };

export function mountBilling(root, screen) {
  if (!root || !renderers[screen]) return () => {};
  let state = billingState.getState(), busy = false, disposed = false;
  const message = root.querySelector('[data-billing-message]');
  const tooltipWrap = root.querySelector('.billing-tooltip-wrap');
  const infoButton = root.querySelector('[data-billing-info]');
  const controller = new AbortController();
  const { signal } = controller;
  function render(next = state) { state = next || {}; if (!disposed) renderers[screen](root, state, busy); }
  async function handleClick(event) {
    const info = event.target.closest('[data-billing-info]');
    if (info && root.contains(info)) { const open = !tooltipWrap?.classList.contains('is-open'); tooltipWrap?.classList.toggle('is-open', open); info.setAttribute('aria-expanded', String(open)); return; }
    const target = event.target.closest('[data-billing-action], [data-billing-plan]');
    if (!target || !root.contains(target) || target.disabled || busy) return;
    const action = target.dataset.billingAction;
    if (!action) return;
    const actionUid = state.uid;
    if (message) message.textContent = '';
    busy = true; render();
    try {
      if (action === 'retry') billingState.retry();
      else if (action === 'premium') await openPremium();
      else if (action === 'current') await openBilling('current_subscription');
      else if (action === 'manage') await openBilling('manage_subscription');
      else {
        const result = action === 'portal' ? await billingClient.portal() : await billingClient.checkout(target.dataset.billingPlan);
        if (disposed || billingState.getState().uid !== actionUid) return;
        const url = billingUrl(result.url, action === 'portal' ? 'portal' : 'checkout');
        if (!url) throw new Error('Invalid payment destination.');
        window.location.assign(url);
      }
    } catch { if (!disposed && message) message.textContent = t('billing_error'); }
    finally { busy = false; render(); }
  }
  function handleDocumentClick(event) { if (tooltipWrap?.classList.contains('is-open') && !tooltipWrap.contains(event.target)) { tooltipWrap.classList.remove('is-open'); infoButton?.setAttribute('aria-expanded', 'false'); } }
  function handleKeydown(event) { if (event.key === 'Escape' && tooltipWrap?.classList.contains('is-open')) { tooltipWrap.classList.remove('is-open'); infoButton?.setAttribute('aria-expanded', 'false'); infoButton?.focus({ preventScroll: true }); } }
  function handleLanguage() { translateStatic(root); render(); }
  root.addEventListener('click', handleClick, { signal });
  document.addEventListener('click', handleDocumentClick, { signal });
  document.addEventListener('keydown', handleKeydown, { signal });
  window.addEventListener('vibelink:language-changed', handleLanguage, { signal });
  translateStatic(root);
  const unsubscribe = billingState.subscribe(render);
  const timer = setInterval(() => render(), 60000);
  const returnMessage = window.vibeBillingReturn && FALLBACK[`billing_return_${window.vibeBillingReturn}`] ? t(`billing_return_${window.vibeBillingReturn}`) : '';
  if (returnMessage && message) message.textContent = returnMessage;
  return () => { disposed = true; clearInterval(timer); unsubscribe(); controller.abort(); };
}
