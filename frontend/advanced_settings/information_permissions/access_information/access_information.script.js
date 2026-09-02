import { auth, app } from "../../../login/firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";

const REGION = "us-central1";
const VIEW_TRANSITION_MS = 420;
const functions = getFunctions(app, REGION);
const getAccessInformationOverview = httpsCallable(functions, "getAccessInformationOverview");
const memoryCache = new Map();

const CATEGORY_META = Object.freeze({
  account: Object.freeze({
    label: "access_information_account_label",
    title: "access_information_account_title",
    description: "access_information_account_description",
    icon: "fa-solid fa-id-card",
  }),
  activity: Object.freeze({
    label: "access_information_activity_label",
    title: "access_information_activity_title",
    description: "access_information_activity_description",
    icon: "fa-solid fa-layer-group",
  }),
  connections: Object.freeze({
    label: "access_information_connections_label",
    title: "access_information_connections_title",
    description: "access_information_connections_description",
    icon: "fa-solid fa-user-group",
  }),
  preferences: Object.freeze({
    label: "access_information_preferences_label",
    title: "access_information_preferences_title",
    description: "access_information_preferences_description",
    icon: "fa-solid fa-sliders",
  }),
  security: Object.freeze({
    label: "access_information_security_label",
    title: "access_information_security_title",
    description: "access_information_security_description",
    icon: "fa-solid fa-shield-halved",
  }),
  support: Object.freeze({
    label: "access_information_support_label",
    title: "access_information_support_title",
    description: "access_information_support_description",
    icon: "fa-solid fa-life-ring",
  }),
});

function finiteNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function safeString(value, maximum = 240) {
  return String(value ?? "").trim().slice(0, maximum);
}

function normalizePayload(raw = {}, user = null) {
  const account = raw.account && typeof raw.account === "object" ? raw.account : {};
  const activity = raw.activity && typeof raw.activity === "object" ? raw.activity : {};
  const connections = raw.connections && typeof raw.connections === "object" ? raw.connections : {};
  const preferences = raw.preferences && typeof raw.preferences === "object" ? raw.preferences : {};
  const security = raw.security && typeof raw.security === "object" ? raw.security : {};
  const support = raw.support && typeof raw.support === "object" ? raw.support : {};

  return {
    generatedAt: safeString(raw.generatedAt, 64) || new Date().toISOString(),
    account: {
      displayName: safeString(account.displayName || user?.displayName),
      username: safeString(account.username),
      email: safeString(account.email || user?.email),
      emailVerified: Boolean(account.emailVerified ?? user?.emailVerified),
      phoneNumber: safeString(account.phoneNumber || user?.phoneNumber),
      createdAt: safeString(account.createdAt || user?.metadata?.creationTime, 64),
      accountType: safeString(account.accountType || (user?.isAnonymous ? "anonymous" : "registered"), 40),
      accountStatus: safeString(account.accountStatus || "active", 40),
      signInProviders: Array.isArray(account.signInProviders)
        ? account.signInProviders.map(value => safeString(value, 60)).filter(Boolean).slice(0, 8)
        : [],
      country: safeString(account.country, 100),
      language: safeString(account.language, 40),
    },
    activity: {
      posts: finiteNumber(activity.posts),
      savedItems: finiteNumber(activity.savedItems),
      journalEntries: finiteNumber(activity.journalEntries),
      notifications: finiteNumber(activity.notifications),
      activityRecords: finiteNumber(activity.activityRecords),
    },
    connections: {
      connections: finiteNumber(connections.connections),
      blockedUsers: finiteNumber(connections.blockedUsers),
      recoveryContacts: finiteNumber(connections.recoveryContacts),
      recoveryContactsReady: finiteNumber(connections.recoveryContactsReady),
      pendingRequests: finiteNumber(connections.pendingRequests),
      syncedContacts: finiteNumber(connections.syncedContacts),
      contactMatches: finiteNumber(connections.contactMatches),
      contactDiscoveryEnabled: Boolean(connections.contactDiscoveryEnabled),
    },
    preferences: {
      configuredAreas: finiteNumber(preferences.configuredAreas),
      language: safeString(preferences.language || account.language, 40),
      country: safeString(preferences.country || account.country, 100),
      adPersonalization: Boolean(preferences.adPersonalization),
      profileVisibility: safeString(preferences.profileVisibility || "default", 40),
      notificationsConfigured: Boolean(preferences.notificationsConfigured),
      accessibilityConfigured: Boolean(preferences.accessibilityConfigured),
    },
    security: {
      twoStepEnabled: Boolean(security.twoStepEnabled),
      twoStepFactorCount: finiteNumber(security.twoStepFactorCount),
      activeSessions: finiteNumber(security.activeSessions),
      trustedDevices: finiteNumber(security.trustedDevices),
      securityAlerts: finiteNumber(security.securityAlerts),
      recoveryMethods: finiteNumber(security.recoveryMethods),
    },
    support: {
      supportReports: finiteNumber(support.supportReports),
      contactForms: finiteNumber(support.contactForms),
      exportStatus: safeString(support.exportStatus || "none", 40),
      exportRequestedAt: safeString(support.exportRequestedAt, 64),
      deletionStatus: safeString(support.deletionStatus || "none", 40),
      lifecycleStatus: safeString(support.lifecycleStatus || account.accountStatus || "active", 40),
    },
  };
}

const AccessInformationPage = {
  root: null,
  events: null,
  unsubscribeAuth: null,
  currentUser: null,
  payload: null,
  activeCategory: "",
  requestRevision: 0,
  toastTimer: null,
  viewTransitionTimer: null,
  viewTransitionRevision: 0,
  isViewTransitioning: false,
  overviewScrollTop: 0,

  text(key, fallback = "") {
    const translated = window.LanguageProvider?.getText?.(key);
    return translated && translated !== key ? translated : (fallback || key);
  },

  interpolate(key, values = {}, fallback = "") {
    return Object.entries(values).reduce(
      (copy, [name, value]) => copy.replaceAll(`{${name}}`, String(value)),
      this.text(key, fallback),
    );
  },

  locale() {
    return window.LanguageProvider?.currentLang || document.documentElement.lang || "en";
  },

  number(value) {
    return new Intl.NumberFormat(this.locale()).format(finiteNumber(value));
  },

  date(value, options = { dateStyle: "medium" }) {
    if (!value) return this.text("access_information_not_available", "Not available");
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return this.text("access_information_not_available", "Not available");
    return new Intl.DateTimeFormat(this.locale(), options).format(parsed);
  },

  enumValue(value) {
    const normalized = safeString(value, 50).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    if (!normalized) return this.text("access_information_not_available", "Not available");
    return this.text(`access_information_value_${normalized}`, value);
  },

  yesNo(value) {
    return value
      ? this.text("access_information_value_enabled", "Enabled")
      : this.text("access_information_value_disabled", "Disabled");
  },

  applyTranslations() {
    if (!this.root) return;
    window.LanguageProvider?.translatePage?.();
    this.root.querySelectorAll("[data-i18n-aria-label]").forEach(element => {
      element.setAttribute("aria-label", this.text(element.dataset.i18nAriaLabel));
    });
    this.render();
  },

  resolveRows(category) {
    const data = this.payload || normalizePayload({}, this.currentUser);
    const rows = {
      account: [
        { icon: "fa-solid fa-user", label: "access_information_row_name", value: data.account.displayName || this.text("access_information_not_provided"), target: "edit-profile" },
        { icon: "fa-solid fa-at", label: "access_information_row_username", value: data.account.username ? `@${data.account.username.replace(/^@/, "")}` : this.text("access_information_not_provided"), target: "edit-profile" },
        { icon: "fa-solid fa-envelope", label: "access_information_row_email", value: data.account.email || this.text("access_information_not_provided"), tone: data.account.emailVerified ? "safe" : "warning", target: "email_address" },
        { icon: "fa-solid fa-circle-check", label: "access_information_row_email_status", value: data.account.emailVerified ? this.text("access_information_value_verified") : this.text("access_information_value_not_verified"), tone: data.account.emailVerified ? "safe" : "warning", target: "email_address" },
        { icon: "fa-solid fa-calendar", label: "access_information_row_created", value: this.date(data.account.createdAt) },
        { icon: "fa-solid fa-user-shield", label: "access_information_row_account_status", value: this.enumValue(data.account.accountStatus), tone: data.account.accountStatus === "active" ? "safe" : "warning", target: "account_ownership" },
        { icon: "fa-solid fa-address-card", label: "access_information_row_account_type", value: this.enumValue(data.account.accountType) },
        { icon: "fa-solid fa-key", label: "access_information_row_sign_in", value: data.account.signInProviders.length ? data.account.signInProviders.map(value => this.enumValue(value)).join(", ") : this.text("access_information_not_available") },
      ],
      activity: [
        { icon: "fa-solid fa-note-sticky", label: "access_information_row_posts", value: this.number(data.activity.posts) },
        { icon: "fa-solid fa-bookmark", label: "access_information_row_saved", value: this.number(data.activity.savedItems), target: "saved_content" },
        { icon: "fa-solid fa-book-open", label: "access_information_row_journal", value: this.number(data.activity.journalEntries) },
        { icon: "fa-solid fa-bell", label: "access_information_row_notifications", value: this.number(data.activity.notifications), target: "notifications" },
        { icon: "fa-solid fa-clock-rotate-left", label: "access_information_row_activity", value: this.number(data.activity.activityRecords), target: "activity_log" },
        { icon: "fa-solid fa-magnifying-glass", label: "access_information_row_search_history", value: this.text("access_information_open_separate"), target: "search_history" },
      ],
      connections: [
        { icon: "fa-solid fa-user-group", label: "access_information_row_connections", value: this.number(data.connections.connections) },
        { icon: "fa-solid fa-user-clock", label: "access_information_row_pending", value: this.number(data.connections.pendingRequests) },
        { icon: "fa-solid fa-address-book", label: "access_information_row_synced_contacts", value: this.number(data.connections.syncedContacts), target: "synced_contacts" },
        { icon: "fa-solid fa-user-check", label: "access_information_row_contact_matches", value: this.number(data.connections.contactMatches), target: "synced_contacts" },
        { icon: "fa-solid fa-user-slash", label: "access_information_row_blocked", value: this.number(data.connections.blockedUsers), target: "blocked_users" },
        { icon: "fa-solid fa-people-arrows-left-right", label: "access_information_row_recovery_contacts", value: this.number(data.connections.recoveryContacts), target: "recovery_contacts" },
        { icon: "fa-solid fa-shield-heart", label: "access_information_row_ready_contacts", value: this.number(data.connections.recoveryContactsReady), tone: data.connections.recoveryContactsReady >= 2 ? "safe" : "warning", target: "recovery_contacts" },
      ],
      preferences: [
        { icon: "fa-solid fa-language", label: "access_information_row_language", value: data.preferences.language || this.text("access_information_not_provided"), target: "language" },
        { icon: "fa-solid fa-earth-europe", label: "access_information_row_country", value: data.preferences.country || this.text("access_information_not_provided"), target: "country_region" },
        { icon: "fa-solid fa-rectangle-ad", label: "access_information_row_ads", value: data.preferences.adPersonalization ? this.text("access_information_value_personalized") : this.text("access_information_value_not_personalized"), target: "personalized_ads" },
        { icon: "fa-solid fa-eye", label: "access_information_row_visibility", value: this.enumValue(data.preferences.profileVisibility), target: "visibility" },
        { icon: "fa-solid fa-bell", label: "access_information_row_notification_preferences", value: this.yesNo(data.preferences.notificationsConfigured), target: "notifications" },
        { icon: "fa-solid fa-universal-access", label: "access_information_row_accessibility", value: this.yesNo(data.preferences.accessibilityConfigured), target: "accessibility" },
        { icon: "fa-solid fa-sliders", label: "access_information_row_configured_areas", value: this.number(data.preferences.configuredAreas) },
      ],
      security: [
        { icon: "fa-solid fa-shield-halved", label: "access_information_row_two_step", value: this.yesNo(data.security.twoStepEnabled), tone: data.security.twoStepEnabled ? "safe" : "warning", target: "two_step_verification" },
        { icon: "fa-solid fa-key", label: "access_information_row_two_step_methods", value: this.number(data.security.twoStepFactorCount), target: "two_step_verification" },
        { icon: "fa-solid fa-laptop", label: "access_information_row_sessions", value: this.number(data.security.activeSessions), target: "login_activity" },
        { icon: "fa-solid fa-display", label: "access_information_row_trusted_devices", value: this.number(data.security.trustedDevices), target: "trusted_devices" },
        { icon: "fa-solid fa-triangle-exclamation", label: "access_information_row_security_alerts", value: this.number(data.security.securityAlerts), target: "security_alerts" },
        { icon: "fa-solid fa-life-ring", label: "access_information_row_recovery_methods", value: this.number(data.security.recoveryMethods), target: "recovery_methods" },
      ],
      support: [
        { icon: "fa-solid fa-bug", label: "access_information_row_support_reports", value: this.number(data.support.supportReports), target: "report_issue" },
        { icon: "fa-solid fa-envelope-open-text", label: "access_information_row_contact_forms", value: this.number(data.support.contactForms) },
        { icon: "fa-solid fa-file-export", label: "access_information_row_export_status", value: this.enumValue(data.support.exportStatus), target: "export_information" },
        { icon: "fa-solid fa-calendar-check", label: "access_information_row_export_date", value: this.date(data.support.exportRequestedAt), target: "export_information" },
        { icon: "fa-solid fa-power-off", label: "access_information_row_lifecycle", value: this.enumValue(data.support.lifecycleStatus), tone: data.support.lifecycleStatus === "active" ? "safe" : "warning", target: "account_ownership" },
        { icon: "fa-solid fa-trash-can", label: "access_information_row_deletion", value: this.enumValue(data.support.deletionStatus), tone: data.support.deletionStatus === "none" ? "safe" : "danger", target: "deletion" },
      ],
    };
    return rows[category] || [];
  },

  categorySummary(category) {
    const data = this.payload || normalizePayload({}, this.currentUser);
    switch (category) {
      case "account":
        return data.account.emailVerified
          ? this.text("access_information_summary_verified", "Verified account")
          : this.text("access_information_summary_review", "Review account details");
      case "activity": {
        const total = data.activity.posts + data.activity.savedItems + data.activity.journalEntries;
        return this.interpolate("access_information_summary_items", { count: this.number(total) }, "{count} content items");
      }
      case "connections":
        return this.interpolate("access_information_summary_connections", { count: this.number(data.connections.connections), recovery: this.number(data.connections.recoveryContacts) }, "{count} connections · {recovery} recovery contacts");
      case "preferences":
        return this.interpolate("access_information_summary_preferences", { count: this.number(data.preferences.configuredAreas) }, "{count} configured areas");
      case "security":
        return this.interpolate("access_information_summary_security", { sessions: this.number(data.security.activeSessions), twoStep: this.yesNo(data.security.twoStepEnabled) }, "{sessions} sessions · 2FA {twoStep}");
      case "support":
        return this.interpolate("access_information_summary_support", { count: this.number(data.support.supportReports + data.support.contactForms) }, "{count} support records");
      default:
        return "";
    }
  },

  renderMetrics() {
    if (!this.root || !this.payload) return;
    const content = this.payload.activity.posts + this.payload.activity.savedItems + this.payload.activity.journalEntries;
    const created = this.payload.account.createdAt
      ? this.date(this.payload.account.createdAt, { month: "short", year: "numeric" })
      : this.text("access_information_not_available");
    const values = { areas: 6, created, content: this.number(content), sessions: this.number(this.payload.security.activeSessions) };
    Object.entries(values).forEach(([name, value]) => {
      const element = this.root.querySelector(`[data-access-information-metric="${name}"]`);
      if (element) element.textContent = String(value);
    });
  },

  renderSummaries() {
    if (!this.root) return;
    Object.keys(CATEGORY_META).forEach(category => {
      const element = this.root.querySelector(`[data-access-category-summary="${category}"]`);
      if (element) element.textContent = this.payload ? this.categorySummary(category) : this.text("access_information_loading_short");
    });
  },

  createRow(row) {
    const element = document.createElement("div");
    element.className = "access-information__row";

    const icon = document.createElement("span");
    icon.className = "access-information__row-icon";
    icon.setAttribute("aria-hidden", "true");
    const iconGlyph = document.createElement("i");
    iconGlyph.className = row.icon;
    icon.append(iconGlyph);

    const copy = document.createElement("div");
    copy.className = "access-information__row-copy";
    const label = document.createElement("strong");
    label.textContent = this.text(row.label);
    const value = document.createElement("span");
    value.textContent = row.value;
    if (row.tone) value.classList.add(`access-information__row-value--${row.tone}`);
    copy.append(label, value);
    element.append(icon, copy);

    if (row.target) {
      const action = document.createElement("button");
      action.type = "button";
      action.className = "access-information__row-action";
      action.dataset.settingsTarget = row.target;
      action.textContent = this.text("access_information_manage", "Manage");
      element.append(action);
    }

    return element;
  },

  renderDetail() {
    if (!this.root || !this.activeCategory) return;
    const meta = CATEGORY_META[this.activeCategory];
    if (!meta) return;
    const label = this.root.querySelector("[data-access-detail-label]");
    const title = this.root.querySelector("[data-access-detail-title]");
    const description = this.root.querySelector("[data-access-detail-description]");
    const icon = this.root.querySelector("[data-access-detail-icon] i");
    const rows = this.root.querySelector("[data-access-information-rows]");
    if (label) label.textContent = this.text(meta.label);
    if (title) title.textContent = this.text(meta.title);
    if (description) description.textContent = this.text(meta.description);
    if (icon) icon.className = meta.icon;
    rows?.replaceChildren(...this.resolveRows(this.activeCategory).map(row => this.createRow(row)));
  },

  renderUpdatedAt() {
    const element = this.root?.querySelector("[data-access-information-updated]");
    if (!element) return;
    element.textContent = this.payload
      ? this.interpolate("access_information_updated", { date: this.date(this.payload.generatedAt, { dateStyle: "medium", timeStyle: "short" }) }, "Updated {date}")
      : this.text("access_information_checking");
  },

  render() {
    if (!this.root) return;
    this.renderMetrics();
    this.renderSummaries();
    this.renderUpdatedAt();
    this.renderDetail();
  },

  setBusy(busy) {
    const button = this.root?.querySelector("[data-access-information-refresh]");
    if (!button) return;
    button.disabled = busy;
    button.classList.toggle("is-loading", busy);
  },

  showNotice(message = "") {
    const notice = this.root?.querySelector("[data-access-information-notice]");
    const copy = this.root?.querySelector("[data-access-information-notice-copy]");
    if (!notice || !copy) return;
    copy.textContent = message;
    notice.hidden = !message;
  },

  showToast(type, title, message) {
    const toast = this.root?.querySelector("[data-access-information-toast]");
    if (!toast) return;
    window.clearTimeout(this.toastTimer);
    toast.dataset.type = type;
    toast.querySelector("[data-access-information-toast-title]").textContent = title;
    toast.querySelector("[data-access-information-toast-message]").textContent = message;
    const glyph = toast.querySelector(".access-information__toast-icon i");
    if (glyph) glyph.className = type === "error" ? "fa-solid fa-circle-exclamation" : "fa-solid fa-circle-check";
    toast.hidden = false;
    this.toastTimer = window.setTimeout(() => { if (toast) toast.hidden = true; }, 4200);
  },

  async resolveUser() {
    if (auth.currentUser) return auth.currentUser;
    return new Promise(resolve => {
      let settled = false;
      let timer = null;
      let unsubscribe = () => {};
      const finish = user => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        unsubscribe();
        resolve(user || null);
      };
      unsubscribe = onAuthStateChanged(auth, finish, () => finish(null));
      timer = window.setTimeout(() => finish(auth.currentUser), 4500);
    });
  },

  async load({ manual = false } = {}) {
    const revision = ++this.requestRevision;
    this.setBusy(true);
    this.showNotice("");
    try {
      const user = this.currentUser || await this.resolveUser();
      if (revision !== this.requestRevision || !this.root) return;
      this.currentUser = user;
      if (!user) {
        throw Object.assign(new Error("Authentication is required."), { code: "unauthenticated" });
      }

      const cached = memoryCache.get(user.uid);
      if (!this.payload && cached) {
        this.payload = cached;
        this.render();
      }

      const result = await getAccessInformationOverview({});
      if (revision !== this.requestRevision || !this.root) return;
      this.payload = normalizePayload(result?.data, user);
      memoryCache.set(user.uid, this.payload);
      this.render();
      if (manual) {
        this.showToast("success", this.text("access_information_toast_updated_title"), this.text("access_information_toast_updated_message"));
      }
    } catch (error) {
      if (revision !== this.requestRevision || !this.root) return;
      console.error("Access information overview failed:", error);
      if (!this.payload && this.currentUser) {
        this.payload = normalizePayload({}, this.currentUser);
        this.render();
      }
      const message = error?.code?.includes("unauthenticated")
        ? this.text("access_information_sign_in_required")
        : this.text("access_information_load_error");
      this.showNotice(message);
      if (manual) this.showToast("error", this.text("access_information_toast_error_title"), message);
    } finally {
      if (revision === this.requestRevision) this.setBusy(false);
    }
  },

  prefersReducedMotion() {
    return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ||
      document.documentElement.classList.contains("reduce-motion") ||
      document.body.classList.contains("reduce-motion");
  },

  clearViewTransition() {
    if (this.viewTransitionTimer) {
      window.clearTimeout(this.viewTransitionTimer);
      this.viewTransitionTimer = null;
    }
  },

  syncHeaderBackNavigation(isCategoryOpen = Boolean(this.activeCategory)) {
    const backButton = this.root?.querySelector(".access-information__back");
    if (!backButton) return;

    if (isCategoryOpen) {
      delete backButton.dataset.settingsBack;
      backButton.dataset.accessInformationDetailBack = "";
      backButton.dataset.i18nAriaLabel = "access_information_all_categories";
      backButton.setAttribute(
        "aria-label",
        this.text("access_information_all_categories", "All information"),
      );
      return;
    }

    delete backButton.dataset.accessInformationDetailBack;
    backButton.dataset.settingsBack = "";
    backButton.dataset.i18nAriaLabel = "access_information_back_aria";
    backButton.setAttribute(
      "aria-label",
      this.text("access_information_back_aria", "Back to Information and Permissions"),
    );
  },

  finishOpeningCategory(revision, previous) {
    if (revision !== this.viewTransitionRevision || !this.root) return;
    const viewport = this.root.querySelector("[data-access-information-viewport]");
    const overview = this.root.querySelector('[data-access-information-view="overview"]');
    const detail = this.root.querySelector('[data-access-information-view="detail"]');
    if (!viewport || !overview || !detail) return;

    overview.hidden = true;
    overview.setAttribute("aria-hidden", "true");
    detail.hidden = false;
    detail.setAttribute("aria-hidden", "false");
    viewport.classList.remove("is-transitioning");
    viewport.style.removeProperty("height");
    this.isViewTransitioning = false;
    detail.querySelector("[data-access-information-detail-back]")?.focus({ preventScroll: true });
    if (previous) previous.inert = true;
  },

  openCategory(category) {
    if (!CATEGORY_META[category] || !this.root || this.isViewTransitioning) return;
    this.activeCategory = category;
    this.syncHeaderBackNavigation(true);
    this.renderDetail();
    const viewport = this.root.querySelector("[data-access-information-viewport]");
    const overview = this.root.querySelector('[data-access-information-view="overview"]');
    const detail = this.root.querySelector('[data-access-information-view="detail"]');
    if (!viewport || !overview || !detail) return;

    this.clearViewTransition();
    const revision = ++this.viewTransitionRevision;
    const drawer = this.root.closest(".settings-subpage-drawer");
    this.overviewScrollTop = drawer?.scrollTop || 0;
    this.isViewTransitioning = true;
    viewport.classList.add("is-transitioning");
    overview.hidden = false;
    detail.hidden = false;
    overview.inert = true;
    detail.inert = false;
    overview.setAttribute("aria-hidden", "true");
    detail.setAttribute("aria-hidden", "false");
    viewport.style.height = `${overview.scrollHeight}px`;

    if (this.prefersReducedMotion()) {
      viewport.classList.add("is-detail");
      drawer?.scrollTo?.({ top: 0, behavior: "auto" });
      this.finishOpeningCategory(revision, overview);
      return;
    }

    void viewport.offsetWidth;
    let transitionStarted = false;
    const startTransition = () => {
      if (transitionStarted || revision !== this.viewTransitionRevision || !this.root) return;
      transitionStarted = true;
      viewport.classList.add("is-detail");
      viewport.style.height = `${detail.scrollHeight}px`;
      drawer?.scrollTo?.({ top: 0, behavior: "smooth" });
    };
    window.requestAnimationFrame(startTransition);
    window.setTimeout(startTransition, 32);

    this.viewTransitionTimer = window.setTimeout(
      () => this.finishOpeningCategory(revision, overview),
      VIEW_TRANSITION_MS + 32,
    );
  },

  closeCategory() {
    if (!this.root || !this.activeCategory || this.isViewTransitioning) return;
    const previous = this.activeCategory;
    const viewport = this.root.querySelector("[data-access-information-viewport]");
    const overview = this.root.querySelector('[data-access-information-view="overview"]');
    const detail = this.root.querySelector('[data-access-information-view="detail"]');
    if (!viewport || !overview || !detail) return;

    this.clearViewTransition();
    const revision = ++this.viewTransitionRevision;
    const drawer = this.root.closest(".settings-subpage-drawer");
    this.isViewTransitioning = true;
    viewport.classList.add("is-transitioning");
    overview.hidden = false;
    detail.hidden = false;
    overview.inert = false;
    detail.inert = true;
    overview.setAttribute("aria-hidden", "false");
    detail.setAttribute("aria-hidden", "true");
    viewport.style.height = `${detail.scrollHeight}px`;

    const finish = () => {
      if (revision !== this.viewTransitionRevision || !this.root) return;
      detail.hidden = true;
      viewport.classList.remove("is-transitioning");
      viewport.style.removeProperty("height");
      this.activeCategory = "";
      this.syncHeaderBackNavigation(false);
      this.isViewTransitioning = false;
      drawer?.scrollTo?.({ top: this.overviewScrollTop, behavior: "auto" });
      this.root.querySelector(`[data-access-category="${previous}"]`)?.focus({ preventScroll: true });
    };

    if (this.prefersReducedMotion()) {
      viewport.classList.remove("is-detail");
      finish();
      return;
    }

    void viewport.offsetWidth;
    let transitionStarted = false;
    const startTransition = () => {
      if (transitionStarted || revision !== this.viewTransitionRevision || !this.root) return;
      transitionStarted = true;
      viewport.classList.remove("is-detail");
      viewport.style.height = `${overview.scrollHeight}px`;
      drawer?.scrollTo?.({ top: this.overviewScrollTop, behavior: "smooth" });
    };
    window.requestAnimationFrame(startTransition);
    window.setTimeout(startTransition, 32);

    this.viewTransitionTimer = window.setTimeout(finish, VIEW_TRANSITION_MS + 32);
  },

  filterCategories(value) {
    if (!this.root) return;
    const query = safeString(value, 100).toLocaleLowerCase(this.locale());
    let visible = 0;
    this.root.querySelectorAll("[data-access-category]").forEach(card => {
      const haystack = `${card.textContent} ${card.dataset.searchTerms || ""}`.toLocaleLowerCase(this.locale());
      const matches = !query || haystack.includes(query);
      card.hidden = !matches;
      if (matches) visible += 1;
    });
    const clear = this.root.querySelector("[data-access-information-clear]");
    const grid = this.root.querySelector("[data-access-information-grid]");
    const empty = this.root.querySelector("[data-access-information-empty]");
    if (clear) clear.hidden = !query;
    if (grid) grid.hidden = visible === 0;
    if (empty) empty.hidden = visible !== 0;
  },

  setTooltipOpen(open) {
    const wrapper = this.root?.querySelector(".access-information__tooltip-wrapper");
    const button = this.root?.querySelector("#access-information-info");
    wrapper?.classList.toggle("is-open", open);
    button?.setAttribute("aria-expanded", String(open));
  },

  handleClick(event) {
    const info = event.target.closest("#access-information-info");
    if (info) {
      const wrapper = info.closest(".access-information__tooltip-wrapper");
      this.setTooltipOpen(!wrapper?.classList.contains("is-open"));
      return;
    }
    const category = event.target.closest("[data-access-category]");
    if (category) {
      this.openCategory(category.dataset.accessCategory);
      return;
    }
    if (event.target.closest("[data-access-information-detail-back]")) {
      this.closeCategory();
      return;
    }
    if (event.target.closest("[data-access-information-refresh], [data-access-information-retry]")) {
      this.load({ manual: true });
      return;
    }
    if (event.target.closest("[data-access-information-clear]")) {
      const input = this.root.querySelector("[data-access-information-search]");
      if (input) input.value = "";
      this.filterCategories("");
      input?.focus();
    }
  },

  init(containerId = "settings-subpage-content") {
    const container = document.getElementById(containerId);
    const root = container?.matches?.("#access-information") ? container : container?.querySelector?.("#access-information");
    if (!root) return false;
    if (this.root === root && root.dataset.ready === "true") {
      this.applyTranslations();
      return true;
    }
    this.destroy();
    this.root = root;
    this.root.dataset.ready = "true";
    this.syncHeaderBackNavigation(false);
    this.events = new AbortController();
    const { signal } = this.events;

    root.addEventListener("click", event => this.handleClick(event), { signal });
    root.querySelector("[data-access-information-search]")?.addEventListener("input", event => this.filterCategories(event.target.value), { signal });
    document.addEventListener("click", event => {
      if (!event.target.closest(".access-information__tooltip-wrapper")) this.setTooltipOpen(false);
    }, { signal });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && this.activeCategory) this.closeCategory();
      else if (event.key === "Escape") this.setTooltipOpen(false);
    }, { signal });
    window.addEventListener("vibelink:language-changed", () => this.applyTranslations(), { signal });

    this.applyTranslations();
    this.load();
    return true;
  },

  destroy() {
    this.requestRevision += 1;
    this.viewTransitionRevision += 1;
    this.clearViewTransition();
    this.events?.abort();
    this.unsubscribeAuth?.();
    window.clearTimeout(this.toastTimer);
    if (this.root) delete this.root.dataset.ready;
    this.root = null;
    this.events = null;
    this.unsubscribeAuth = null;
    this.currentUser = null;
    this.payload = null;
    this.activeCategory = "";
    this.toastTimer = null;
    this.isViewTransitioning = false;
    this.overviewScrollTop = 0;
  },
};

export function initAccessInformation(containerId = "settings-subpage-content") {
  return AccessInformationPage.init(containerId);
}

export function destroyAccessInformation() {
  AccessInformationPage.destroy();
}

window.initAccessInformation = initAccessInformation;
window.destroyAccessInformation = destroyAccessInformation;
