import { mountBilling } from '../../../billing/billing.ui.js';
let dispose;
export function initTransactionHistory(containerId = 'settings-subpage-content') {
  dispose?.();
  const container = document.getElementById(containerId);
  dispose = mountBilling(container?.querySelector('#transaction-history') || document.getElementById('transaction-history'), 'transaction_history');
}
export function destroyTransactionHistory() { dispose?.(); dispose = null; }
window.initTransactionHistory = initTransactionHistory;
window.destroyTransactionHistory = destroyTransactionHistory;
