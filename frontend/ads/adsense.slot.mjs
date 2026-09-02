import { ADSENSE_CONFIG } from "./adsense.config.mjs";
import { evaluateAdRequest } from "./adsense.policy.mjs";
import { getGoogleConsent } from "./google_consent.runtime.mjs";

// One unit per reviewed document/view. Never auto-refresh on snapshots or on a timer.
// The caller owns its mount and MUST destroy it before navigation/account changes.
export function createAdSlot({ container, getContext, config = ADSENSE_CONFIG,
  consent = getGoogleConsent(), win = window, doc = document }) {
  let disposed = false;
  let attempted = false;
  let rendering = false;
  let initialIdentity = null;
  let unit = null;
  let observer = null;
  let visible = false;
  let unsubscribe;
  let bootstrapped = false;

  const current = () => ({ ...getContext(), location: win.location, consent: consent.getState() });
  const safeContainer = () => container.isConnected
    && !container.closest(".header-dropdown-container, .feed-panel, [role='dialog']");
  const eligible = () => safeContainer() && evaluateAdRequest(config, current()).allowed;

  function clear() {
    consent.pause();
    observer?.disconnect();
    unit?.remove();
    unit = null;
    container.replaceChildren();
    container.hidden = true;
  }

  async function render() {
    if (disposed || attempted || rendering || !visible || !eligible()) return;
    rendering = true;
    try {
      if (!await consent.start()) { clear(); return; }
      if (disposed || attempted || !visible || !eligible()) return;
      const context = current();
      const decision = evaluateAdRequest(config, context);
      const rect = container.getBoundingClientRect();
      if (rect.width < 250) return;
      attempted = true;
      initialIdentity = `${context.uid}:${decision.mode}`;
      const label = doc.createElement("span");
      label.className = "vibelink-ad-slot__label";
      label.textContent = doc.documentElement.lang === "ro" ? "Publicitate" : "Advertisements";
      container.appendChild(label);
      unit = doc.createElement("ins");
      unit.className = "adsbygoogle";
      unit.style.display = "block";
      unit.style.width = "100%";
      unit.style.height = "250px";
      // A fixed-height responsive-width display unit preserves feed layout on mobile.
      // Don't add full-width expansion: the placement must stay inside its content column.
      unit.dataset.adClient = config.publisherId;
      unit.dataset.adSlot = config.slots.feed;
      // Do not pass user IDs, emails, birth dates, interests or raw post contents.
      container.appendChild(unit);
      const ads = win.adsbygoogle = win.adsbygoogle || [];
      ads.requestNonPersonalizedAds = decision.mode === "non-personalized" ? 1 : 0;
      ads.pauseAdRequests = 0;
      ads.push({});
      observer = new win.MutationObserver(() => {
        if (unit?.dataset.adStatus === "unfilled") clear();
      });
      observer.observe(unit, { attributes: true, attributeFilter: ["data-ad-status"] });
    } catch {
      attempted = true;
      clear();
    } finally {
      rendering = false;
    }
  }

  function refreshEligibility() {
    if (disposed) return;
    const context = current();
    const decision = evaluateAdRequest(config, context);
    if (!bootstrapped && safeContainer() && decision.reason === "no-consent") {
      // All placement/account/configuration gates passed; now obtain consent, never invent it.
      bootstrapped = true;
      void consent.start().then(() => refreshEligibility()).catch(() => clear());
    }
    if (!eligible() || (initialIdentity && initialIdentity !== `${context.uid}:${decision.mode}`)) {
      clear();
      return;
    }
    if (!attempted) {
      container.hidden = false;
      void render();
    }
  }

  container.classList.add("vibelink-ad-slot");
  container.hidden = true;
  const intersection = typeof win.IntersectionObserver === "function"
    ? new win.IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      void render();
    }, { threshold: 0.1 }) : null;
  intersection?.observe(container);
  const resize = typeof win.ResizeObserver === "function" ? new win.ResizeObserver(() => { void render(); }) : null;
  resize?.observe(container);
  unsubscribe = consent.subscribe(refreshEligibility);
  return {
    refreshEligibility,
    destroy() {
      disposed = true;
      unsubscribe?.();
      intersection?.disconnect();
      resize?.disconnect();
      clear();
    },
  };
}
