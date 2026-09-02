import { ADSENSE_CONFIG } from "../../../ads/adsense.config.mjs";

function advertiserActivityMode(config = ADSENSE_CONFIG) {
  return config.siteApproved === true ? "provider" : "paused";
}

const AdvertiserActivityPage = {
  root: null,
  events: null,
  mode: "paused",

  text(key) {
    return window.LanguageProvider?.getText?.(key) || key;
  },

  applyTranslations() {
    if (!this.root) return;

    this.root.querySelectorAll("[data-i18n]").forEach((element) => {
      element.textContent = this.text(element.dataset.i18n);
    });

    this.root.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
      element.setAttribute("aria-label", this.text(element.dataset.i18nAriaLabel));
    });

    this.render();
  },

  render() {
    if (!this.root) return;

    this.mode = advertiserActivityMode(ADSENSE_CONFIG);
    const statusCard = this.root.querySelector("[data-advertiser-activity-mode]");
    const statusTitle = this.root.querySelector("[data-advertiser-activity-status-title]");
    const statusNote = this.root.querySelector("[data-advertiser-activity-status-note]");
    const statusBadge = this.root.querySelector("[data-advertiser-activity-status]");
    const emptyCopy = this.root.querySelector("[data-advertiser-activity-empty]");

    if (statusCard) statusCard.dataset.advertiserActivityMode = this.mode;
    if (statusTitle) statusTitle.textContent = this.text(`advertiser_activity_state_${this.mode}`);
    if (statusNote) statusNote.textContent = this.text(`advertiser_activity_state_${this.mode}_note`);
    if (statusBadge) statusBadge.textContent = this.text(`advertiser_activity_badge_${this.mode}`);
    if (emptyCopy) emptyCopy.textContent = this.text(`advertiser_activity_empty_${this.mode}`);
  },

  init(containerId = "settings-subpage-content") {
    const container = document.getElementById(containerId);
    const root = container?.querySelector(".advertiser-activity");
    if (!root) return false;
    if (this.root === root && root.dataset.ready === "true") return true;

    this.destroy();
    this.root = root;
    this.root.dataset.ready = "true";
    this.events = new AbortController();
    window.addEventListener("vibelink:language-changed", () => this.applyTranslations(), {
      signal: this.events.signal,
    });
    this.applyTranslations();
    return true;
  },

  destroy() {
    this.events?.abort();
    if (this.root) delete this.root.dataset.ready;
    this.root = null;
    this.events = null;
    this.mode = "paused";
  },
};

export function initAdvertiserActivity(containerId = "settings-subpage-content") {
  return AdvertiserActivityPage.init(containerId);
}

export function destroyAdvertiserActivity() {
  AdvertiserActivityPage.destroy();
}

window.initAdvertiserActivity = initAdvertiserActivity;
window.destroyAdvertiserActivity = destroyAdvertiserActivity;
