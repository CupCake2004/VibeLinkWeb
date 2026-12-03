import { ANALYTICS_V1_RELEASE_ENABLED, createReciprocityAudience } from './analytics/analytics.v1.mjs';

// `initLegacy` and `disposeLegacy` are the current Hosting module, unchanged.
export function createAnalyticsReleaseHook({ auth, beforeAuthStateChanged, onAuthStateChanged,
  makeCallable, initLegacy, disposeLegacy }) {
  let stop = null;
  function dispose() { stop?.(); stop = null; disposeLegacy(); }
  function init() {
    dispose();
    const root = document.querySelector('#analytics-view #conversation-analytics');
    const section = root?.closest('.view-section');
    if (!ANALYTICS_V1_RELEASE_ENABLED || location.protocol !== 'https:' || !section || section.classList.contains('hidden')) {
      return initLegacy();
    }
    const shell = root.cloneNode(true);
    const active = () => root.isConnected && !section.classList.contains('hidden');
    const call = makeCallable();
    let pilotModule;
    const audience = createReciprocityAudience({
      getCurrentUid: () => auth.currentUser?.uid,
      async checkAccess() {
        const uid = auth.currentUser?.uid;
        const { data } = await call({ mode: 'access' });
        if (!active() || uid !== auth.currentUser?.uid || !Number.isSafeInteger(data?.leaseMs) ||
            data.leaseMs <= 0 || data.leaseMs > 60_000)
          throw new Error('release-access-unavailable');
        pilotModule = await import('./release.mjs');
        if (!active()) throw new Error('analytics-inactive');
        return data;
      },
      mountRegular() { if (active()) initLegacy(); return disposeLegacy; },
      mountPilot(release) {
        if (!active()) return () => {};
        const pilot = shell.cloneNode(true);
        root.replaceWith(pilot);
        const restore = () => { if (pilot.isConnected) pilot.replaceWith(root); };
        try {
          const close = pilotModule.mountRelease({ root: pilot, uid: auth.currentUser.uid,
            currentUid: () => auth.currentUser?.uid, call, release });
          return () => { try { close(); } finally { restore(); } };
        } catch {
          restore();
          if (active()) initLegacy();
          return disposeLegacy;
        }
      },
    });
    const offBefore = beforeAuthStateChanged(auth, next => {
      if (next?.uid !== auth.currentUser?.uid) audience.reset();
    });
    const offAuth = onAuthStateChanged(auth, user => { void audience.setUser(user); });
    const route = new MutationObserver(() => {
      if (section.classList.contains('hidden')) dispose();
    });
    route.observe(section, { attributes: true, attributeFilter: ['class'] });
    stop = () => { route.disconnect(); offBefore(); offAuth(); audience.destroy(); };
  }
  return { init, dispose };
}
