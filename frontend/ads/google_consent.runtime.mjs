import { ADSENSE_CONFIG } from "./adsense.config.mjs";
import { canLoadGoogleConsent, evaluateTcfConsent } from "./adsense.policy.mjs";

export function createGoogleConsent({ config = ADSENSE_CONFIG, win = window, doc = document } = {}) {
  let state = evaluateTcfConsent(null);
  let loading = null;
  let attached = false;
  let listenerId;
  let revision = 0;
  let disposed = false;
  const listeners = new Set();
  const pending = new Set();

  function emit(next) {
    state = Object.freeze(next);
    listeners.forEach((listener) => {
      try { listener(state); } catch { /* One view must not block revocation in other views. */ }
    });
  }

  function pause() {
    const ads = win.adsbygoogle = win.adsbygoogle || [];
    ads.pauseAdRequests = 1;
    ads.requestNonPersonalizedAds = 1;
  }

  function attachTcf() {
    if (disposed || attached || typeof win.__tcfapi !== "function") return;
    attached = true;
    const currentRevision = revision;
    try { win.__tcfapi("addEventListener", 2, (data, success) => {
      if (disposed || currentRevision !== revision) {
        if (data?.listenerId !== undefined) {
          win.__tcfapi("removeEventListener", 2, () => {}, data.listenerId);
        }
        return;
      }
      if (data?.listenerId !== undefined) listenerId = data.listenerId;
      // First pause, then notify consumers. Never grant permission on cached app preferences.
      pause();
      emit(evaluateTcfConsent(data, success));
    }); } catch {
      pause();
      emit({ ...evaluateTcfConsent(null), reason: "unavailable" });
    }
  }

  function start() {
    if (disposed) return Promise.resolve(false);
    if (!canLoadGoogleConsent(config, win.location)) {
      emit({ ...evaluateTcfConsent(null), reason: "not-configured" });
      return Promise.resolve(false);
    }
    if (loading) return loading;
    pause();
    const googlefc = win.googlefc = win.googlefc || {};
    googlefc.callbackQueue = googlefc.callbackQueue || [];
    googlefc.callbackQueue.push({ CONSENT_API_READY: attachTcf });
    // This is the official AdSense tag: it also loads the published Google CMP.
    // No ad unit is pushed here, and requests stay paused until an eligible placement.
    loading = new Promise((resolve) => {
      let settled = false;
      const finish = (success) => {
        if (settled) return;
        settled = true;
        win.clearTimeout(timeout);
        pending.delete(cancel);
        if (!success) {
          pause();
          emit({ ...evaluateTcfConsent(null), reason: "unavailable" });
        }
        resolve(success);
      };
      const cancel = () => finish(false);
      const timeout = win.setTimeout(cancel, 5000);
      pending.add(cancel);
      // Fail closed if another loader injected a tag; don't assume it respected our pause.
      if (doc.getElementById("vibelink-google-consent-script")) { finish(false); return; }
      const script = doc.createElement("script");
      script.id = "vibelink-google-consent-script";
      script.async = true;
      script.crossOrigin = "anonymous";
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${config.publisherId}`;
      script.onload = () => {
        if (disposed || settled) return;
        attachTcf();
        finish(true);
      };
      script.onerror = () => finish(false);
      doc.head.appendChild(script);
    });
    return loading;
  }

  async function openChoices() {
    // Withdraw locally first, even if the CMP is blocked or cannot be downloaded.
    pause();
    emit(evaluateTcfConsent(null));
    if (!await start() || disposed) return false;
    // Readiness of a downloaded script is not readiness of its consent API.
    return new Promise((resolve) => {
      let active = true;
      const finish = (success) => {
        if (!active) return;
        active = false;
        win.clearTimeout(timeout);
        pending.delete(cancel);
        resolve(success);
      };
      const cancel = () => finish(false);
      const timeout = win.setTimeout(cancel, 5000);
      pending.add(cancel);
      win.googlefc.callbackQueue.push({ CONSENT_API_READY: () => {
        if (!active || disposed) return;
        pause();
        emit(evaluateTcfConsent(null));
        if (typeof win.googlefc.showRevocationMessage !== "function") { finish(false); return; }
        try {
          win.googlefc.showRevocationMessage();
          finish(true);
        } catch { finish(false); }
      } });
    });
  }

  async function refresh() {
    // A restored browser-history document must not reuse its old consent decision.
    pause();
    emit(evaluateTcfConsent(null));
    if (listenerId !== undefined && typeof win.__tcfapi === "function") {
      try { win.__tcfapi("removeEventListener", 2, () => {}, listenerId); } catch { /* Fail closed below. */ }
    }
    revision++;
    attached = false;
    listenerId = undefined;
    if (!await start() || disposed) return false;
    attachTcf();
    return attached;
  }

  return {
    start, openChoices, pause, refresh,
    getState: () => state,
    subscribe(listener) { listeners.add(listener); listener(state); return () => listeners.delete(listener); },
    destroy() {
      disposed = true;
      revision++;
      pause();
      pending.forEach((cancel) => cancel());
      if (listenerId !== undefined && typeof win.__tcfapi === "function") {
        try { win.__tcfapi("removeEventListener", 2, () => {}, listenerId); } catch { /* Already detached. */ }
      }
      emit(evaluateTcfConsent(null));
      listeners.clear();
    },
  };
}

let singleton;
export function getGoogleConsent() {
  return singleton ||= createGoogleConsent();
}
