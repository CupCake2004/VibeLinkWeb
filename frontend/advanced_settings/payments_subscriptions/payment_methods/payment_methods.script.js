import { mountBilling } from '../../../billing/billing.ui.js';
let dispose;
export function initPaymentMethods(containerId = 'settings-subpage-content') {
  dispose?.();
  const container = document.getElementById(containerId);
  dispose = mountBilling(container?.querySelector('#payment-methods') || document.getElementById('payment-methods'), 'payment_methods');
}
export function destroyPaymentMethods() { dispose?.(); dispose = null; }
window.initPaymentMethods = initPaymentMethods;
window.destroyPaymentMethods = destroyPaymentMethods;
