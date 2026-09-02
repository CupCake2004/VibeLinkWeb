import { auth, db } from "../../../login/firebase-config.js";
import { normalizeAdPreferences, canLoadGoogleConsent } from "../../../ads/adsense.policy.mjs";
import { ADSENSE_CONFIG } from "../../../ads/adsense.config.mjs";
import { getGoogleConsent } from "../../../ads/google_consent.runtime.mjs";
import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

function consentMode(state, configured) {
  if (!configured) return "not_configured";
  if (state?.reason === "unsupported-region") return "unsupported";
  if (state?.reason === "unavailable") return "unavailable";
  if (state?.ready !== true) return "unknown";
  if (state.adsAllowed !== true) return "declined";
  return state.personalizedAllowed === true ? "personalized_allowed" : "non_personalized_only";
}

// Keep native details/keyboard behavior without animation support. Measure in
// layout pixels (not scaled viewport pixels), then restore natural height.
function enhanceAdsDataDisclosure(details, signal) {
  if (!details) return;
  const summary = details.querySelector("summary");
  const content = details.querySelector(".ads-data__protected-content");
  if (!summary || !content || typeof details.animate !== "function") return;
  const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  let animation = null, expanded = details.open;

  const settle = () => {
    if (!animation) return;
    const previous = animation; animation = null;
    previous.cancel();
    details.open = expanded;
    details.style.height = ""; details.style.overflow = "";
    delete details.dataset.collapsing;
    summary.removeAttribute("aria-expanded");
    content.inert = false;
  };

  summary.addEventListener("click", event => {
    if (motion?.matches) { settle(); return; }
    event.preventDefault();
    expanded = animation ? !expanded : !details.open;
    const start = details.offsetHeight;
    const border = details.offsetHeight - details.clientHeight;
    const page = details.closest?.(".ads-data");
    if (!expanded && page) {
      // Preserve the expanded page height after closing. This prevents the
      // settings scroll position and scrollbar thumb from jumping while the
      // content below the disclosure moves up.
      page.style.minHeight = `${Math.max(page.offsetHeight, page.scrollHeight)}px`;
    }
    const previous = animation; animation = null; previous?.cancel();
    details.style.height = `${start}px`; details.style.overflow = "hidden";
    details.open = true;
    content.inert = !expanded;
    summary.setAttribute("aria-expanded", String(expanded));
    if (expanded) delete details.dataset.collapsing;
    else details.dataset.collapsing = "true";
    const end = summary.offsetHeight + border + (expanded ? content.offsetHeight : 0);
    try {
      const current = details.animate([{ height: `${start}px` }, { height: `${end}px` }], {
        duration: 280, easing: "cubic-bezier(.4, 0, .2, 1)", fill: "both",
      });
      animation = current;
      current.onfinish = () => { if (animation === current) settle(); };
    } catch {
      // A failed animation must never leave the explanation clipped or blocked.
      animation = { cancel() {} }; settle();
    }
  }, { signal });

  // Text wrapping can change during a resize or language switch. Finish at the
  // requested state instead of keeping an obsolete fixed height.
  window.addEventListener("resize", settle, { signal });
  window.addEventListener("vibelink:language-changed", settle, { signal });
  motion?.addEventListener("change", settle, { signal });
  signal.addEventListener("abort", settle, { once: true });
}

// This screen reads the existing account preference. It never writes a second
// data-use preference, starts advertising, or loads the CMP on page initialization.
const AdsDataPage = {
  root: null, user: null, mode: "loading", revision: 0, generation: 0,
  events: null, authUnsubscribe: null, preferenceUnsubscribe: null,
  consentUnsubscribe: null, consentClient: null, consentState: null,
  openingConsent: false, toastTimer: null, toastKey: null,

  text(key) { return window.LanguageProvider?.getText?.(key) || key; },
  consentConfigured() { return canLoadGoogleConsent(ADSENSE_CONFIG, window.location); },

  applyTranslations() {
    this.root?.querySelectorAll("[data-i18n]").forEach(element => {
      element.textContent = this.text(element.dataset.i18n);
    });
    this.root?.querySelectorAll("[data-i18n-aria-label]").forEach(element => {
      element.setAttribute("aria-label", this.text(element.dataset.i18nAriaLabel));
    });
    this.render();
    const toast = document.getElementById("ads-data-toast");
    if (toast && this.toastKey) {
      toast.querySelector("span").textContent = this.text(this.toastKey);
      toast.querySelector("button").setAttribute("aria-label", this.text("common_close"));
    }
  },

  render() {
    if (!this.root) return;
    const configured = this.consentConfigured();
    const release = ADSENSE_CONFIG.siteApproved === true && configured ? "conditional" : "paused";
    this.root.querySelector("[data-ads-data-release-title]").textContent = this.text(`ads_data_release_${release}`);
    this.root.querySelector("[data-ads-data-release-description]").textContent = this.text(`ads_data_release_${release}_note`);
    const badge = this.root.querySelector("[data-ads-data-preference]");
    badge.dataset.mode = this.mode;
    badge.textContent = this.text(`ads_data_choice_${this.mode}`);
    this.root.querySelector("[data-ads-data-preference-description]").textContent = this.text(`ads_data_note_${this.mode}`);
    this.root.querySelector("[data-ads-data-personalization]").disabled = !this.user || this.user.isAnonymous === true;
    this.root.querySelector("[data-ads-data-retry]").hidden = this.mode !== "unavailable";
    const consent = consentMode(this.consentState, configured);
    const consentBadge = this.root.querySelector("[data-ads-data-consent]");
    consentBadge.dataset.mode = consent;
    consentBadge.textContent = this.text(`ads_data_consent_${consent}`);
    this.root.querySelector("[data-ads-data-consent-description]").textContent = this.text(`ads_data_consent_${consent}_note`);
    const button = this.root.querySelector("[data-ads-data-manage-consent]");
    button.disabled = this.openingConsent || !configured;
    button.setAttribute("aria-busy", String(this.openingConsent));
  },

  hideToast() {
    window.clearTimeout(this.toastTimer);
    this.toastTimer = null;
    this.toastKey = null;
    const toast = document.getElementById("ads-data-toast");
    if (toast) toast.hidden = true;
  },

  showError(key) {
    if (!this.root) return;
    this.hideToast(); this.toastKey = key;
    let toast = document.getElementById("ads-data-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "ads-data-toast"; toast.className = "ads-data__toast";
      toast.setAttribute("role", "status"); toast.setAttribute("aria-live", "polite"); toast.setAttribute("aria-atomic", "true");
      toast.innerHTML = '<i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i><span></span><button type="button"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>';
      toast.querySelector("button").addEventListener("click", () => this.hideToast(), { signal: this.events.signal });
      document.body.appendChild(toast);
    }
    toast.querySelector("span").textContent = this.text(key);
    toast.querySelector("button").setAttribute("aria-label", this.text("common_close"));
    toast.hidden = false;
    this.toastTimer = window.setTimeout(() => this.hideToast(), 4200);
  },

  subscribe(user) {
    this.preferenceUnsubscribe?.(); this.preferenceUnsubscribe = null;
    const revision = ++this.revision;
    this.user = user; this.hideToast();
    this.mode = !user ? "signed_out" : user.isAnonymous === true ? "guest" : "loading";
    this.render();
    if (!user || user.isAnonymous === true) return;
    const failed = error => {
      if (revision !== this.revision || !this.root) return;
      console.warn("Advertising data preference could not be read:", error?.code || "unavailable");
      this.mode = "unavailable"; this.render(); this.showError("ads_data_load_error");
    };
    try {
      this.preferenceUnsubscribe = onSnapshot(doc(db, "user_ad_preferences", user.uid), { includeMetadataChanges: true }, snapshot => {
        if (revision !== this.revision || !this.root) return;
        const enabled = normalizeAdPreferences(snapshot.data()).personalizationEnabled;
        const unconfirmed = snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites;
        this.mode = unconfirmed ? snapshot.exists() ? enabled ? "unconfirmed_on" : "unconfirmed_off" : "loading"
          : enabled ? "personalized" : "contextual";
        if (this.toastKey === "ads_data_load_error") this.hideToast();
        this.render();
      }, failed);
    } catch (error) { failed(error); }
  },

  async openConsent() {
    if (!this.root || this.openingConsent || !this.consentConfigured()) return;
    const generation = this.generation;
    this.openingConsent = true; this.render();
    try {
      const opened = await this.consentClient.openChoices();
      if (!opened && generation === this.generation && this.root) this.showError("ads_data_consent_error");
    } catch {
      if (generation === this.generation && this.root) this.showError("ads_data_consent_error");
    } finally {
      if (generation === this.generation && this.root) { this.openingConsent = false; this.render(); }
    }
  },

  init(containerId = "settings-subpage-content") {
    const root = document.getElementById(containerId)?.querySelector(".ads-data");
    if (!root) return;
    if (this.root === root && this.events) { this.applyTranslations(); return; }
    this.destroy(); this.root = root; root.dataset.ready = "true";
    this.events = new AbortController();
    const { signal } = this.events, generation = this.generation;
    this.applyTranslations();
    enhanceAdsDataDisclosure(root.querySelector(".ads-data__protected"), signal);
    root.querySelector("[data-ads-data-retry]").addEventListener("click", () => this.subscribe(auth.currentUser), { signal });
    root.querySelector("[data-ads-data-manage-consent]").addEventListener("click", () => { void this.openConsent(); }, { signal });
    window.addEventListener("vibelink:language-changed", () => this.applyTranslations(), { signal });
    this.consentClient = getGoogleConsent();
    this.consentUnsubscribe = this.consentClient.subscribe(state => {
      if (generation !== this.generation || !this.root) return;
      this.consentState = state; this.render();
    });
    this.authUnsubscribe = onAuthStateChanged(auth, user => {
      if (generation === this.generation && this.root) this.subscribe(user);
    });
  },

  destroy() {
    this.revision++; this.generation++;
    this.events?.abort(); this.authUnsubscribe?.(); this.preferenceUnsubscribe?.(); this.consentUnsubscribe?.();
    this.hideToast(); document.getElementById("ads-data-toast")?.remove();
    this.root?.removeAttribute("data-ready");
    this.root = null; this.user = null; this.mode = "loading";
    this.events = null; this.authUnsubscribe = null; this.preferenceUnsubscribe = null;
    // The shared consent service belongs to the document, not to this settings screen.
    this.consentUnsubscribe = null; this.consentClient = null; this.consentState = null; this.openingConsent = false;
  },
};

export function initDataUsedForAds(containerId = "settings-subpage-content") { AdsDataPage.init(containerId); }
export function destroyDataUsedForAds() { AdsDataPage.destroy(); }
window.initDataUsedForAds = initDataUsedForAds;
window.destroyDataUsedForAds = destroyDataUsedForAds;
