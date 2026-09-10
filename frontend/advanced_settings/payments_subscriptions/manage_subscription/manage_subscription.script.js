import { mountBilling } from '../../../billing/billing.ui.js';
let dispose;
export function initManageSubscription(containerId = 'settings-subpage-content') {
  dispose?.();
  const container = document.getElementById(containerId);
  dispose = mountBilling(container?.querySelector('#manage-subscription') || document.getElementById('manage-subscription'), 'manage_subscription');
}
export function destroyManageSubscription() { dispose?.(); dispose = null; }
window.initManageSubscription = initManageSubscription;
window.destroyManageSubscription = destroyManageSubscription;
