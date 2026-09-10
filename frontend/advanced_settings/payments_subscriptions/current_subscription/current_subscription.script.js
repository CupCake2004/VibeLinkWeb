import { mountBilling } from '../../../billing/billing.ui.js';
let dispose;
export function initCurrentSubscription(containerId = 'settings-subpage-content') {
  dispose?.();
  const container = document.getElementById(containerId);
  dispose = mountBilling(container?.querySelector('#current-subscription') || document.getElementById('current-subscription'), 'current_subscription');
}
export function destroyCurrentSubscription() { dispose?.(); dispose = null; }
window.initCurrentSubscription = initCurrentSubscription;
window.destroyCurrentSubscription = destroyCurrentSubscription;
