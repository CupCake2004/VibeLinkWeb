import { mountBilling } from '../billing/billing.ui.js';
let dispose;
window.initPremiumView = function () {
  dispose?.();
  dispose = mountBilling(document.getElementById('premium-wrapper'), 'premium');
};
