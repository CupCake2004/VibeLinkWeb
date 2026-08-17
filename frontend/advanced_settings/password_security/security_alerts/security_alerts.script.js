import {
  app,
  auth,
  db,
} from "../../../login/firebase-config.js";

import {
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  updatePassword,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

import {
  getFunctions,
  httpsCallable,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";

import {
  deleteToken,
  getMessaging,
  isSupported,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-messaging.js";

import {
  ensureSecurityPushEndpoint,
  getSecurityInstallationId,
  preloadSecurityAlertOverview,
  readPreloadedSecurityAlertOverview,
  syncSecuritySession,
  updatePreloadedSecurityAlertOverview,
} from "../../../security_alerts.bootstrap.js";

const SECURITY_ALERT_REGION = "us-central1";
const SECURITY_ALERT_PAGE_SIZE = 50;
const SECURITY_ALERT_LOAD_MORE_SIZE = 25;
const SECURITY_ALERT_TOAST_DURATION_MS = 4400;
const SECURITY_ALERT_PASSWORD_MINIMUM_LENGTH = 6;
const SECURITY_PUSH_STORAGE_KEY = "vibelink_security_push_endpoint";
const LEGACY_SECURITY_TEST_ALERT_TYPE = "test_alert";

const functions = getFunctions(app, SECURITY_ALERT_REGION);

const updateSecurityAlertSettings = httpsCallable(
  functions,
  "updateSecurityAlertSettings",
);

const acknowledgeSecurityAlertEntry = httpsCallable(
  functions,
  "acknowledgeSecurityAlertEntry",
);

const markAllSecurityAlertsReviewed = httpsCallable(
  functions,
  "markAllSecurityAlertsReviewed",
);

const unregisterSecurityPushEndpoint = httpsCallable(
  functions,
  "unregisterSecurityPushEndpoint",
);

const reportSecurityAlertEntry = httpsCallable(
  functions,
  "reportSecurityAlertEntry",
);

const revokeOtherLoginSessions = httpsCallable(
  functions,
  "revokeOtherLoginSessions",
);

const ALERT_ICON_CLASSES = Object.freeze({
  sign_in: "fa-solid fa-right-to-bracket",
  credentials: "fa-solid fa-key",
  sessions: "fa-solid fa-laptop",
  two_step: "fa-solid fa-shield",
  recovery: "fa-solid fa-life-ring",
  devices: "fa-solid fa-display",
  account: "fa-solid fa-user-lock",
  incident: "fa-solid fa-user-shield",
});

const SecurityAlertsPage = {
  root: null,
  currentUser: null,
  currentSessionId: "",
  alerts: [],
  preferences: {},
  capabilities: {
    emailDeliveryConfigured: false,
  },
  pushConfiguration: {},
  localPushEndpoint: {
    active: false,
    endpointId: "",
    activeEndpointCount: 0,
  },
  account: {},
  summary: {},
  activeFilter: "all",
  stableResultsHeight: 0,
  elements: {},
  eventController: null,
  authUnsubscribe: null,
  realtimeUnsubscribe: null,
  preferencesRealtimeUnsubscribe: null,
  realtimeUid: "",
  preferencesRealtimeUid: "",
  realtimeAlertIds: new Set(),
  pendingAlertMutations: new Map(),
  lastRealtimeDocument: null,
  toastTimer: null,
  requestRevision: 0,
  isLoading: false,
  isSavingPreferences: false,
  isMarkingAll: false,
  isLoadingMore: false,
  isReportingIncident: false,
  isSynchronizingPush: false,
  hasHydratedOverview: false,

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

    this.root
      .querySelectorAll("[data-i18n-placeholder]")
      .forEach((element) => {
        element.setAttribute(
          "placeholder",
          this.getTranslation(element.dataset.i18nPlaceholder),
        );
      });

    this.updatePasswordToggle();

    if (this.hasHydratedOverview) {
      this.renderStatus();
      this.renderAccountState();
      this.renderAlerts();
    }
  },

  cacheElements() {
    this.elements = {
      loading: this.root.querySelector("#security-alerts-loading"),
      errorState: this.root.querySelector("#security-alerts-error-state"),
      retryButton: this.root.querySelector("#security-alerts-retry"),
      content: this.root.querySelector("#security-alerts-content"),
      status: this.root.querySelector("#security-alerts-status"),
      statusTitle: this.root.querySelector("[data-security-status-title]"),
      statusDescription: this.root.querySelector(
        "[data-security-status-description]",
      ),
      newCount: this.root.querySelector("#security-alerts-new-count"),
      criticalCount: this.root.querySelector(
        "#security-alerts-critical-count",
      ),
      guestNotice: this.root.querySelector("#security-alerts-guest-notice"),
      saveGuestButton: this.root.querySelector("#security-alerts-save-guest"),
      emailToggle: this.root.querySelector("#security-alerts-email-toggle"),
      emailDetail: this.root.querySelector("#security-alerts-email-detail"),
      pushToggle: this.root.querySelector("#security-alerts-push-toggle"),
      pushDetail: this.root.querySelector("#security-alerts-push-detail"),
      preferenceInputs: Array.from(
        this.root.querySelectorAll("[data-preference]"),
      ),
      markAllButton: this.root.querySelector("#security-alerts-mark-all"),
      filterButtons: Array.from(
        this.root.querySelectorAll("[data-filter]"),
      ),
      visibleCount: this.root.querySelector("#security-alerts-visible-count"),
      results: this.root.querySelector("#security-alerts-results"),
      list: this.root.querySelector("#security-alerts-list"),
      empty: this.root.querySelector("#security-alerts-empty"),
      loadMoreButton: this.root.querySelector("#security-alerts-load-more"),
      itemTemplate: this.root.querySelector("#security-alerts-item-template"),
      incidentPanel: this.root.querySelector(
        "#security-alerts-incident-panel",
      ),
      incidentForm: this.root.querySelector("#security-alerts-incident-form"),
      incidentAlertId: this.root.querySelector(
        "#security-alerts-incident-alert-id",
      ),
      incidentPassword: this.root.querySelector(
        "#security-alerts-current-password",
      ),
      incidentNewPassword: this.root.querySelector(
        "#security-alerts-new-password",
      ),
      incidentConfirmPassword: this.root.querySelector(
        "#security-alerts-confirm-password",
      ),
      passwordToggle: this.root.querySelector(
        "#security-alerts-password-toggle",
      ),
      incidentError: this.root.querySelector(
        "#security-alerts-incident-error",
      ),
      incidentSubmit: this.root.querySelector(
        "#security-alerts-incident-submit",
      ),
      incidentCancel: this.root.querySelector(
        "#security-alerts-incident-cancel",
      ),
      incidentClose: this.root.querySelector(
        "#security-alerts-incident-close",
      ),
      toast: this.root.querySelector("#security-alerts-toast"),
      toastMessage: this.root.querySelector(
        "#security-alerts-toast-message",
      ),
      toastClose: this.root.querySelector("#security-alerts-toast-close"),
    };
  },

  bindEvents() {
    this.eventController?.abort();
    this.eventController = new AbortController();
    const { signal } = this.eventController;

    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape") {
          return;
        }

        if (!this.elements.incidentPanel?.hidden) {
          this.closeIncidentPanel();
          return;
        }

      },
      { signal },
    );

    window.addEventListener(
      "vibelink:language-changed",
      () => this.translatePage(),
      { signal },
    );

    window.addEventListener(
      "vibelink:security-push-endpoint-changed",
      (event) => {
        const endpoint = event.detail || {};

        if (endpoint.uid !== this.currentUser?.uid || !endpoint.active) {
          return;
        }

        this.localPushEndpoint = {
          active: true,
          endpointId: String(endpoint.endpointId || ""),
          activeEndpointCount: 1,
        };

        if (endpoint.preferences) {
          this.preferences = endpoint.preferences;
        }

        this.summary.activePushEndpoints = Math.max(
          1,
          Number(this.summary.activePushEndpoints || 0),
        );
        this.cacheCurrentOverview();
        this.renderPreferences();
      },
      { signal },
    );

    this.elements.retryButton?.addEventListener(
      "click",
      () => void this.loadPageData({ force: true }),
      { signal },
    );

    this.elements.saveGuestButton?.addEventListener(
      "click",
      () => this.requestSettingsPage("email_address", "contact_information"),
      { signal },
    );

    this.elements.preferenceInputs.forEach((input) => {
      input.addEventListener(
        "change",
        () => void this.handlePreferenceChange(input),
        { signal },
      );
    });

    this.elements.markAllButton?.addEventListener(
      "click",
      () => void this.handleMarkAllReviewed(),
      { signal },
    );

    this.elements.filterButtons.forEach((button) => {
      button.addEventListener(
        "click",
        () => this.setFilter(button.dataset.filter),
        { signal },
      );
    });

    this.elements.list?.addEventListener(
      "click",
      (event) => void this.handleAlertListClick(event),
      { signal },
    );

    this.elements.loadMoreButton?.addEventListener(
      "click",
      () => void this.loadMoreAlerts(),
      { signal },
    );

    this.elements.passwordToggle?.addEventListener(
      "click",
      () => this.togglePasswordVisibility(),
      { signal },
    );

    this.elements.incidentForm?.addEventListener(
      "submit",
      (event) => void this.handleIncidentSubmit(event),
      { signal },
    );

    this.elements.incidentCancel?.addEventListener(
      "click",
      () => this.closeIncidentPanel(),
      { signal },
    );

    this.elements.incidentClose?.addEventListener(
      "click",
      () => this.closeIncidentPanel(),
      { signal },
    );

    this.elements.toastClose?.addEventListener(
      "click",
      () => this.hideToast(),
      { signal },
    );

    [
      this.elements.incidentPassword,
      this.elements.incidentNewPassword,
      this.elements.incidentConfirmPassword,
    ].forEach((input) => {
      input?.addEventListener(
        "input",
        () => this.clearIncidentError(),
        { signal },
      );
    });
  },

  setState(state, options = {}) {
    if (!this.root) {
      return;
    }

    const preserveContent = Boolean(options.preserveContent);
    const isLoading = state === "loading";
    const isError = state === "error";
    const isReady = state === "ready";

    this.root.classList.toggle("is-loading", isLoading);
    this.root.setAttribute("aria-busy", String(isLoading));
    this.elements.loading.hidden = !isLoading || preserveContent;
    this.elements.errorState.hidden = !isError;
    this.elements.content.hidden = !(isReady || preserveContent);
  },

  requestSettingsPage(page, parent = "password_security") {
    if (typeof window.openSettingsSubpage === "function") {
      void window.openSettingsSubpage(
        page,
        parent,
        document.activeElement,
      );
      return;
    }

    const event = new CustomEvent("vibelink:settings-navigate", {
      detail: {
        parent,
        page,
      },
      cancelable: true,
    });

    window.dispatchEvent(event);
  },

  readPushEndpoint() {
    try {
      const value = JSON.parse(
        window.localStorage.getItem(SECURITY_PUSH_STORAGE_KEY) || "null",
      );

      return value && typeof value === "object" ? value : null;
    } catch (error) {
      console.warn("Push endpoint state could not be read.", error);
      return null;
    }
  },

  storePushEndpoint(value) {
    try {
      if (!value) {
        window.localStorage.removeItem(SECURITY_PUSH_STORAGE_KEY);
        return;
      }

      window.localStorage.setItem(
        SECURITY_PUSH_STORAGE_KEY,
        JSON.stringify(value),
      );
    } catch (error) {
      console.warn("Push endpoint state could not be stored.", error);
    }
  },

  applyOverviewData(data) {
    if (!data || !this.root) {
      return false;
    }

    this.preferences = data.preferences || {};
    this.capabilities = data.capabilities || {
      emailDeliveryConfigured: false,
    };
    this.pushConfiguration = data.pushConfiguration || {};
    const storedPushEndpoint = this.readPushEndpoint();
    const storedEndpointMatchesInstallation = Boolean(
      storedPushEndpoint?.active &&
      storedPushEndpoint?.endpointId &&
      storedPushEndpoint?.uid === this.currentUser?.uid &&
      storedPushEndpoint?.installationId === getSecurityInstallationId() &&
      typeof Notification !== "undefined" &&
      Notification.permission === "granted",
    );
    const backendPushEndpoint = data.localPushEndpoint || {};
    const localPushIsActive = Boolean(
      backendPushEndpoint.active || storedEndpointMatchesInstallation,
    );

    this.localPushEndpoint = {
      active: localPushIsActive,
      endpointId: String(
        backendPushEndpoint.endpointId ||
        (storedEndpointMatchesInstallation
          ? storedPushEndpoint.endpointId
          : ""),
      ),
      activeEndpointCount: Math.max(
        localPushIsActive ? 1 : 0,
        Number(backendPushEndpoint.activeEndpointCount || 0),
      ),
    };
    this.account = data.account || {};
    this.summary = data.summary || {};
    this.alerts = Array.isArray(data.alerts)
      ? data.alerts.filter(
        (alert) => alert.type !== LEGACY_SECURITY_TEST_ALERT_TYPE,
      )
      : [];
    this.hasHydratedOverview = true;

    this.renderPreferences();
    this.renderAccountState();
    this.renderStatus();
    this.renderAlerts();
    return true;
  },

  cacheCurrentOverview() {
    if (!this.currentUser?.uid) {
      return;
    }

    updatePreloadedSecurityAlertOverview(this.currentUser.uid, {
      preferences: this.preferences,
      capabilities: this.capabilities,
      pushConfiguration: this.pushConfiguration,
      localPushEndpoint: this.localPushEndpoint,
      account: this.account,
      summary: this.summary,
      alerts: this.alerts,
    });
  },

  async loadPageData(options = {}) {
    if (this.isLoading || !this.currentUser) {
      return;
    }

    const revision = ++this.requestRevision;
    const preserveContent = Boolean(options.preserveContent);
    this.isLoading = true;
    this.setState("loading", { preserveContent });

    try {
      const [synchronizedSession, overview] = await Promise.all([
        syncSecuritySession(this.currentUser),
        preloadSecurityAlertOverview(
          this.currentUser,
          {
            force: Boolean(
              options.force,
            ),
          },
        ),
      ]);
      this.currentSessionId = synchronizedSession.sessionId;

      if (revision !== this.requestRevision || !this.root) {
        return;
      }

      this.applyOverviewData(overview);
      this.setState("ready");
      this.startRealtimeAlerts();
      void this.synchronizePushEndpoint();
      this.applyRequestedAlertAction();
    } catch (error) {
      console.error("Security alerts could not be loaded.", error);

      if (revision === this.requestRevision) {
        this.setState("error", { preserveContent });
      }
    } finally {
      if (revision === this.requestRevision) {
        this.isLoading = false;
      }
    }
  },

  startRealtimeAlerts() {
    this.startRealtimePreferences();

    if (!this.currentUser?.uid) {
      return;
    }

    if (
      this.realtimeUnsubscribe &&
      this.realtimeUid === this.currentUser.uid
    ) {
      return;
    }

    this.realtimeUnsubscribe?.();
    this.realtimeUnsubscribe = null;
    this.realtimeUid = this.currentUser.uid;

    const alertsQuery = query(
      collection(
        db,
        "user_security_alerts",
        this.currentUser.uid,
        "alert_entries",
      ),
      orderBy("occurredAt", "desc"),
      limit(SECURITY_ALERT_PAGE_SIZE),
    );

    this.realtimeUnsubscribe = onSnapshot(
      alertsQuery,
      (snapshot) => {
        const previousAlertsById = new Map(
          this.alerts.map((alert) => [alert.alertId, alert]),
        );
        const previousRealtimeIds = this.realtimeAlertIds;
        const nextRealtimeIds = new Set();
        const changedAlertIds = new Set();
        const realtimeAlerts = snapshot.docs
          .map((documentSnapshot) =>
            this.serializeFirestoreAlert(documentSnapshot),
          )
          .filter((alert) => alert.type !== LEGACY_SECURITY_TEST_ALERT_TYPE)
          .map((incomingAlert) => {
            nextRealtimeIds.add(incomingAlert.alertId);
            const existingAlert = previousAlertsById.get(incomingAlert.alertId);
            const pendingMutation = this.pendingAlertMutations.get(
              incomingAlert.alertId,
            );

            if (pendingMutation) {
              if (incomingAlert.status === pendingMutation.optimisticStatus) {
                this.pendingAlertMutations.delete(incomingAlert.alertId);
              } else if (
                incomingAlert.status === pendingMutation.previous.status &&
                existingAlert
              ) {
                incomingAlert.status = existingAlert.status;
                incomingAlert.acknowledgedAt = existingAlert.acknowledgedAt;
              } else {
                this.pendingAlertMutations.delete(incomingAlert.alertId);
              }
            }

            if (!this.areAlertsEquivalent(existingAlert, incomingAlert)) {
              changedAlertIds.add(incomingAlert.alertId);
              return incomingAlert;
            }

            return existingAlert;
          });
        const olderAlerts = this.alerts.filter((alert) =>
          !previousRealtimeIds.has(alert.alertId) &&
          !nextRealtimeIds.has(alert.alertId),
        );

        previousRealtimeIds.forEach((alertId) => {
          if (!nextRealtimeIds.has(alertId)) {
            changedAlertIds.add(alertId);
          }
        });

        this.lastRealtimeDocument = snapshot.docs.at(-1) || null;
        this.realtimeAlertIds = nextRealtimeIds;
        this.alerts = [...realtimeAlerts, ...olderAlerts];

        if (changedAlertIds.size > 0) {
          this.recomputeSummary();
          this.cacheCurrentOverview();
          this.renderStatus();
          this.renderAlertChanges(changedAlertIds);
        }

        if (this.elements.loadMoreButton) {
          this.elements.loadMoreButton.hidden =
            snapshot.size < SECURITY_ALERT_PAGE_SIZE;
        }
      },
      (error) => {
        console.error("Realtime security alerts could not be synchronized.", error);
        this.showToast("security_alerts_toast_realtime_error", "warning");
      },
    );
  },

  serializeFirestoreAlert(documentSnapshot) {
    const data = documentSnapshot.data() || {};
    const serializeTimestamp = (value) =>
      value?.toDate?.().toISOString?.() || value || null;

    return {
      alertId: documentSnapshot.id,
      type: String(data.type || ""),
      category: String(data.category || ""),
      severity: String(data.severity || "low"),
      riskScore: Number(data.riskScore || 0),
      riskSignals: Array.isArray(data.riskSignals) ? data.riskSignals : [],
      status: String(data.status || "new"),
      sessionId: String(data.sessionId || ""),
      installationId: String(data.installationId || ""),
      deviceSnapshot: data.deviceSnapshot || {},
      metadata: data.metadata || {},
      titleKey: String(data.titleKey || ""),
      bodyKey: String(data.bodyKey || ""),
      deliveryState: data.deliveryState || {},
      occurredAt: serializeTimestamp(data.occurredAt),
      acknowledgedAt: serializeTimestamp(data.acknowledgedAt),
      resolvedAt: serializeTimestamp(data.resolvedAt),
    };
  },

  async loadMoreAlerts() {
    if (
      this.isLoadingMore ||
      !this.currentUser?.uid ||
      !this.lastRealtimeDocument
    ) {
      return;
    }

    this.isLoadingMore = true;
    this.elements.loadMoreButton.disabled = true;

    try {
      const nextQuery = query(
        collection(
          db,
          "user_security_alerts",
          this.currentUser.uid,
          "alert_entries",
        ),
        orderBy("occurredAt", "desc"),
        startAfter(this.lastRealtimeDocument),
        limit(SECURITY_ALERT_LOAD_MORE_SIZE),
      );
      const snapshot = await getDocs(nextQuery);
      const existingIds = new Set(this.alerts.map((alert) => alert.alertId));
      const addedIds = [];

      snapshot.docs.forEach((documentSnapshot) => {
        const alert = this.serializeFirestoreAlert(documentSnapshot);

        if (
          alert.type !== LEGACY_SECURITY_TEST_ALERT_TYPE &&
          !existingIds.has(documentSnapshot.id)
        ) {
          this.alerts.push(alert);
          existingIds.add(documentSnapshot.id);
          addedIds.push(documentSnapshot.id);
        }
      });

      this.lastRealtimeDocument = snapshot.docs.at(-1) ||
        this.lastRealtimeDocument;
      this.elements.loadMoreButton.hidden =
        snapshot.size < SECURITY_ALERT_LOAD_MORE_SIZE;
      this.renderAlertChanges(addedIds);
    } catch (error) {
      console.error("More security alerts could not be loaded.", error);
      this.showToast("security_alerts_toast_load_more_error", "error");
    } finally {
      this.isLoadingMore = false;
      this.elements.loadMoreButton.disabled = false;
    }
  },

  recomputeSummary() {
    const unreviewed = this.alerts.filter(
      (alert) => alert.status === "new",
    );
    const critical = unreviewed.filter(
      (alert) => alert.severity === "critical",
    );

    this.summary = {
      ...this.summary,
      status: critical.length > 0
        ? "critical"
        : unreviewed.length > 0
          ? "attention"
          : "protected",
      unreviewedCount: unreviewed.length,
      criticalCount: critical.length,
    };
  },

  renderStatus() {
    if (!this.elements.status) {
      return;
    }

    const status = ["protected", "attention", "critical"].includes(
      this.summary.status,
    )
      ? this.summary.status
      : "protected";
    const titleKey = `security_alerts_status_${status}_title`;
    const descriptionKey = `security_alerts_status_${status}_desc`;
    const icon = this.elements.status.querySelector(".security-alerts__status-icon i");

    this.elements.status.dataset.status = status;
    this.elements.statusTitle.dataset.i18n = titleKey;
    this.elements.statusDescription.dataset.i18n = descriptionKey;
    this.elements.statusTitle.textContent = this.getTranslation(titleKey);
    this.elements.statusDescription.textContent = this.getTranslation(
      descriptionKey,
    );
    this.elements.newCount.textContent = String(
      Math.max(0, Number(this.summary.unreviewedCount || 0)),
    );
    this.elements.criticalCount.textContent = String(
      Math.max(0, Number(this.summary.criticalCount || 0)),
    );

    if (icon) {
      icon.className = status === "critical"
        ? "fa-solid fa-triangle-exclamation"
        : status === "attention"
          ? "fa-solid fa-shield"
          : "fa-solid fa-shield-halved";
    }
  },

  renderAccountState() {
    if (!this.elements.guestNotice) {
      return;
    }

    const isAnonymous = Boolean(
      this.account.isAnonymous || this.currentUser?.isAnonymous,
    );
    const emailDeliveryConfigured = Boolean(
      this.capabilities.emailDeliveryConfigured,
    );
    this.elements.guestNotice.hidden = !isAnonymous;

    if (this.elements.emailToggle) {
      this.elements.emailToggle.disabled =
        !emailDeliveryConfigured ||
        isAnonymous ||
        !this.account.emailVerified;
    }

    if (this.elements.emailDetail) {
      const key = !emailDeliveryConfigured
        ? "security_alerts_email_provider_unavailable_desc"
        : isAnonymous
          ? "security_alerts_email_guest_desc"
          : !this.account.emailVerified
            ? "security_alerts_email_unverified_desc"
            : "security_alerts_email_desc";

      this.elements.emailDetail.dataset.i18n = key;
      this.elements.emailDetail.textContent = this.getTranslation(key);
    }
  },

  renderPreferences() {
    this.elements.preferenceInputs.forEach((input) => {
      const preference = input.dataset.preference;
      const isLocalPushToggle = input === this.elements.pushToggle;
      const isUnavailableEmail =
        input === this.elements.emailToggle &&
        !this.capabilities.emailDeliveryConfigured;
      const isLocalPushActive =
        Boolean(this.localPushEndpoint.active) &&
        typeof Notification !== "undefined" &&
        Notification.permission === "granted";

      input.checked = isLocalPushToggle
        ? isLocalPushActive
        : !isUnavailableEmail && this.preferences[preference] !== false;
    });

    if (this.elements.pushDetail) {
      const storedEndpoint = this.readPushEndpoint();
      const permission = typeof Notification === "undefined"
        ? "unsupported"
        : Notification.permission;
      const isEnabledOnThisDevice =
        permission === "granted" &&
        Boolean(this.localPushEndpoint.active) &&
        (
          storedEndpoint?.uid === this.currentUser?.uid ||
          Boolean(this.localPushEndpoint.endpointId)
        );
      const key = isEnabledOnThisDevice
        ? "security_alerts_push_enabled_desc"
        : permission === "denied"
          ? "security_alerts_push_blocked_desc"
          : "security_alerts_push_desc";

      this.elements.pushDetail.dataset.i18n = key;
      this.elements.pushDetail.textContent = this.getTranslation(key);
    }
  },

  collectPreferences() {
    const preferences = {};

    this.elements.preferenceInputs.forEach((input) => {
      if (input === this.elements.pushToggle) {
        return;
      }

      preferences[input.dataset.preference] = Boolean(input.checked);
    });

    return preferences;
  },

  setPreferenceInputsDisabled(disabled) {
    this.elements.preferenceInputs.forEach((input) => {
      if (input === this.elements.emailToggle) {
        input.disabled = disabled ||
          !this.capabilities.emailDeliveryConfigured ||
          this.account.isAnonymous ||
          !this.account.emailVerified;
        return;
      }

      input.disabled = disabled;
    });
  },

  async handlePreferenceChange(changedInput) {
    if (this.isSavingPreferences) {
      return;
    }

    const previousPreferences = {
      ...this.preferences,
    };
    this.isSavingPreferences = true;
    this.setPreferenceInputsDisabled(true);

    if (changedInput === this.elements.pushToggle) {
      const progressKey = changedInput.checked
        ? "security_alerts_push_activating_desc"
        : "security_alerts_push_deactivating_desc";

      if (this.elements.pushDetail) {
        this.elements.pushDetail.dataset.i18n = progressKey;
        this.elements.pushDetail.textContent = this.getTranslation(progressKey);
      }
    }

    try {
      let persistedPreferences = null;

      if (changedInput.dataset.preference === "pushEnabled") {
        if (changedInput.checked) {
          persistedPreferences = await this.enablePushNotifications();
        } else {
          persistedPreferences = await this.disablePushNotifications();
        }
      }

      if (persistedPreferences) {
        this.preferences = persistedPreferences;
      } else {
        const response = await updateSecurityAlertSettings({
          preferences: this.collectPreferences(),
        });
        this.preferences = response.data?.preferences ||
          this.collectPreferences();
      }
      this.cacheCurrentOverview();
      this.renderPreferences();
      this.showToast("security_alerts_toast_preferences_saved");
    } catch (error) {
      console.error("Security alert preferences could not be saved.", error);
      this.preferences = previousPreferences;
      this.renderPreferences();
      this.showToast(this.getPreferenceErrorKey(error), "error");
    } finally {
      this.isSavingPreferences = false;
      this.setPreferenceInputsDisabled(false);
      this.renderAccountState();
    }
  },

  getPreferenceErrorKey(error) {
    const diagnostic = [error?.code, error?.name, error?.message]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    if (
      diagnostic.includes("permission-blocked") ||
      diagnostic.includes("notifications-blocked") ||
      diagnostic.includes("notallowederror")
    ) {
      return "security_alerts_toast_push_blocked";
    }

    if (
      diagnostic.includes("failed-service-worker-registration") ||
      diagnostic.includes("service worker")
    ) {
      return "security_alerts_toast_push_worker_error";
    }

    if (
      diagnostic.includes("push-subscription-failed") ||
      diagnostic.includes("token-subscribe-failed") ||
      diagnostic.includes("push service error") ||
      diagnostic.includes("invalidaccesserror") ||
      diagnostic.includes("aborterror")
    ) {
      return "security_alerts_toast_push_subscription_error";
    }

    if (
      diagnostic.includes("push-unavailable") ||
      diagnostic.includes("unsupported-browser") ||
      diagnostic.includes("invalid-vapid-key")
    ) {
      return "security_alerts_toast_push_unavailable";
    }

    if (
      diagnostic.includes("network") ||
      diagnostic.includes("unavailable")
    ) {
      return "security_alerts_toast_network_error";
    }

    return "security_alerts_toast_preferences_error";
  },

  async enablePushNotifications(options = {}) {
    if (
      !window.isSecureContext ||
      !(await isSupported()) ||
      typeof Notification === "undefined" ||
      !("serviceWorker" in navigator)
    ) {
      throw new Error("push-unavailable");
    }

    const permission = Notification.permission === "granted"
      ? "granted"
      : options.requestPermission === false
        ? Notification.permission
        : await Notification.requestPermission();

    if (permission !== "granted") {
      throw new Error("permission-blocked");
    }

    const wasActive = Boolean(this.localPushEndpoint.active);
    const endpoint = await ensureSecurityPushEndpoint(this.currentUser, {
      force: true,
      configuration: this.pushConfiguration,
    });

    if (!endpoint?.endpointId) {
      throw new Error("push-unavailable");
    }

    this.localPushEndpoint = {
      active: true,
      endpointId: endpoint.endpointId,
      activeEndpointCount: 1,
    };

    this.summary.activePushEndpoints = wasActive
      ? Math.max(1, Number(this.summary.activePushEndpoints || 0))
      : Math.max(1, Number(this.summary.activePushEndpoints || 0) + 1);

    return endpoint.preferences || null;
  },

  startRealtimePreferences() {
    if (!this.currentUser?.uid) {
      return;
    }

    if (
      this.preferencesRealtimeUnsubscribe &&
      this.preferencesRealtimeUid === this.currentUser.uid
    ) {
      return;
    }

    this.preferencesRealtimeUnsubscribe?.();
    this.preferencesRealtimeUnsubscribe = null;
    this.preferencesRealtimeUid = this.currentUser.uid;

    this.preferencesRealtimeUnsubscribe = onSnapshot(
      doc(db, "user_security_alerts", this.currentUser.uid),
      (snapshot) => {
        const preferences = snapshot.data()?.preferences;

        if (!preferences || typeof preferences !== "object") {
          return;
        }

        this.preferences = {
          ...this.preferences,
          ...preferences,
        };
        this.cacheCurrentOverview();
        this.renderPreferences();
      },
      (error) => {
        console.warn(
          "Security alert preferences could not be synchronized in realtime.",
          error,
        );
      },
    );
  },

  async disablePushNotifications() {
    const stored = this.readPushEndpoint();
    let persistedPreferences = null;
    const installationId = getSecurityInstallationId();
    const activeEndpointCount = Math.max(
      1,
      Number(this.localPushEndpoint.activeEndpointCount || 0),
    );

    if (
      stored?.uid === this.currentUser?.uid ||
      this.localPushEndpoint.active
    ) {
      const response = await unregisterSecurityPushEndpoint({
        endpointId:
          stored?.uid === this.currentUser?.uid
            ? stored.endpointId
            : this.localPushEndpoint.endpointId,
        installationId,
      });
      persistedPreferences = response.data?.preferences || null;
    }

    if (await isSupported()) {
      try {
        await deleteToken(getMessaging(app));
      } catch (error) {
        console.warn("The local push token could not be deleted.", error);
      }
    }

    this.storePushEndpoint(null);
    this.localPushEndpoint = {
      active: false,
      endpointId: "",
      activeEndpointCount: 0,
    };
    this.summary.activePushEndpoints = Math.max(
      0,
      Number(this.summary.activePushEndpoints || 0) - activeEndpointCount,
    );
    return persistedPreferences;
  },

  async synchronizePushEndpoint() {
    if (
      this.isSynchronizingPush ||
      !this.currentUser ||
      typeof Notification === "undefined" ||
      Notification.permission !== "granted"
    ) {
      return;
    }

    const stored = this.readPushEndpoint();
    const shouldSynchronize =
      this.localPushEndpoint.active ||
      (
        stored?.uid === this.currentUser.uid &&
        Boolean(stored.endpointId)
      );

    if (!shouldSynchronize) {
      return;
    }

    const isAlreadyConfirmed =
      this.localPushEndpoint.active &&
      stored?.uid === this.currentUser.uid &&
      Boolean(stored.endpointId) &&
      (
        !this.localPushEndpoint.endpointId ||
        stored.endpointId === this.localPushEndpoint.endpointId
      );

    if (isAlreadyConfirmed) {
      return;
    }

    this.isSynchronizingPush = true;

    try {
      const preferences = await this.enablePushNotifications({
        requestPermission: false,
      });

      if (preferences) {
        this.preferences = preferences;
      }

      this.cacheCurrentOverview();
      this.renderPreferences();
    } catch (error) {
      console.warn("The local security push endpoint could not be refreshed.", error);
    } finally {
      this.isSynchronizingPush = false;
    }
  },

  setFilter(filter) {
    if (!["all", "new", "critical", "resolved"].includes(filter)) {
      return;
    }

    const scrollContainer = this.root?.closest(".settings-subpage-drawer");
    const preservedScrollTop = scrollContainer?.scrollTop;

    this.preserveResultsHeight();
    this.activeFilter = filter;
    this.elements.filterButtons.forEach((button) => {
      const isActive = button.dataset.filter === filter;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
    });
    this.renderAlerts();

    if (scrollContainer && Number.isFinite(preservedScrollTop)) {
      scrollContainer.scrollTop = preservedScrollTop;
      window.requestAnimationFrame(() => {
        if (this.root && scrollContainer.isConnected) {
          scrollContainer.scrollTop = preservedScrollTop;
        }
      });
    }
  },

  preserveResultsHeight() {
    if (!this.elements.results) {
      return;
    }

    const historySection = this.elements.results.closest(
      ".security-alerts__history-section",
    );
    const usesFixedDesktopLayout =
      historySection &&
      window.getComputedStyle(historySection).position === "absolute";

    if (usesFixedDesktopLayout) {
      this.stableResultsHeight = 0;
      this.elements.results.style.removeProperty("min-height");
      return;
    }

    const currentHeight = Math.ceil(
      this.elements.results.getBoundingClientRect().height,
    );

    this.stableResultsHeight = Math.max(
      this.stableResultsHeight,
      currentHeight,
    );

    if (this.stableResultsHeight > 0) {
      this.elements.results.style.minHeight =
        `${this.stableResultsHeight}px`;
    }
  },

  getFilteredAlerts() {
    return this.alerts.filter((alert) => {
      if (this.activeFilter === "new") {
        return alert.status === "new";
      }

      if (this.activeFilter === "critical") {
        return alert.severity === "critical";
      }

      if (this.activeFilter === "resolved") {
        return alert.status !== "new";
      }

      return true;
    });
  },

  areAlertsEquivalent(left, right) {
    if (left === right) {
      return true;
    }

    if (!left || !right) {
      return false;
    }

    const serialize = (alert) => JSON.stringify({
      alertId: alert.alertId,
      type: alert.type,
      category: alert.category,
      severity: alert.severity,
      riskScore: alert.riskScore,
      riskSignals: alert.riskSignals,
      status: alert.status,
      deviceSnapshot: alert.deviceSnapshot,
      metadata: alert.metadata,
      titleKey: alert.titleKey,
      bodyKey: alert.bodyKey,
      deliveryState: alert.deliveryState,
      occurredAt: alert.occurredAt,
      acknowledgedAt: alert.acknowledgedAt,
      resolvedAt: alert.resolvedAt,
    });

    return serialize(left) === serialize(right);
  },

  isAlertVisible(alert) {
    if (!alert) {
      return false;
    }

    if (this.activeFilter === "new") {
      return alert.status === "new";
    }

    if (this.activeFilter === "critical") {
      return alert.severity === "critical";
    }

    if (this.activeFilter === "resolved") {
      return alert.status !== "new";
    }

    return true;
  },

  getRenderedAlertItem(alertId) {
    return Array.from(this.elements.list?.children || []).find(
      (item) => item.dataset.alertId === alertId,
    ) || null;
  },

  refreshAlertListMetadata() {
    const filteredAlerts = this.getFilteredAlerts();

    this.elements.empty.hidden = filteredAlerts.length > 0;
    this.elements.visibleCount.textContent = this.formatTranslation(
      "security_alerts_visible_count",
      {
        count: filteredAlerts.length,
      },
    );
    this.elements.markAllButton.disabled =
      !this.alerts.some((alert) => alert.status === "new") ||
      this.isMarkingAll;

    window.requestAnimationFrame(() => this.preserveResultsHeight());
  },

  renderAlertChanges(alertIds) {
    if (!this.elements.list || !this.elements.itemTemplate) {
      return;
    }

    const changedIds = Array.from(new Set(alertIds || []));

    changedIds.forEach((alertId) => {
      const alert = this.alerts.find((entry) => entry.alertId === alertId);
      const existingItem = this.getRenderedAlertItem(alertId);

      if (!this.isAlertVisible(alert)) {
        existingItem?.remove();
        return;
      }

      const wasExpanded = existingItem?.classList.contains("is-expanded");
      const fragment = this.createAlertItem(alert);
      const nextItem = fragment.querySelector(".security-alerts__item");

      if (wasExpanded && nextItem) {
        const details = nextItem.querySelector(".security-alerts__item-details");
        const summaryButton = nextItem.querySelector(
          ".security-alerts__item-summary",
        );

        nextItem.classList.add("is-expanded");
        details.hidden = false;
        summaryButton.setAttribute("aria-expanded", "true");
      }

      if (existingItem) {
        existingItem.replaceWith(fragment);
        return;
      }

      const visibleAlerts = this.getFilteredAlerts();
      const alertIndex = visibleAlerts.findIndex(
        (entry) => entry.alertId === alertId,
      );
      const followingItem = visibleAlerts
        .slice(alertIndex + 1)
        .map((entry) => this.getRenderedAlertItem(entry.alertId))
        .find(Boolean);

      this.elements.list.insertBefore(fragment, followingItem || null);
    });

    this.refreshAlertListMetadata();
  },

  renderAlerts() {
    if (!this.elements.list || !this.elements.itemTemplate) {
      return;
    }

    const filteredAlerts = this.getFilteredAlerts();
    this.elements.list.replaceChildren();

    filteredAlerts.forEach((alert) => {
      this.elements.list.append(this.createAlertItem(alert));
    });

    this.refreshAlertListMetadata();
  },

  createAlertItem(alert) {
    const fragment = this.elements.itemTemplate.content.cloneNode(true);
    const item = fragment.querySelector(".security-alerts__item");
    const summaryButton = fragment.querySelector(
      ".security-alerts__item-summary",
    );
    const icon = fragment.querySelector(".security-alerts__item-icon i");
    const title = fragment.querySelector(".security-alerts__item-title");
    const body = fragment.querySelector(".security-alerts__item-body");
    const meta = fragment.querySelector(".security-alerts__item-meta");
    const severity = fragment.querySelector(".security-alerts__severity");
    const recognizeButton = fragment.querySelector(
      "[data-alert-action='recognize']",
    );
    const reportButton = fragment.querySelector(
      "[data-alert-action='report']",
    );
    const loginActivityButton = fragment.querySelector(
      "[data-alert-action='login_activity']",
    );

    item.dataset.alertId = alert.alertId;
    item.dataset.severity = alert.severity;
    item.classList.toggle("is-new", alert.status === "new");
    summaryButton.setAttribute(
      "aria-label",
      this.formatTranslation("security_alerts_open_alert_label", {
        title: this.getAlertTitle(alert),
      }),
    );
    icon.className = ALERT_ICON_CLASSES[alert.category] ||
      "fa-solid fa-shield";
    title.textContent = this.getAlertTitle(alert);
    body.textContent = this.getAlertBody(alert);
    meta.textContent = this.formatTranslation("security_alerts_alert_meta", {
      date: this.formatDateTime(alert.occurredAt),
      status: this.getTranslation(`security_alerts_status_${alert.status}`),
    });
    severity.textContent = this.getTranslation(
      `security_alerts_severity_${alert.severity}`,
    );

    fragment.querySelector("[data-detail-device]").textContent =
      this.formatDevice(alert.deviceSnapshot);
    fragment.querySelector("[data-detail-time]").textContent =
      this.formatDateTime(alert.occurredAt);
    fragment.querySelector("[data-detail-risk]").textContent =
      this.formatTranslation("security_alerts_risk_value", {
        level: this.getTranslation(
          `security_alerts_severity_${alert.severity}`,
        ),
        score: Math.max(0, Math.min(100, Number(alert.riskScore || 0))),
      });
    fragment.querySelector("[data-detail-delivery]").textContent =
      this.formatDelivery(alert.deliveryState);

    recognizeButton.hidden = alert.status !== "new";
    reportButton.hidden =
      this.account.isAnonymous ||
      this.currentUser?.isAnonymous ||
      alert.status === "reported";
    loginActivityButton.hidden = alert.category !== "sign_in";

    return fragment;
  },

  getAlertTitle(alert) {
    return this.getTranslation(
      alert.titleKey || `security_alert_event_${alert.type}_title`,
    );
  },

  getAlertBody(alert) {
    const key = alert.bodyKey || `security_alert_event_${alert.type}_body`;

    return this.formatTranslation(key, {
      device: this.formatDevice(alert.deviceSnapshot),
      count: Math.max(0, Number(alert.metadata?.revokedSessionCount || 0)),
    });
  },

  formatDevice(device = {}) {
    const browser = String(device.browser || "").trim();
    const operatingSystem = String(device.operatingSystem || "").trim();

    return [browser, operatingSystem].filter(Boolean).join(" · ") ||
      this.getTranslation("security_alerts_unknown_device");
  },

  formatDateTime(value) {
    const date = new Date(value || "");

    if (Number.isNaN(date.getTime())) {
      return this.getTranslation("security_alerts_unknown_date");
    }

    return new Intl.DateTimeFormat(
      this.getLanguage() === "ro" ? "ro-RO" : "en-US",
      {
        dateStyle: "medium",
        timeStyle: "short",
      },
    ).format(date);
  },

  formatDelivery(deliveryState = {}) {
    const values = ["inApp", "email", "push"]
      .filter((channel) =>
        channel !== "email" || this.capabilities.emailDeliveryConfigured,
      )
      .filter((channel) => deliveryState[channel] !== "disabled")
      .map((channel) => this.getTranslation(
        `security_alerts_delivery_${channel}_${deliveryState[channel] || "pending"}`,
      ));

    return values.join(" · ") ||
      this.getTranslation("security_alerts_delivery_in_app_available");
  },

  async handleAlertListClick(event) {
    const actionButton = event.target.closest("[data-alert-action]");
    const item = event.target.closest(".security-alerts__item");

    if (!item) {
      return;
    }

    const alert = this.alerts.find(
      (entry) => entry.alertId === item.dataset.alertId,
    );

    if (!alert) {
      return;
    }

    if (actionButton) {
      event.stopPropagation();
      const action = actionButton.dataset.alertAction;

      if (action === "recognize") {
        await this.handleAcknowledgeAlert(alert, actionButton);
      } else if (action === "report") {
        this.openIncidentPanel(alert.alertId);
      } else if (action === "login_activity") {
        this.requestSettingsPage("login_activity");
      }

      return;
    }

    const summaryButton = event.target.closest(
      ".security-alerts__item-summary",
    );

    if (!summaryButton) {
      return;
    }

    const details = item.querySelector(".security-alerts__item-details");
    const isExpanded = !details.hidden;
    details.hidden = isExpanded;
    item.classList.toggle("is-expanded", !isExpanded);
    summaryButton.setAttribute("aria-expanded", String(!isExpanded));
  },

  async handleAcknowledgeAlert(alert, button) {
    const previous = {
      status: alert.status,
      acknowledgedAt: alert.acknowledgedAt,
    };
    const mutationToken = Symbol(alert.alertId);

    button.disabled = true;
    this.pendingAlertMutations.set(alert.alertId, {
      token: mutationToken,
      previous,
      optimisticStatus: "acknowledged",
    });
    alert.status = "acknowledged";
    alert.acknowledgedAt = new Date().toISOString();
    this.recomputeSummary();
    this.renderStatus();
    this.renderAlertChanges([alert.alertId]);
    this.showToast("security_alerts_toast_acknowledged");

    try {
      await acknowledgeSecurityAlertEntry({
        alertId: alert.alertId,
        recognizeInstallation: alert.category === "sign_in",
      });

      if (
        this.pendingAlertMutations.get(alert.alertId)?.token === mutationToken
      ) {
        this.pendingAlertMutations.delete(alert.alertId);
      }

      this.cacheCurrentOverview();
    } catch (error) {
      console.error("Security alert could not be acknowledged.", error);
      const pendingMutation = this.pendingAlertMutations.get(alert.alertId);

      if (pendingMutation?.token === mutationToken) {
        const currentAlert = this.alerts.find(
          (entry) => entry.alertId === alert.alertId,
        );

        if (currentAlert) {
          Object.assign(currentAlert, previous);
        }

        this.pendingAlertMutations.delete(alert.alertId);
        this.recomputeSummary();
        this.renderStatus();
        this.renderAlertChanges([alert.alertId]);
      }

      this.showToast("security_alerts_toast_acknowledge_error", "error");
    }
  },

  async handleMarkAllReviewed() {
    if (this.isMarkingAll) {
      return;
    }

    const targetAlerts = this.alerts.filter(
      (alert) => alert.status === "new",
    );

    if (!targetAlerts.length) {
      return;
    }

    const optimisticMutations = new Map();
    this.isMarkingAll = true;
    this.elements.markAllButton.disabled = true;

    targetAlerts.forEach((alert) => {
      const token = Symbol(alert.alertId);
      const previous = {
        status: alert.status,
        acknowledgedAt: alert.acknowledgedAt,
      };

      optimisticMutations.set(alert.alertId, { token, previous });
      this.pendingAlertMutations.set(alert.alertId, {
        token,
        previous,
        optimisticStatus: "acknowledged",
      });
      alert.status = "acknowledged";
      alert.acknowledgedAt = new Date().toISOString();
    });

    this.recomputeSummary();
    this.renderStatus();
    this.renderAlertChanges(optimisticMutations.keys());
    this.showToast(
      this.formatTranslation("security_alerts_toast_marked_all", {
        count: targetAlerts.length,
      }),
      "success",
      true,
    );

    try {
      let hasMore = false;
      let pass = 0;

      do {
        const response = await markAllSecurityAlertsReviewed();
        hasMore = response.data?.hasMore === true;
        pass += 1;
      } while (hasMore && pass < 10);

      optimisticMutations.forEach(({ token }, alertId) => {
        if (this.pendingAlertMutations.get(alertId)?.token === token) {
          this.pendingAlertMutations.delete(alertId);
        }
      });
      this.cacheCurrentOverview();
    } catch (error) {
      console.error("Security alerts could not be marked as reviewed.", error);
      const rolledBackIds = [];

      optimisticMutations.forEach(({ token, previous }, alertId) => {
        if (this.pendingAlertMutations.get(alertId)?.token !== token) {
          return;
        }

        const currentAlert = this.alerts.find(
          (entry) => entry.alertId === alertId,
        );

        if (currentAlert) {
          Object.assign(currentAlert, previous);
          rolledBackIds.push(alertId);
        }

        this.pendingAlertMutations.delete(alertId);
      });

      this.recomputeSummary();
      this.renderStatus();
      this.renderAlertChanges(rolledBackIds);
      this.showToast("security_alerts_toast_mark_all_error", "error");
    } finally {
      this.isMarkingAll = false;
      this.refreshAlertListMetadata();
    }
  },

  openIncidentPanel(alertId) {
    if (!this.elements.incidentPanel || !this.elements.incidentAlertId) {
      return;
    }

    this.elements.incidentAlertId.value = alertId;
    this.elements.incidentPanel.hidden = false;
    this.clearIncidentError();
    this.elements.incidentPanel.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
    window.requestAnimationFrame(() => {
      this.elements.incidentPassword?.focus();
    });
  },

  closeIncidentPanel() {
    if (!this.elements.incidentPanel || this.isReportingIncident) {
      return;
    }

    this.elements.incidentPanel.hidden = true;
    this.elements.incidentAlertId.value = "";
    this.elements.incidentPassword.value = "";
    this.elements.incidentNewPassword.value = "";
    this.elements.incidentConfirmPassword.value = "";
    this.elements.incidentPassword.type = "password";
    this.clearIncidentError();
    this.updatePasswordToggle();
  },

  togglePasswordVisibility() {
    const input = this.elements.incidentPassword;

    if (!input) {
      return;
    }

    input.type = input.type === "password" ? "text" : "password";
    this.updatePasswordToggle();
    input.focus();
  },

  updatePasswordToggle() {
    const input = this.elements.incidentPassword;
    const button = this.elements.passwordToggle;

    if (!input || !button) {
      return;
    }

    const isVisible = input.type === "text";
    const icon = button.querySelector("i");
    button.setAttribute(
      "aria-label",
      this.getTranslation(
        isVisible
          ? "security_alerts_hide_password"
          : "security_alerts_show_password",
      ),
    );

    if (icon) {
      icon.className = isVisible
        ? "fa-solid fa-eye-slash"
        : "fa-solid fa-eye";
    }
  },

  showIncidentError(key) {
    this.elements.incidentError.textContent = this.getTranslation(key);
    this.elements.incidentError.hidden = false;
  },

  clearIncidentError() {
    if (!this.elements.incidentError) {
      return;
    }

    this.elements.incidentError.textContent = "";
    this.elements.incidentError.hidden = true;
  },

  setIncidentSubmitting(submitting) {
    this.isReportingIncident = submitting;
    this.elements.incidentPassword.disabled = submitting;
    this.elements.incidentNewPassword.disabled = submitting;
    this.elements.incidentConfirmPassword.disabled = submitting;
    this.elements.incidentSubmit.disabled = submitting;
    this.elements.incidentCancel.disabled = submitting;
    this.elements.incidentClose.disabled = submitting;
    this.elements.incidentSubmit.classList.toggle("is-loading", submitting);
  },

  async handleIncidentSubmit(event) {
    event.preventDefault();

    if (this.isReportingIncident) {
      return;
    }

    const user = auth.currentUser;
    const currentPassword = this.elements.incidentPassword.value;
    const newPassword = this.elements.incidentNewPassword.value;
    const confirmPassword = this.elements.incidentConfirmPassword.value;
    const alertId = this.elements.incidentAlertId.value;

    if (!user?.email || user.isAnonymous) {
      this.showIncidentError("security_alerts_incident_registered_required");
      return;
    }

    if (!currentPassword) {
      this.showIncidentError("security_alerts_password_required");
      this.elements.incidentPassword.focus();
      return;
    }

    if (newPassword.length < SECURITY_ALERT_PASSWORD_MINIMUM_LENGTH) {
      this.showIncidentError("security_alerts_new_password_too_short");
      this.elements.incidentNewPassword.focus();
      return;
    }

    if (newPassword === currentPassword) {
      this.showIncidentError("security_alerts_new_password_must_differ");
      this.elements.incidentNewPassword.focus();
      return;
    }

    if (newPassword !== confirmPassword) {
      this.showIncidentError("security_alerts_new_password_mismatch");
      this.elements.incidentConfirmPassword.focus();
      return;
    }

    this.clearIncidentError();
    this.setIncidentSubmitting(true);
    let passwordUpdated = false;

    try {
      const originalUid = user.uid;
      const credential = EmailAuthProvider.credential(
        user.email,
        currentPassword,
      );
      await reauthenticateWithCredential(user, credential);
      await user.getIdToken(true);

      const session = await syncSecuritySession(user, { force: true });
      await updatePassword(user, newPassword);
      passwordUpdated = true;
      const refreshedCredential = EmailAuthProvider.credential(
        user.email,
        newPassword,
      );
      await reauthenticateWithCredential(user, refreshedCredential);
      await user.getIdToken(true);
      const revokeResponse = await revokeOtherLoginSessions({
        currentSessionId: session.sessionId,
        tokensAlreadyRevoked: true,
        language: this.getLanguage(),
      });
      const returnedUid = String(revokeResponse.data?.uid || "");

      if (returnedUid !== originalUid) {
        throw new Error("SECURITY_UID_MISMATCH");
      }

      this.currentUser = user;
      this.currentSessionId = String(
        revokeResponse.data?.currentSessionId || session.sessionId,
      );
      const revokedSessionCount = Number(
        revokeResponse.data?.revokedSessionCount || 0,
      );

      let incidentRecorded = true;

      try {
        await reportSecurityAlertEntry({
          alertId,
          currentSessionId: this.currentSessionId,
          revokedSessionCount,
          revocationCompleted: true,
        });
      } catch (error) {
        incidentRecorded = false;
        console.error(
          "The account was secured, but the incident audit could not be updated.",
          error,
        );
      }

      this.elements.incidentPassword.value = "";
      this.elements.incidentNewPassword.value = "";
      this.elements.incidentConfirmPassword.value = "";
      this.isReportingIncident = false;
      this.closeIncidentPanel();
      void this.loadPageData({
        force: true,
        preserveContent: true,
      });
      this.showToast(
        incidentRecorded
          ? "security_alerts_toast_account_secured"
          : "security_alerts_toast_account_secured_audit_pending",
        incidentRecorded ? "success" : "warning",
      );
    } catch (error) {
      console.error("The security incident could not be completed.", error);

      if (passwordUpdated) {
        this.elements.incidentPassword.value = "";
        this.elements.incidentNewPassword.value = "";
        this.elements.incidentConfirmPassword.value = "";
        this.isReportingIncident = false;
        this.closeIncidentPanel();
        void this.loadPageData({
          force: true,
          preserveContent: true,
        });
        this.showToast(
          "security_alerts_toast_password_changed_sync_pending",
          "warning",
        );
      } else {
        this.showIncidentError(this.getIncidentErrorKey(error));
      }
    } finally {
      this.setIncidentSubmitting(false);
    }
  },

  getIncidentErrorKey(error) {
    const code = String(error?.code || "");
    const message = String(error?.message || "");

    if (
      code.includes("wrong-password") ||
      code.includes("invalid-credential")
    ) {
      return "security_alerts_incident_wrong_password";
    }

    if (code.includes("too-many-requests")) {
      return "security_alerts_incident_too_many_requests";
    }

    if (code.includes("weak-password")) {
      return "security_alerts_new_password_too_short";
    }

    if (
      code.includes("network-request-failed") ||
      code.includes("unavailable")
    ) {
      return "security_alerts_incident_network_error";
    }

    if (
      code.includes("failed-precondition") ||
      message.includes("Recent authentication")
    ) {
      return "security_alerts_incident_recent_login";
    }

    if (message.includes("UID_MISMATCH")) {
      return "security_alerts_incident_uid_mismatch";
    }

    return "security_alerts_incident_generic_error";
  },

  applyRequestedAlertAction() {
    const parameters = new URLSearchParams(window.location.search);
    const alertId = parameters.get("alertId");
    const action = parameters.get("action");

    if (!alertId) {
      return;
    }

    const item = this.elements.list?.querySelector(
      `.security-alerts__item[data-alert-id="${CSS.escape(alertId)}"]`,
    );

    if (!item) {
      return;
    }

    const summaryButton = item.querySelector(".security-alerts__item-summary");
    const details = item.querySelector(".security-alerts__item-details");
    details.hidden = false;
    item.classList.add("is-expanded");
    summaryButton.setAttribute("aria-expanded", "true");
    item.scrollIntoView({ behavior: "smooth", block: "center" });

    if (action === "secure") {
      this.openIncidentPanel(alertId);
    }
  },

  hideToast() {
    window.clearTimeout(this.toastTimer);
    this.toastTimer = null;

    if (this.elements.toast) {
      this.elements.toast.hidden = true;
    }
  },

  showToast(value, type = "success", isResolvedText = false) {
    if (!this.elements.toast || !this.elements.toastMessage) {
      return;
    }

    window.clearTimeout(this.toastTimer);
    const icon = this.elements.toast.querySelector("i");
    this.elements.toastMessage.textContent = isResolvedText
      ? value
      : this.getTranslation(value);
    this.elements.toast.classList.toggle("is-error", type === "error");
    this.elements.toast.classList.toggle("is-warning", type === "warning");

    if (icon) {
      icon.className = type === "error"
        ? "fa-solid fa-circle-exclamation"
        : type === "warning"
          ? "fa-solid fa-triangle-exclamation"
          : "fa-solid fa-circle-check";
    }

    this.elements.toast.hidden = false;
    this.toastTimer = window.setTimeout(() => {
      this.hideToast();
    }, SECURITY_ALERT_TOAST_DURATION_MS);
  },

  handleAuthState(user) {
    if (!user) {
      this.realtimeUnsubscribe?.();
      this.preferencesRealtimeUnsubscribe?.();
      this.realtimeUnsubscribe = null;
      this.preferencesRealtimeUnsubscribe = null;
      this.realtimeUid = "";
      this.preferencesRealtimeUid = "";
      this.currentUser = null;
      this.alerts = [];
      this.hasHydratedOverview = false;
      this.setState("error");
      return;
    }

    if (this.currentUser?.uid === user.uid && this.isLoading) {
      return;
    }

    if (this.currentUser?.uid && this.currentUser.uid !== user.uid) {
      this.alerts = [];
      this.hasHydratedOverview = false;
      this.realtimeAlertIds.clear();
      this.pendingAlertMutations.clear();
    }

    this.currentUser = user;
    const restored = this.applyOverviewData(
      readPreloadedSecurityAlertOverview(user.uid, {
        allowStale: true,
      }),
    );

    if (restored) {
      this.setState("ready");
      this.startRealtimeAlerts();
    }

    void this.loadPageData({ preserveContent: restored });
  },

  async init() {
    this.root = document.getElementById("security-alerts");

    if (!this.root) {
      return;
    }

    this.cacheElements();
    this.hideToast();
    this.bindEvents();
    this.translatePage();

    if (auth.currentUser) {
      this.currentUser = auth.currentUser;
      const restored = this.applyOverviewData(
        readPreloadedSecurityAlertOverview(auth.currentUser.uid, {
          allowStale: true,
        }),
      );

      if (restored) {
        this.setState("ready");
        this.startRealtimeAlerts();
      } else {
        this.setState("loading");
      }
    } else {
      this.setState("loading");
    }
    this.authUnsubscribe?.();
    this.authUnsubscribe = onAuthStateChanged(auth, (user) => {
      this.handleAuthState(user);
    });
  },

  destroy() {
    this.requestRevision += 1;
    this.eventController?.abort();
    this.authUnsubscribe?.();
    this.realtimeUnsubscribe?.();
    this.preferencesRealtimeUnsubscribe?.();
    this.hasHydratedOverview = false;
    window.clearTimeout(this.toastTimer);
    this.elements.toast?.remove();

    this.eventController = null;
    this.authUnsubscribe = null;
    this.realtimeUnsubscribe = null;
    this.preferencesRealtimeUnsubscribe = null;
    this.realtimeUid = "";
    this.preferencesRealtimeUid = "";
    this.lastRealtimeDocument = null;
    this.toastTimer = null;
    this.currentUser = null;
    this.currentSessionId = "";
    this.alerts = [];
    this.preferences = {};
    this.pushConfiguration = {};
    this.localPushEndpoint = {
      active: false,
      endpointId: "",
      activeEndpointCount: 0,
    };
    this.account = {};
    this.summary = {};
    this.elements = {};
    this.root = null;
    this.activeFilter = "all";
    this.stableResultsHeight = 0;
    this.isLoading = false;
    this.isSavingPreferences = false;
    this.isMarkingAll = false;
    this.isLoadingMore = false;
    this.isReportingIncident = false;
    this.isSynchronizingPush = false;
    this.realtimeAlertIds.clear();
    this.pendingAlertMutations.clear();
  },
};

window.initSecurityAlerts = () => SecurityAlertsPage.init();
window.destroySecurityAlerts = () => SecurityAlertsPage.destroy();
