import {
  auth,
  db,
} from "../../../login/firebase-config.js";

import {
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

import {
  doc,
  onSnapshot,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

import {
  getStoredSecuritySessionContext,
  preloadSecurityCheckup,
  readPreloadedSecurityCheckup,
} from "../../../security_alerts.bootstrap.js";

const SECURITY_CHECKUP_AUTO_REFRESH_MS = 30000;

const CHECK_PRESENTATION = Object.freeze({
  account_saved: Object.freeze({
    icon: "fa-solid fa-user-shield",
    titleKey: "security_checkup_check_account_saved_title",
    completeDescriptionKey:
      "security_checkup_check_account_saved_complete_desc",
    actionDescriptionKey:
      "security_checkup_check_account_saved_action_desc",
    blockedDescriptionKey:
      "security_checkup_check_account_saved_blocked_desc",
    actionKey: "security_checkup_action_save_account",
    blockedActionKey: "security_checkup_action_unavailable",
    page: "email_address",
    parent: "contact_information",
  }),

  email_verified: Object.freeze({
    icon: "fa-solid fa-envelope-circle-check",
    titleKey: "security_checkup_check_email_verified_title",
    completeDescriptionKey:
      "security_checkup_check_email_verified_complete_desc",
    actionDescriptionKey:
      "security_checkup_check_email_verified_action_desc",
    blockedDescriptionKey:
      "security_checkup_check_email_verified_blocked_desc",
    actionKey: "security_checkup_action_verify_email",
    blockedActionKey: "security_checkup_action_save_account_first",
    page: "email_address",
    parent: "contact_information",
  }),

  two_step_enabled: Object.freeze({
    icon: "fa-solid fa-shield-halved",
    titleKey: "security_checkup_check_two_step_title",
    completeDescriptionKey:
      "security_checkup_check_two_step_complete_desc",
    actionDescriptionKey:
      "security_checkup_check_two_step_action_desc",
    blockedDescriptionKey:
      "security_checkup_check_two_step_blocked_desc",
    actionKey: "security_checkup_action_enable_two_step",
    blockedActionKey: "security_checkup_action_verify_email_first",
    page: "two_step_verification",
    parent: "password_security",
  }),

  no_critical_alerts: Object.freeze({
    icon: "fa-solid fa-triangle-exclamation",
    titleKey: "security_checkup_check_critical_alerts_title",
    completeDescriptionKey:
      "security_checkup_check_critical_alerts_complete_desc",
    actionDescriptionKey:
      "security_checkup_check_critical_alerts_action_desc",
    blockedDescriptionKey:
      "security_checkup_check_critical_alerts_blocked_desc",
    actionKey: "security_checkup_action_review_alerts",
    blockedActionKey: "security_checkup_action_unavailable",
    page: "security_alerts",
    parent: "password_security",
  }),

  current_installation_recognized: Object.freeze({
    icon: "fa-solid fa-laptop-shield",
    titleKey: "security_checkup_check_current_device_title",
    completeDescriptionKey:
      "security_checkup_check_current_device_complete_desc",
    actionDescriptionKey:
      "security_checkup_check_current_device_action_desc",
    blockedDescriptionKey:
      "security_checkup_check_current_device_blocked_desc",
    actionKey: "security_checkup_action_review_device",
    blockedActionKey: "security_checkup_action_unavailable",
    page: "security_alerts",
    parent: "password_security",
  }),

  external_alert_channel: Object.freeze({
    icon: "fa-solid fa-bell",
    titleKey: "security_checkup_check_external_alerts_title",
    completeDescriptionKey:
      "security_checkup_check_external_alerts_complete_desc",
    actionDescriptionKey:
      "security_checkup_check_external_alerts_action_desc",
    blockedDescriptionKey:
      "security_checkup_check_external_alerts_blocked_desc",
    actionKey: "security_checkup_action_configure_alerts",
    blockedActionKey: "security_checkup_action_verify_email_first",
    page: "security_alerts",
    parent: "password_security",
  }),

  active_sessions_reviewed: Object.freeze({
    icon: "fa-solid fa-clock-rotate-left",
    titleKey: "security_checkup_check_sessions_title",
    completeDescriptionKey:
      "security_checkup_check_sessions_complete_desc",
    actionDescriptionKey:
      "security_checkup_check_sessions_action_desc",
    blockedDescriptionKey:
      "security_checkup_check_sessions_blocked_desc",
    actionKey: "security_checkup_action_review_sessions",
    blockedActionKey: "security_checkup_action_unavailable",
    page: "login_activity",
    parent: "password_security",
  }),
});

const CHECK_STATUS_VALUES = new Set([
  "complete",
  "recommended",
  "urgent",
  "blocked",
  "unavailable",
]);

const CHECK_PRIORITY_VALUES = new Set([
  "urgent",
  "high",
  "recommended",
  "optional",
]);

const PRIORITY_ORDER = Object.freeze({
  urgent: 0,
  high: 1,
  recommended: 2,
  optional: 3,
});

const SecurityCheckupPage = {
  root: null,
  currentUser: null,
  currentSessionId: "",
  report: null,
  elements: {},
  eventController: null,
  authUnsubscribe: null,
  trustStateUnsubscribe: null,
  realtimeUid: "",
  trustedDevicesRevision: null,
  requestRevision: 0,
  isLoading: false,
  lastLoadedAt: 0,

  getTranslation(key) {
    return window.LanguageProvider?.getText?.(key) || key;
  },

  formatTranslation(key, replacements = {}) {
    let text = this.getTranslation(key);

    Object.entries(replacements).forEach(([name, value]) => {
      text = text.replaceAll(`{${name}}`, String(value));
    });

    return text;
  },

  getLanguage() {
    const value =
      document.documentElement.lang ||
      navigator.language ||
      "en";

    return value.toLowerCase().startsWith("ro") ? "ro" : "en";
  },

  translatePage() {
    window.LanguageProvider?.translatePage?.();

    if (!this.root) {
      return;
    }

    this.root.querySelectorAll("[data-i18n]").forEach((element) => {
      element.textContent = this.getTranslation(element.dataset.i18n);
    });

    this.root
      .querySelectorAll("[data-i18n-aria-label]")
      .forEach((element) => {
        element.setAttribute(
          "aria-label",
          this.getTranslation(element.dataset.i18nAriaLabel),
        );
      });

    if (this.report) {
      this.renderReport();
    }
  },

  cacheElements() {
    this.elements = {
      infoWrapper: this.root.querySelector(
        ".security-checkup__info-wrapper",
      ),

      infoButton: this.root.querySelector(
        "#security-checkup-info-button",
      ),

      loading: this.root.querySelector(
        "#security-checkup-loading",
      ),

      errorState: this.root.querySelector(
        "#security-checkup-error-state",
      ),

      retryButton: this.root.querySelector(
        "#security-checkup-retry",
      ),

      content: this.root.querySelector(
        "#security-checkup-content",
      ),

      guestState: this.root.querySelector(
        "#security-checkup-guest-state",
      ),

      saveGuestButton: this.root.querySelector(
        "#security-checkup-save-guest",
      ),

      registeredContent: this.root.querySelector(
        "#security-checkup-registered-content",
      ),

      summary: this.root.querySelector(
        "#security-checkup-summary",
      ),

      summaryIcon: this.root.querySelector(
        "#security-checkup-summary .security-checkup__summary-icon i",
      ),

      summaryTitle: this.root.querySelector(
        "[data-security-checkup-summary-title]",
      ),

      summaryDescription: this.root.querySelector(
        "[data-security-checkup-summary-description]",
      ),

      completedCount: this.root.querySelector(
        "#security-checkup-completed-count",
      ),

      totalCount: this.root.querySelector(
        "#security-checkup-total-count",
      ),

      refreshButton: this.root.querySelector(
        "#security-checkup-refresh",
      ),

      actionsSection: this.root.querySelector(
        "#security-checkup-actions-section",
      ),

      actionsCount: this.root.querySelector(
        "#security-checkup-actions-count",
      ),

      actionsList: this.root.querySelector(
        "#security-checkup-actions-list",
      ),

      noActions: this.root.querySelector(
        "#security-checkup-no-actions",
      ),

      completedBadge: this.root.querySelector(
        "#security-checkup-completed-badge",
      ),

      completedList: this.root.querySelector(
        "#security-checkup-completed-list",
      ),

      noCompleted: this.root.querySelector(
        "#security-checkup-no-completed",
      ),

      lastChecked: this.root.querySelector(
        "#security-checkup-last-checked",
      ),

      actionTemplate: this.root.querySelector(
        "#security-checkup-action-template",
      ),

      completedTemplate: this.root.querySelector(
        "#security-checkup-completed-template",
      ),
    };
  },

  bindEvents() {
    this.eventController?.abort();
    this.eventController = new AbortController();

    const { signal } = this.eventController;

    this.elements.infoButton?.addEventListener(
      "click",
      (event) => {
        event.stopPropagation();

        const isOpen =
          this.elements.infoButton.getAttribute("aria-expanded") ===
          "true";

        this.setInfoOpen(!isOpen);
      },
      { signal },
    );

    document.addEventListener(
      "click",
      (event) => {
        if (!this.elements.infoWrapper?.contains(event.target)) {
          this.setInfoOpen(false);
        }
      },
      { signal },
    );

    this.root.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape") {
          this.setInfoOpen(false);
        }
      },
      { signal },
    );

    this.elements.retryButton?.addEventListener(
      "click",
      () => {
        void this.loadPageData({
          force: true,
        });
      },
      { signal },
    );

    this.elements.refreshButton?.addEventListener(
      "click",
      () => {
        void this.loadPageData({
          force: true,
          preserveContent: true,
        });
      },
      { signal },
    );

    this.elements.saveGuestButton?.addEventListener(
      "click",
      () => {
        void this.requestSettingsPage(
          "email_address",
          "contact_information",
        );
      },
      { signal },
    );

    this.elements.actionsList?.addEventListener(
      "click",
      (event) => {
        const button = event.target.closest(
          "[data-checkup-action]",
        );

        if (!button || button.disabled) {
          return;
        }

        const item = button.closest(
          "[data-check-id]",
        );

        void this.openCheckAction(
          item?.dataset.checkId || "",
        );
      },
      { signal },
    );

    window.addEventListener(
      "vibelink:language-changed",
      () => this.translatePage(),
      { signal },
    );

    window.addEventListener(
      "vibelink:security-session-synchronized",
      (event) => {
        const sessionId = String(event.detail?.sessionId || "");

        if (!sessionId || sessionId === this.currentSessionId) {
          return;
        }

        this.currentSessionId = sessionId;

        void this.loadPageData({
          force: true,
          preserveContent: Boolean(this.report),
        });
      },
      { signal },
    );

    window.addEventListener(
      "vibelink:settings-subpage-resumed",
      (event) => {
        if (event.detail?.moduleName !== "security_checkup") {
          return;
        }

        void this.loadPageData({
          force: true,
          preserveContent: Boolean(this.report),
        });
      },
      { signal },
    );

    window.addEventListener(
      "focus",
      () => this.refreshIfStale(),
      { signal },
    );

    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.visibilityState === "visible") {
          this.refreshIfStale();
        }
      },
      { signal },
    );
  },

  setInfoOpen(isOpen) {
    this.elements.infoWrapper?.classList.toggle(
      "is-open",
      isOpen,
    );

    this.elements.infoButton?.setAttribute(
      "aria-expanded",
      String(isOpen),
    );
  },

  setState(state, options = {}) {
    if (!this.root) {
      return;
    }

    const preserveContent = Boolean(
      options.preserveContent,
    );

    const isLoading = state === "loading";
    const isError = state === "error";
    const isReady = state === "ready";

    this.root.classList.toggle(
      "is-loading",
      isLoading,
    );

    this.root.setAttribute(
      "aria-busy",
      String(isLoading),
    );

    this.elements.loading.hidden =
      !isLoading || preserveContent;

    this.elements.errorState.hidden =
      !isError;

    this.elements.content.hidden =
      !(isReady || preserveContent);

    this.elements.refreshButton.disabled =
      isLoading;

    this.elements.refreshButton.classList.toggle(
      "is-spinning",
      isLoading && preserveContent,
    );
  },

  async requestSettingsPage(
    page,
    parent = "password_security",
  ) {
    if (
      typeof window.openSettingsSubpage ===
      "function"
    ) {
      return Boolean(
        await window.openSettingsSubpage(
          page,
          parent,
          document.activeElement,
        )
      );
    }

    const event = new CustomEvent(
      "vibelink:settings-navigate",
      {
        detail: {
          parent,
          page,
        },

        cancelable: true,
      },
    );

    window.dispatchEvent(event);
    return event.defaultPrevented;
  },

  refreshIfStale() {
    if (
      !this.currentUser ||
      this.isLoading ||
      Date.now() - this.lastLoadedAt <
        SECURITY_CHECKUP_AUTO_REFRESH_MS
    ) {
      return;
    }

    void this.loadPageData({
      force: true,
      preserveContent: Boolean(this.report),
    });
  },

  normalizeCount(value) {
    const count = Number(value);

    if (!Number.isFinite(count)) {
      return 0;
    }

    return Math.max(
      0,
      Math.floor(count),
    );
  },

  normalizeCheck(value) {
    const id = String(
      value?.id || "",
    ).trim();

    if (!CHECK_PRESENTATION[id]) {
      return null;
    }

    const status =
      CHECK_STATUS_VALUES.has(value?.status)
        ? value.status
        : "unavailable";

    const priority =
      CHECK_PRIORITY_VALUES.has(value?.priority)
        ? value.priority
        : "recommended";

    const rawDetails =
      value?.details &&
      typeof value.details === "object" &&
      !Array.isArray(value.details)
        ? value.details
        : {};

    return {
      id,
      status,
      priority,

      details: {
        criticalCount:
          this.normalizeCount(
            rawDetails.criticalCount,
          ),

        activeSessionCount:
          this.normalizeCount(
            rawDetails.activeSessionCount,
          ),

        activeChannelCount:
          this.normalizeCount(
            rawDetails.activeChannelCount,
          ),

        enrolledFactorCount:
          this.normalizeCount(
            rawDetails.enrolledFactorCount,
          ),
      },
    };
  },

  normalizeReport(value) {
    const normalizedChecks = Array.isArray(value?.checks)
      ? value.checks
          .map(
            (check) =>
              this.normalizeCheck(check),
          )
          .filter(Boolean)
      : [];

    const isAnonymous = Boolean(
      value?.account?.isAnonymous,
    );

    const normalizedChecksById = new Map(
      normalizedChecks.map(
        (check) => [check.id, check],
      ),
    );

    const checks = isAnonymous
      ? normalizedChecks
      : Object.keys(CHECK_PRESENTATION).map(
          (id) =>
            normalizedChecksById.get(id) ||
            this.normalizeCheck({
              id,
              status: "unavailable",
              priority: "recommended",
            }),
        );

    const summaryStatus = [
      "urgent",
      "attention",
      "good",
    ].includes(value?.summary?.status)
      ? value.summary.status
      : this.resolveSummaryStatus(checks);

    const generatedDate = new Date(
      value?.generatedAt || Date.now(),
    );

    return {
      account: {
        isAnonymous,

        emailVerified: Boolean(
          value?.account?.emailVerified,
        ),

        hasPasswordProvider: Boolean(
          value?.account?.hasPasswordProvider,
        ),

        enrolledFactorCount:
          this.normalizeCount(
            value?.account?.enrolledFactorCount,
          ),
      },

      summary: {
        status: summaryStatus,
      },

      checks,

      generatedAt: Number.isNaN(
        generatedDate.getTime(),
      )
        ? new Date()
        : generatedDate,
    };
  },

  resolveSummaryStatus(checks) {
    if (
      checks.some(
        (check) =>
          check.status === "urgent",
      )
    ) {
      return "urgent";
    }

    if (
      checks.some(
        (check) =>
          [
            "recommended",
            "blocked",
            "unavailable",
          ].includes(check.status),
      )
    ) {
      return "attention";
    }

    return "good";
  },

  getCheckReplacements(check) {
    return {
      count:
        check.details.criticalCount ||
        check.details.activeSessionCount ||
        check.details.activeChannelCount ||
        check.details.enrolledFactorCount ||
        0,

      criticalCount:
        check.details.criticalCount,

      sessionCount:
        check.details.activeSessionCount,

      channelCount:
        check.details.activeChannelCount,

      factorCount:
        check.details.enrolledFactorCount,
    };
  },

  getCheckDescriptionKey(
    check,
    presentation,
  ) {
    if (check.status === "complete") {
      return presentation
        .completeDescriptionKey;
    }

    if (
      check.status === "blocked" ||
      check.status === "unavailable"
    ) {
      return presentation
        .blockedDescriptionKey;
    }

    return presentation
      .actionDescriptionKey;
  },

  getPriorityKey(check) {
    if (
      check.status === "blocked" ||
      check.status === "unavailable"
    ) {
      return "security_checkup_priority_blocked";
    }

    const keys = {
      urgent:
        "security_checkup_priority_urgent",

      high:
        "security_checkup_priority_high",

      recommended:
        "security_checkup_priority_recommended",

      optional:
        "security_checkup_priority_optional",
    };

    return (
      keys[check.priority] ||
      keys.recommended
    );
  },

  renderSummary(
    actions,
    completed,
    total,
  ) {
    const status = actions.some(
      (check) =>
        check.status === "urgent",
    )
      ? "urgent"
      : actions.length
        ? "attention"
        : "good";

    const presentation = {
      urgent: {
        titleKey:
          "security_checkup_summary_urgent_title",

        descriptionKey:
          "security_checkup_summary_urgent_desc",

        icon:
          "fa-solid fa-triangle-exclamation",
      },

      attention: {
        titleKey:
          "security_checkup_summary_attention_title",

        descriptionKey:
          "security_checkup_summary_attention_desc",

        icon:
          "fa-solid fa-shield-halved",
      },

      good: {
        titleKey:
          "security_checkup_summary_good_title",

        descriptionKey:
          "security_checkup_summary_good_desc",

        icon:
          "fa-solid fa-circle-check",
      },
    }[status];

    this.elements.summary.dataset.status =
      status;

    this.elements.summaryTitle.textContent =
      this.getTranslation(
        presentation.titleKey,
      );

    this.elements.summaryDescription.textContent =
      this.getTranslation(
        presentation.descriptionKey,
      );

    this.elements.summaryIcon.className =
      presentation.icon;

    this.elements.completedCount.textContent =
      String(completed);

    this.elements.totalCount.textContent =
      String(total);
  },

  renderAction(check) {
    const presentation =
      CHECK_PRESENTATION[check.id];

    const fragment =
      this.elements
        .actionTemplate
        .content
        .cloneNode(true);

    const item =
      fragment.querySelector(
        ".security-checkup__action",
      );

    const icon =
      item.querySelector(
        ".security-checkup__action-icon i",
      );

    const badge =
      item.querySelector(
        ".security-checkup__priority-badge",
      );

    const title =
      item.querySelector("h4");

    const description =
      item.querySelector("p");

    const button =
      item.querySelector(
        "[data-checkup-action]",
      );

    const buttonText =
      button.querySelector("span");

    const isBlocked = [
      "blocked",
      "unavailable",
    ].includes(check.status);

    item.dataset.checkId =
      check.id;

    item.dataset.status =
      check.status;

    item.dataset.priority =
      check.priority;

    icon.className =
      presentation.icon;

    badge.textContent =
      this.getTranslation(
        this.getPriorityKey(check),
      );

    title.textContent =
      this.getTranslation(
        presentation.titleKey,
      );

    description.textContent =
      this.formatTranslation(
        this.getCheckDescriptionKey(
          check,
          presentation,
        ),

        this.getCheckReplacements(check),
      );

    buttonText.textContent =
      this.getTranslation(
        isBlocked
          ? presentation.blockedActionKey
          : presentation.actionKey,
      );

    button.disabled =
      isBlocked;

    button.setAttribute(
      "aria-label",
      this.formatTranslation(
        "security_checkup_open_action_label",
        {
          title:
            this.getTranslation(
              presentation.titleKey,
            ),
        },
      ),
    );

    return fragment;
  },

  renderCompleted(check) {
    const presentation =
      CHECK_PRESENTATION[check.id];

    const fragment =
      this.elements
        .completedTemplate
        .content
        .cloneNode(true);

    const item =
      fragment.querySelector(
        ".security-checkup__completed-item",
      );

    const title =
      item.querySelector("h4");

    const description =
      item.querySelector("p");

    item.dataset.checkId =
      check.id;

    title.textContent =
      this.getTranslation(
        presentation.titleKey,
      );

    description.textContent =
      this.formatTranslation(
        presentation
          .completeDescriptionKey,
        this.getCheckReplacements(check),
      );

    return fragment;
  },

  renderChecks() {
    const visibleChecks =
      this.report.checks;

    const actions =
      visibleChecks
        .filter(
          (check) =>
            check.status !== "complete",
        )
        .sort(
          (first, second) => {
            const priorityDifference =
              PRIORITY_ORDER[
                first.priority
              ] -
              PRIORITY_ORDER[
                second.priority
              ];

            if (
              priorityDifference !== 0
            ) {
              return priorityDifference;
            }

            return first.id.localeCompare(
              second.id,
            );
          },
        );

    const completed =
      visibleChecks.filter(
        (check) =>
          check.status === "complete",
      );

    this.elements
      .actionsList
      .replaceChildren(
        ...actions.map(
          (check) =>
            this.renderAction(check),
        ),
      );

    this.elements
      .completedList
      .replaceChildren(
        ...completed.map(
          (check) =>
            this.renderCompleted(check),
        ),
      );

    this.elements.actionsCount.textContent =
      String(actions.length);

    this.elements.completedBadge.textContent =
      String(completed.length);

    this.elements.noActions.hidden =
      actions.length > 0;

    this.elements.noCompleted.hidden =
      completed.length > 0;

    this.renderSummary(
      actions,
      completed.length,
      visibleChecks.length,
    );
  },

  renderLastChecked() {
    const date =
      this.report.generatedAt;

    const language =
      this.getLanguage() === "ro"
        ? "ro-RO"
        : "en-US";

    const differenceMs =
      date.getTime() - Date.now();

    const absoluteDifferenceMs =
      Math.abs(differenceMs);

    let relativeValue = 0;
    let relativeUnit = "second";

    if (
      absoluteDifferenceMs >=
      24 * 60 * 60 * 1000
    ) {
      relativeValue = Math.round(
        differenceMs /
          (24 * 60 * 60 * 1000),
      );

      relativeUnit = "day";
    } else if (
      absoluteDifferenceMs >=
      60 * 60 * 1000
    ) {
      relativeValue = Math.round(
        differenceMs /
          (60 * 60 * 1000),
      );

      relativeUnit = "hour";
    } else if (
      absoluteDifferenceMs >=
      60 * 1000
    ) {
      relativeValue = Math.round(
        differenceMs /
          (60 * 1000),
      );

      relativeUnit = "minute";
    }

    const relativeText =
      new Intl.RelativeTimeFormat(
        language,
        {
          numeric: "auto",
        },
      ).format(
        relativeValue,
        relativeUnit,
      );

    const fullDate =
      new Intl.DateTimeFormat(
        language,
        {
          dateStyle: "medium",
          timeStyle: "short",
        },
      ).format(date);

    this.elements.lastChecked.dateTime =
      date.toISOString();

    this.elements.lastChecked.textContent =
      relativeText;

    this.elements.lastChecked.title =
      fullDate;
  },

  renderAccountState() {
    const isAnonymous =
      this.report.account.isAnonymous;

    this.elements.guestState.hidden =
      !isAnonymous;

    this.elements.registeredContent.hidden =
      isAnonymous;
  },

  renderReport() {
    if (
      !this.report ||
      !this.root
    ) {
      return;
    }

    this.renderAccountState();

    if (
      !this.report
        .account
        .isAnonymous
    ) {
      this.renderChecks();
      this.renderLastChecked();
    }
  },

  async openCheckAction(checkId) {
    const check =
      this.report
        ?.checks
        .find(
          (item) =>
            item.id === checkId,
        );

    const presentation =
      CHECK_PRESENTATION[checkId];

    if (
      !check ||
      !presentation ||
      check.status === "blocked" ||
      check.status === "unavailable"
    ) {
      return false;
    }

    return this.requestSettingsPage(
      presentation.page,
      presentation.parent,
    );
  },

  resolveSessionContext() {
    if (!this.currentUser) {
      return {
        sessionId: "",
        installationId: "",
      };
    }

    const storedContext =
      getStoredSecuritySessionContext(
        this.currentUser,
      );

    const sessionId = String(
      storedContext.sessionId || "",
    );

    this.currentSessionId =
      sessionId;

    return {
      sessionId,

      installationId: String(
        storedContext.installationId || "",
      ),
    };
  },

  restorePreloadedReport(user) {
    const preloadedReport =
      readPreloadedSecurityCheckup(
        user?.uid || "",
      );

    if (!preloadedReport) {
      return false;
    }

    this.report =
      this.normalizeReport(
        preloadedReport,
      );

    this.lastLoadedAt = Date.now();
    this.renderReport();
    this.setState("ready");

    return true;
  },

  async loadPageData(
    options = {},
  ) {
    if (
      this.isLoading ||
      !this.currentUser
    ) {
      return;
    }

    if (
      !options.force &&
      this.report &&
      Date.now() -
        this.lastLoadedAt <
        SECURITY_CHECKUP_AUTO_REFRESH_MS
    ) {
      return;
    }

    const revision =
      ++this.requestRevision;

    const preserveContent =
      Boolean(
        options.preserveContent &&
        this.report,
      );

    this.isLoading = true;

    this.setState(
      "loading",
      {
        preserveContent,
      },
    );

    try {
      const sessionContext =
        this.resolveSessionContext();

      const report =
        await preloadSecurityCheckup(
          this.currentUser,
          sessionContext,
          {
            force: true,
          },
        );

      if (
        revision !==
          this.requestRevision ||
        !this.root
      ) {
        return;
      }

      this.report =
        this.normalizeReport(
          report,
        );

      this.lastLoadedAt =
        Date.now();

      this.renderReport();
      this.setState("ready");
    } catch (error) {
      console.error(
        "Security checkup could not be loaded.",
        error,
      );

      if (
        revision ===
        this.requestRevision
      ) {
        this.setState(
          preserveContent
            ? "ready"
            : "error",
        );
      }
    } finally {
      if (
        revision ===
        this.requestRevision
      ) {
        this.isLoading = false;

        this.elements
          .refreshButton
          ?.classList
          .remove("is-spinning");

        this.elements
          .refreshButton
          .disabled = false;
      }
    }
  },

  handleAuthState(user) {
    if (!user) {
      this.stopRealtimeTrustState();

      this.currentUser = null;
      this.currentSessionId = "";
      this.report = null;

      this.setState("error");
      return;
    }

    if (
      this.currentUser?.uid ===
        user.uid &&
      this.isLoading
    ) {
      return;
    }

    const previousUid =
      this.currentUser?.uid || "";

    if (
      previousUid &&
      previousUid !== user.uid
    ) {
      this.report = null;
      this.lastLoadedAt = 0;
    }

    this.currentUser = user;

    this.startRealtimeTrustState(user);

    const restoredFromPreload =
      this.restorePreloadedReport(user);

    void this.loadPageData({
      force: true,

      preserveContent:
        restoredFromPreload ||
        Boolean(this.report),
    });
  },

  stopRealtimeTrustState() {
    this.trustStateUnsubscribe?.();
    this.trustStateUnsubscribe = null;
    this.realtimeUid = "";
    this.trustedDevicesRevision = null;
  },

  startRealtimeTrustState(user) {
    if (
      this.trustStateUnsubscribe &&
      this.realtimeUid === user?.uid
    ) {
      return;
    }

    this.stopRealtimeTrustState();

    if (
      !user?.uid ||
      user.isAnonymous
    ) {
      return;
    }

    this.realtimeUid = user.uid;

    this.trustStateUnsubscribe =
      onSnapshot(
        doc(
          db,
          "user_security_alerts",
          user.uid,
        ),

        (snapshot) => {
          if (
            this.currentUser?.uid !==
            user.uid
          ) {
            return;
          }

          const revision = Number(
            snapshot
              .data()
              ?.trustedDevicesRevision ||
            0,
          );

          if (!Number.isFinite(revision)) {
            return;
          }

          const previousRevision =
            this.trustedDevicesRevision;

          this.trustedDevicesRevision =
            revision;

          if (
            previousRevision === null ||
            previousRevision === revision
          ) {
            return;
          }

          void this.loadPageData({
            force: true,
            preserveContent:
              Boolean(this.report),
          });
        },

        (error) => {
          console.warn(
            "Security Checkup could not watch trusted-device changes.",
            error,
          );

          this.stopRealtimeTrustState();
        },
      );
  },

  async init() {
    this.root =
      document.getElementById(
        "security-checkup",
      );

    if (!this.root) {
      return;
    }

    this.cacheElements();
    this.bindEvents();
    this.translatePage();
    this.setState("loading");

    this.authUnsubscribe?.();
    this.stopRealtimeTrustState();

    this.authUnsubscribe =
      onAuthStateChanged(
        auth,
        (user) => {
          this.handleAuthState(user);
        },
      );
  },

  destroy() {
    this.requestRevision += 1;
    this.setInfoOpen(false);
    this.eventController?.abort();
    this.authUnsubscribe?.();
    this.stopRealtimeTrustState();

    this.eventController = null;
    this.authUnsubscribe = null;
    this.currentUser = null;
    this.currentSessionId = "";
    this.report = null;
    this.elements = {};
    this.root = null;
    this.isLoading = false;
    this.lastLoadedAt = 0;
  },
};

window.initSecurityCheckup =
  () => SecurityCheckupPage.init();

window.destroySecurityCheckup =
  () => SecurityCheckupPage.destroy();