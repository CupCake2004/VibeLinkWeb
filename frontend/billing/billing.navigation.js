export function openBilling(screen = 'current_subscription') {
  const drawer = document.getElementById('settings-subpage-drawer');
  const activeLayer = drawer
    ? [...drawer.querySelectorAll('.settings-subpage-stage')].find((layer) => (
        layer.style.display !== 'none' &&
        layer.getAttribute('aria-hidden') !== 'true' &&
        !layer.inert
      ))
    : null;

  if (
    drawer?.classList.contains('is-open') &&
    activeLayer?.dataset.settingsModule &&
    typeof window.openSettingsSubpage === 'function'
  ) {
    if (activeLayer.dataset.settingsModule === screen) return Promise.resolve(true);
    return window.openSettingsSubpage(
      screen,
      activeLayer.dataset.settingsModule,
      document.activeElement,
    );
  }

  return window.VibeLinkNavigation.openSettings({ tab: 'advanced_settings', subpages: ['payments_subscriptions', screen] });
}
export function openPremium() { return window.VibeLinkNavigation.openPage('premium'); }
export function handleBillingReturn() {
  const url = new URL(window.location.href), result = url.searchParams.get('billing_return');
  if (!['success', 'cancel', 'portal'].includes(result)) return;
  // A return URL is navigation only. It never grants Premium.
  window.vibeBillingReturn = result;
  url.searchParams.delete('billing_return');
  window.history.replaceState(window.history.state, '', url);
  return openBilling().catch(() => {});
}
