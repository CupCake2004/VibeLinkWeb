import { auth, db } from "../../../login/firebase-config.js";
import { normalizeAdPreferences } from "../../../ads/adsense.policy.mjs";
import { getGoogleConsent } from "../../../ads/google_consent.runtime.mjs";
import { ADSENSE_CONFIG } from "../../../ads/adsense.config.mjs";

import {
  doc,
  onSnapshot,
  serverTimestamp,
  runTransaction,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

const COLLECTION = "user_ad_preferences";
const SCHEMA_VERSION = 1;
const CACHE_PREFIX = "vibelink_ad_personalization_v1_";
const TOAST_DURATION = 4200;

const DEFAULTS = Object.freeze({
  personalizationEnabled: false,
  useVibeLinkActivity: false,
  useCrossDeviceActivity: false,
});

function normalizePreferences(value = DEFAULTS) {
  return normalizeAdPreferences(value);
}

const PersonalizedAdsPage = {
  root: null,
  currentUser: null,
  state: normalizePreferences(),
  savedState: normalizePreferences(),
  cloudReady: false,
  isSaving: false,
  openingConsent: false,
  eventController: null,
  authUnsubscribe: null,
  preferenceUnsubscribe: null,
  toastTimer: null,
  syncRevision: 0,

  translate(key) {
    const value = window.LanguageProvider?.getText?.(key);
    return value && value !== key ? value : key;
  },

  applyTranslations() {
    window.LanguageProvider?.translatePage?.();
    this.root?.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
      const key = element.dataset.i18nAriaLabel;
      if (key) element.setAttribute("aria-label", this.translate(key));
    });
    this.renderMode();
    this.renderConsentControl();
  },

  renderConsentControl() {
    const button = this.root?.querySelector("[data-google-consent]");
    if (!button) return;
    button.disabled = this.openingConsent;
    button.setAttribute("aria-busy", String(this.openingConsent));
  },

  async openConsentChoices() {
    if (this.openingConsent) return;
    if (!ADSENSE_CONFIG.privacyReviewed || !ADSENSE_CONFIG.consentMessagePublished) {
      this.showToast("info", "ads_consent_title", "ads_consent_not_configured");
      return;
    }
    const revision = this.syncRevision;
    this.openingConsent = true;
    this.renderConsentControl();
    try {
      const opened = await getGoogleConsent().openChoices();
      if (!opened && revision === this.syncRevision) {
        this.showToast("error", "ads_consent_title", "ads_consent_unavailable");
      }
    } catch {
      if (revision === this.syncRevision) {
        this.showToast("error", "ads_consent_title", "ads_consent_unavailable");
      }
    } finally {
      if (revision === this.syncRevision) {
        this.openingConsent = false;
        this.renderConsentControl();
      }
    }
  },

  cacheKey(uid) {
    return `${CACHE_PREFIX}${uid}`;
  },

  readCache(uid) {
    try {
      const value = JSON.parse(localStorage.getItem(this.cacheKey(uid)) || "null");
      return value && typeof value === "object"
        ? normalizePreferences(value)
        : normalizePreferences();
    } catch {
      return normalizePreferences();
    }
  },

  writeCache(uid, value = this.state) {
    try {
      localStorage.setItem(this.cacheKey(uid), JSON.stringify(normalizePreferences(value)));
    } catch (error) {
      console.warn("Ad preference cache could not be updated:", error);
    }
  },

  renderMode() {
    if (!this.root) return;
    const personalized = this.state.personalizationEnabled;
    const mode = this.root.querySelector("#personalized-ads-mode");

    if (mode) {
      mode.dataset.mode = personalized ? "personalized" : "contextual";
      mode.textContent = this.translate(
        personalized
          ? "personalized_ads_mode_personalized"
          : "personalized_ads_mode_contextual",
      );
    }

    this.root.querySelectorAll("[data-mode-card]").forEach((card) => {
      card.classList.toggle(
        "is-active",
        card.dataset.modeCard === (personalized ? "personalized" : "contextual"),
      );
    });
  },

  renderControls() {
    if (!this.root) return;

    this.root.querySelectorAll("[data-preference-key]").forEach((button) => {
      const key = button.dataset.preferenceKey;
      const isMaster = key === "personalizationEnabled";
      const dependentDisabled = !isMaster && !this.state.personalizationEnabled;
      button.setAttribute("aria-checked", String(Boolean(this.state[key])));
      button.disabled = this.isSaving || !this.cloudReady || dependentDisabled;
      button.closest(".personalized-ads__control")
        ?.classList.toggle("is-dependent-disabled", dependentDisabled);
    });

    this.renderMode();
  },

  ensureToast() {
    let toast = document.getElementById("personalized-ads-toast");
    if (toast) return toast;

    toast = document.createElement("div");
    toast.id = "personalized-ads-toast";
    toast.className = "personalized-ads__toast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    toast.setAttribute("aria-atomic", "true");
    toast.innerHTML = `
      <span class="personalized-ads__toast-icon" aria-hidden="true"><i class="fa-solid fa-circle-check"></i></span>
      <span class="personalized-ads__toast-copy"><strong></strong><span></span></span>
      <button class="personalized-ads__toast-close" type="button"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
    `;
    toast.querySelector("button")?.addEventListener("click", () => this.hideToast());
    document.body.appendChild(toast);
    return toast;
  },

  hideToast() {
    window.clearTimeout(this.toastTimer);
    this.toastTimer = null;
    document.getElementById("personalized-ads-toast")?.classList.remove("is-visible");
  },

  showToast(type, titleKey, messageKey) {
    const toast = this.ensureToast();
    toast.dataset.type = type;
    toast.querySelector(".personalized-ads__toast-icon i").className = type === "error"
      ? "fa-solid fa-circle-exclamation"
      : type === "info" ? "fa-solid fa-circle-info" : "fa-solid fa-circle-check";
    toast.querySelector("strong").textContent = this.translate(titleKey);
    toast.querySelector(".personalized-ads__toast-copy span").textContent = this.translate(messageKey);
    toast.querySelector("button")?.setAttribute("aria-label", this.translate("common_close"));

    this.hideToast();
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => toast.classList.add("is-visible"));
    });
    this.toastTimer = window.setTimeout(() => this.hideToast(), TOAST_DURATION);
  },

  subscribeToPreferences(user) {
    this.preferenceUnsubscribe?.();
    this.preferenceUnsubscribe = null;
    this.syncRevision += 1;
    const revision = this.syncRevision;

    this.state = this.readCache(user.uid);
    this.savedState = normalizePreferences(this.state);
    this.cloudReady = false;
    this.renderControls();

    this.preferenceUnsubscribe = onSnapshot(
      doc(db, COLLECTION, user.uid),
      { includeMetadataChanges: true },
      (snapshot) => {
        if (revision !== this.syncRevision || this.isSaving) return;
        // Cached preferences render instantly, but cannot authorize an ad request or a write.
        this.cloudReady = !snapshot.metadata.fromCache;
        this.state = normalizePreferences(snapshot.exists() ? snapshot.data() : DEFAULTS);
        this.savedState = normalizePreferences(this.state);
        this.writeCache(user.uid);
        this.renderControls();
      },
      (error) => {
        if (revision !== this.syncRevision) return;
        console.error("Ad preference synchronization failed:", error);
        this.cloudReady = false;
        this.showToast("error", "personalized_ads_toast_error_title", "personalized_ads_sync_error");
        this.renderControls();
      },
    );
  },

  async updatePreference(key) {
    if (
      this.isSaving ||
      !this.cloudReady ||
      !this.currentUser ||
      key !== "personalizationEnabled"
    ) return;

    const previous = normalizePreferences(this.state);
    const uid = this.currentUser.uid;
    const revision = this.syncRevision;
    this.state[key] = !this.state[key];
    const selected = this.state[key];
    this.isSaving = true;
    this.renderControls();

    try {
      const reference = doc(db, COLLECTION, uid);
      const saved = await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(reference);
        if (revision !== this.syncRevision || auth.currentUser?.uid !== uid) {
          throw new Error("Account changed before saving ad preferences.");
        }
        const next = { ...normalizePreferences(snapshot.data()), personalizationEnabled: selected };
        if (!snapshot.exists()) {
          transaction.set(reference, {
            uid, ...next,
            schemaVersion: SCHEMA_VERSION,
            personalizationPolicyVersion: 1,
            personalizationChoiceUpdatedAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (snapshot.data().personalizationEnabled !== selected) {
          transaction.update(reference, {
            personalizationEnabled: selected,
            personalizationChoiceUpdatedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return next;
      });
      if (revision !== this.syncRevision) return;
      this.state = saved;
      this.savedState = normalizePreferences(this.state);
      this.writeCache(uid);
      window.dispatchEvent(new CustomEvent("vibelink:ad-preferences-changed", {
        detail: { uid, personalizationEnabled: selected },
      }));
      this.showToast(
        "success",
        "personalized_ads_toast_saved_title",
        this.state.personalizationEnabled
          ? "personalized_ads_toast_saved_personalized"
          : "personalized_ads_toast_saved_contextual",
      );
    } catch (error) {
      if (revision !== this.syncRevision) return;
      console.error("Ad preference update failed:", error);
      this.state = previous;
      this.writeCache(uid);
      this.showToast("error", "personalized_ads_toast_error_title", "personalized_ads_toast_error_message");
    } finally {
      if (revision === this.syncRevision) {
        this.isSaving = false;
        this.renderControls();
      }
    }
  },

  init(containerId = "settings-subpage-content") {
    const container = document.getElementById(containerId);
    const root = container?.querySelector?.(".personalized-ads") || document.querySelector(".personalized-ads");
    if (!root) return;
    if (this.root && this.root !== root) this.destroy();
    if (root.dataset.ready === "true") {
      this.root = root;
      this.applyTranslations();
      return;
    }

    this.root = root;
    this.eventController = new AbortController();
    const { signal } = this.eventController;
    root.dataset.ready = "true";
    this.applyTranslations();
    this.renderControls();

    root.addEventListener("click", (event) => {
      const control = event.target.closest("[data-preference-key]");
      if (control && root.contains(control)) void this.updatePreference(control.dataset.preferenceKey);
      if (event.target.closest("[data-google-consent]")) void this.openConsentChoices();
    }, { signal });
    window.addEventListener("vibelink:language-changed", () => this.applyTranslations(), { signal });

    this.authUnsubscribe = onAuthStateChanged(auth, (user) => {
      this.currentUser = user;
      this.isSaving = false;
      this.openingConsent = false;
      this.renderConsentControl();
      this.preferenceUnsubscribe?.();
      this.preferenceUnsubscribe = null;

      if (!user) {
        this.syncRevision += 1;
        this.cloudReady = false;
        this.state = normalizePreferences();
        this.showToast("error", "personalized_ads_sign_in_title", "personalized_ads_sign_in_required");
        this.renderControls();
        return;
      }
      this.subscribeToPreferences(user);
    });
  },

  destroy() {
    this.eventController?.abort();
    this.authUnsubscribe?.();
    this.preferenceUnsubscribe?.();
    this.hideToast();
    document.getElementById("personalized-ads-toast")?.remove();
    this.syncRevision += 1;
    this.root?.removeAttribute("data-ready");
    this.root = null;
    this.currentUser = null;
    this.state = normalizePreferences();
    this.savedState = normalizePreferences();
    this.cloudReady = false;
    this.isSaving = false;
    this.openingConsent = false;
    this.eventController = null;
    this.authUnsubscribe = null;
    this.preferenceUnsubscribe = null;
  },
};

export function initPersonalizedAds(containerId = "settings-subpage-content") {
  PersonalizedAdsPage.init(containerId);
}

export function destroyPersonalizedAds() {
  PersonalizedAdsPage.destroy();
}

window.initPersonalizedAds = initPersonalizedAds;
window.destroyPersonalizedAds = destroyPersonalizedAds;
