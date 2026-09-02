import { auth, db } from "../../../login/firebase-config.js";
import { normalizeAdPreferences } from "../../../ads/adsense.policy.mjs";
import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

// Read the existing preference. This page must not create a second preference
// store, change consent, load advertising, or pretend to filter AdSense topics.
const AdTopicsPage = {
  root: null,
  currentUser: null,
  mode: "loading",
  revision: 0,
  authUnsubscribe: null,
  preferenceUnsubscribe: null,
  events: null,
  toastTimer: null,

  text(key) {
    return window.LanguageProvider?.getText?.(key) || key;
  },

  applyTranslations() {
    this.root?.querySelectorAll("[data-i18n]").forEach(element => {
      element.textContent = this.text(element.dataset.i18n);
    });
    this.root?.querySelectorAll("[data-i18n-aria-label]").forEach(element => {
      element.setAttribute("aria-label", this.text(element.dataset.i18nAriaLabel));
    });
    this.renderChoice();
    const toast = document.getElementById("ad-topics-toast");
    if (toast) {
      toast.querySelector("span").textContent = this.text("ad_topics_load_error");
      toast.querySelector("button").setAttribute("aria-label", this.text("common_close"));
    }
  },

  renderChoice() {
    if (!this.root) return;
    const badge = this.root.querySelector("[data-ad-topics-mode]");
    badge.dataset.mode = this.mode;
    badge.textContent = this.text(`ad_topics_state_${this.mode}`);
    this.root.querySelector("[data-ad-topics-mode-description]").textContent = this.text(`ad_topics_note_${this.mode}`);
    this.root.querySelector("[data-ad-topics-personalization]").disabled = !this.currentUser || this.currentUser.isAnonymous === true;
    this.root.querySelector("[data-ad-topics-retry]").hidden = this.mode !== "unavailable";
  },

  hideToast() {
    window.clearTimeout(this.toastTimer);
    this.toastTimer = null;
    const toast = document.getElementById("ad-topics-toast");
    if (toast) toast.hidden = true;
  },

  showLoadError() {
    if (!this.root) return;
    this.hideToast();
    let toast = document.getElementById("ad-topics-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "ad-topics-toast";
      toast.className = "ad-topics__toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      toast.setAttribute("aria-atomic", "true");
      toast.innerHTML = '<i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i><span></span><button type="button"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>';
      toast.querySelector("button").addEventListener("click", () => this.hideToast(), { signal: this.events.signal });
      document.body.appendChild(toast);
    }
    toast.querySelector("span").textContent = this.text("ad_topics_load_error");
    toast.querySelector("button").setAttribute("aria-label", this.text("common_close"));
    toast.hidden = false;
    this.toastTimer = window.setTimeout(() => this.hideToast(), 4200);
  },

  subscribe(user) {
    this.preferenceUnsubscribe?.();
    this.preferenceUnsubscribe = null;
    const revision = ++this.revision;
    this.currentUser = user;
    this.hideToast();
    this.mode = !user ? "signed_out" : user.isAnonymous === true ? "guest" : "loading";
    this.renderChoice();
    if (!user || user.isAnonymous === true) return;

    const failed = error => {
      if (revision !== this.revision || !this.root) return;
      console.warn("Ad topic preference could not be read:", error?.code || "unavailable");
      this.mode = "unavailable";
      this.renderChoice();
      this.showLoadError();
    };
    try {
      this.preferenceUnsubscribe = onSnapshot(
        doc(db, "user_ad_preferences", user.uid),
        { includeMetadataChanges: true },
        snapshot => {
          if (revision !== this.revision || !this.root) return;
          const enabled = normalizeAdPreferences(snapshot.data()).personalizationEnabled;
          // A missing cached document does not prove the account has opted out.
          this.mode = snapshot.metadata.fromCache
            ? snapshot.exists() ? enabled ? "cached_on" : "cached_off" : "loading"
            : enabled ? "personalized" : "contextual";
          this.renderChoice();
        },
        failed,
      );
    } catch (error) { failed(error); }
  },

  init(containerId = "settings-subpage-content") {
    const container = document.getElementById(containerId);
    const root = container?.querySelector(".ad-topics");
    if (!root) return;
    if (this.root === root && this.events) { this.applyTranslations(); return; }
    this.destroy();
    this.root = root;
    this.root.dataset.ready = "true";
    this.events = new AbortController();
    const { signal } = this.events;
    this.applyTranslations();
    root.querySelector("[data-ad-topics-retry]").addEventListener("click", () => this.subscribe(auth.currentUser), { signal });
    window.addEventListener("vibelink:language-changed", () => this.applyTranslations(), { signal });
    this.authUnsubscribe = onAuthStateChanged(auth, user => this.subscribe(user));
  },

  destroy() {
    this.revision++;
    this.events?.abort();
    this.authUnsubscribe?.();
    this.preferenceUnsubscribe?.();
    this.hideToast();
    document.getElementById("ad-topics-toast")?.remove();
    this.root?.removeAttribute("data-ready");
    this.root = null;
    this.currentUser = null;
    this.mode = "loading";
    this.events = null;
    this.authUnsubscribe = null;
    this.preferenceUnsubscribe = null;
  },
};

export function initAdTopics(containerId = "settings-subpage-content") { AdTopicsPage.init(containerId); }
export function destroyAdTopics() { AdTopicsPage.destroy(); }
window.initAdTopics = initAdTopics;
window.destroyAdTopics = destroyAdTopics;
