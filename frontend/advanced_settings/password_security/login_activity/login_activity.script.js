import {
  app,
  auth,
  db,
} from "../../../login/firebase-config.js";

import {
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

import {
  getFunctions,
  httpsCallable,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";

import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

import {
  getSecurityInstallationId,
  preloadLoginActivity,
  readPreloadedLoginActivity,
  syncSecuritySession,
  updatePreloadedLoginActivity,
} from "../../../security_alerts.bootstrap.js";

const LOGIN_ACTIVITY_REGION = "us-central1";
const LOGIN_ACTIVITY_STORAGE_KEY = "vibelink_login_activity_session";
const LOGIN_ACTIVITY_TOAST_DURATION_MS = 4400;
const functions = getFunctions(app, LOGIN_ACTIVITY_REGION);

const revokeOtherLoginSessions = httpsCallable(
  functions,
  "revokeOtherLoginSessions",
);

const revokeLoginSession = httpsCallable(
  functions,
  "revokeLoginSession",
);

const LoginActivityPage = {
  root: null,
  currentUser: null,
  currentSessionId: "",
  sessions: [],
  elements: {},
  eventController: null,
  authUnsubscribe: null,
  realtimeUnsubscribe: null,
  hasRealtimeSnapshot: false,
  toastTimer: null,
  requestRevision: 0,
  isLoading: false,
  hasLoadedActivity: false,
  isRevoking: false,
  revokingSessionIds: new Set(),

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

    if (this.sessions.length > 0 && this.currentSessionId) {
      this.renderSessions();
    }
  },

  cacheElements() {
    this.elements = {
      infoWrapper: this.root.querySelector(
        ".login-activity__info-wrapper",
      ),
      infoButton: this.root.querySelector("#login-activity-info-button"),
      loading: this.root.querySelector("#login-activity-loading"),
      errorState: this.root.querySelector("#login-activity-error-state"),
      retryButton: this.root.querySelector("#login-activity-retry"),
      content: this.root.querySelector("#login-activity-content"),
      currentSession: this.root.querySelector(
        "#login-activity-current-session",
      ),
      recentList: this.root.querySelector("#login-activity-recent-list"),
      recentCount: this.root.querySelector("#login-activity-recent-count"),
      emptyState: this.root.querySelector("#login-activity-empty-state"),
      securitySection: this.root.querySelector(
        "#login-activity-security-section",
      ),
      openRevokeButton: this.root.querySelector(
        "#login-activity-open-revoke",
      ),
      revokeForm: this.root.querySelector("#login-activity-revoke-form"),
      passwordInput: this.root.querySelector("#login-activity-password"),
      passwordToggle: this.root.querySelector(
        "#login-activity-password-toggle",
      ),
      formError: this.root.querySelector("#login-activity-form-error"),
      cancelRevokeButton: this.root.querySelector(
        "#login-activity-cancel-revoke",
      ),
      confirmRevokeButton: this.root.querySelector(
        "#login-activity-confirm-revoke",
      ),
      guestNote: this.root.querySelector("#login-activity-guest-note"),
      toast: this.root.querySelector("#login-activity-toast"),
      toastMessage: this.root.querySelector(
        "#login-activity-toast-message",
      ),
      sessionTemplate: this.root.querySelector(
        "#login-activity-session-template",
      ),
    };
  },

  bindEvents() {
    this.eventController?.abort();
    this.eventController = new AbortController();

    const { signal } = this.eventController;

    this.elements.infoButton?.addEventListener(
      "click",
      () => {
        const isOpen = !this.elements.infoWrapper?.classList.contains(
          "is-open",
        );

        this.setInfoOpen(isOpen);
      },
      { signal },
    );

    this.elements.retryButton?.addEventListener(
      "click",
      () => {
        void this.loadCurrentUserActivity({ force: true });
      },
      { signal },
    );

    this.elements.openRevokeButton?.addEventListener(
      "click",
      () => {
        this.setRevokeFormOpen(true);
      },
      { signal },
    );

    this.elements.cancelRevokeButton?.addEventListener(
      "click",
      () => {
        this.setRevokeFormOpen(false);
      },
      { signal },
    );

    this.elements.passwordToggle?.addEventListener(
      "click",
      () => {
        this.togglePasswordVisibility();
      },
      { signal },
    );

    this.elements.revokeForm?.addEventListener(
      "submit",
      (event) => {
        event.preventDefault();
        void this.handleRevokeOtherSessions();
      },
      { signal },
    );

    this.elements.recentList?.addEventListener(
      "click",
      (event) => {
        void this.handleSessionAction(event);
      },
      { signal },
    );

    this.elements.passwordInput?.addEventListener(
      "input",
      () => {
        this.clearFormError();
      },
      { signal },
    );

    document.addEventListener(
      "click",
      (event) => {
        if (
          this.elements.infoWrapper &&
          !this.elements.infoWrapper.contains(event.target)
        ) {
          this.setInfoOpen(false);
        }
      },
      { signal },
    );

    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape") {
          return;
        }

        this.setInfoOpen(false);

        if (!this.isRevoking) {
          this.setRevokeFormOpen(false);
        }
      },
      { signal },
    );

    window.addEventListener(
      "vibelink:language-changed",
      () => {
        this.translatePage();
      },
      { signal },
    );

    window.addEventListener(
      "vibelink:security-session-synchronized",
      (event) => {
        const sessionId = String(event.detail?.sessionId || "");

        if (
          !this.currentUser?.uid ||
          !sessionId ||
          sessionId === this.currentSessionId
        ) {
          return;
        }

        this.currentSessionId = sessionId;
        this.storeSessionId(this.currentUser.uid, sessionId);
        void this.loadCurrentUserActivity();
      },
      { signal },
    );
  },

  setInfoOpen(isOpen) {
    this.elements.infoWrapper?.classList.toggle("is-open", isOpen);
    this.elements.infoButton?.setAttribute(
      "aria-expanded",
      String(isOpen),
    );
  },

  setState(state) {
    const isLoading = state === "loading";
    const isError = state === "error";
    const isContent = state === "content";

    this.root?.classList.toggle("is-loading", isLoading);
    this.root?.setAttribute("aria-busy", String(isLoading));

    if (this.elements.loading) {
      this.elements.loading.hidden = !isLoading;
    }

    if (this.elements.errorState) {
      this.elements.errorState.hidden = !isError;
    }

    if (this.elements.content) {
      this.elements.content.hidden = !isContent;
    }
  },

  readStoredSessionId(uid) {
    try {
      const stored = JSON.parse(
        window.localStorage.getItem(LOGIN_ACTIVITY_STORAGE_KEY) || "null",
      );

      if (
        stored?.uid === uid &&
        typeof stored?.sessionId === "string"
      ) {
        return stored.sessionId;
      }
    } catch (error) {
      console.warn("Stored login session could not be read.", error);
    }

    return "";
  },

  storeSessionId(uid, sessionId) {
    try {
      window.localStorage.setItem(
        LOGIN_ACTIVITY_STORAGE_KEY,
        JSON.stringify({ uid, sessionId }),
      );
    } catch (error) {
      console.warn("Login session could not be stored locally.", error);
    }
  },

  clearStoredSessionId() {
    try {
      window.localStorage.removeItem(LOGIN_ACTIVITY_STORAGE_KEY);
    } catch (error) {
      console.warn("Stored login session could not be removed.", error);
    }
  },

  async resolveCurrentSessionId(user) {
    const storedSessionId = this.readStoredSessionId(user.uid);
    const locallyKnownSessionId = String(
      storedSessionId || this.currentSessionId || "",
    );

    if (/^[A-Za-z0-9_-]{20,100}$/.test(locallyKnownSessionId)) {
      return locallyKnownSessionId;
    }

    const response = await syncSecuritySession(user);
    const sessionId = String(response?.sessionId || "");

    if (!sessionId) {
      throw new Error("LOGIN_SESSION_ID_MISSING");
    }

    this.storeSessionId(user.uid, sessionId);
    return sessionId;
  },

  resolveFreshCurrentSessionId(preferredSessionId = "") {
    const preferred = String(preferredSessionId || "");
    const exactSession = this.sessions.find(
      (session) => session.sessionId === preferred,
    );

    if (exactSession) {
      return exactSession.sessionId;
    }

    const installationId = getSecurityInstallationId();
    const installationSession = installationId
      ? this.sessions.find(
        (session) =>
          session.status !== "revoked" &&
          session.installationId === installationId,
      )
      : null;

    return installationSession?.sessionId || preferred;
  },

  async loadCurrentUserActivity(options = {}) {
    const user = auth.currentUser;

    if (!user) {
      this.currentUser = null;
      this.currentSessionId = "";
      this.sessions = [];
      this.setState("error");
      return;
    }

    const revision = ++this.requestRevision;
    const preserveContent = this.hasLoadedActivity;
    this.currentUser = user;
    this.isLoading = true;

    if (preserveContent) {
      this.root?.classList.add("is-refreshing");
      this.root?.setAttribute("aria-busy", "true");
    } else {
      this.setState("loading");
    }

    try {
      const currentSessionId = await this.resolveCurrentSessionId(user);
      const activity = await preloadLoginActivity(
        user,
        currentSessionId,
        {
          force: Boolean(options.force),
        },
      );

      if (revision !== this.requestRevision || !this.root) {
        return;
      }

      this.sessions = (Array.isArray(activity?.sessions)
        ? activity.sessions
        : [])
        .filter((session) => session.status !== "revoked");
      this.currentSessionId = this.resolveFreshCurrentSessionId(
        currentSessionId,
      );
      this.storeSessionId(user.uid, this.currentSessionId);

      this.renderAccountMode();
      this.renderSessions();
      this.setState("content");
      this.hasLoadedActivity = true;
      this.startRealtimeSessions();
    } catch (error) {
      if (revision !== this.requestRevision || !this.root) {
        return;
      }

      console.error("Login activity could not be loaded.", error);

      if (preserveContent) {
        this.showToast("login_activity_error_desc", true);
      } else {
        this.setState("error");
      }
    } finally {
      if (revision === this.requestRevision) {
        this.isLoading = false;
        this.root?.classList.remove("is-refreshing");

        if (preserveContent) {
          this.root?.setAttribute("aria-busy", "false");
        }
      }
    }
  },

  serializeRealtimeSession(documentSnapshot) {
    const data = documentSnapshot.data() || {};
    const serializeTimestamp = (value) =>
      value?.toDate?.().toISOString?.() || value || null;

    return {
      sessionId: documentSnapshot.id,
      browser: String(data.browser || "Unknown browser"),
      browserVersion: String(data.browserVersion || ""),
      operatingSystem: String(data.operatingSystem || "Unknown system"),
      operatingSystemVersion: String(data.operatingSystemVersion || ""),
      deviceType: ["desktop", "mobile", "tablet"].includes(data.deviceType)
        ? data.deviceType
        : "unknown",
      signInMethod: ["password", "anonymous", "custom"].includes(
        data.signInMethod,
      )
        ? data.signInMethod
        : "unknown",
      status: String(data.status || "active"),
      installationId: String(data.installationId || ""),
      signedInAt: serializeTimestamp(data.signedInAt),
      lastSeenAt: serializeTimestamp(data.lastSeenAt),
      revokedAt: serializeTimestamp(data.revokedAt),
    };
  },

  startRealtimeSessions() {
    this.realtimeUnsubscribe?.();
    this.realtimeUnsubscribe = null;
    this.hasRealtimeSnapshot = false;

    if (!this.currentUser?.uid) {
      return;
    }

    const sessionsQuery = query(
      collection(
        db,
        "user_login_activity",
        this.currentUser.uid,
        "login_session_entries",
      ),
      orderBy("signedInAt", "desc"),
      limit(30),
    );

    this.realtimeUnsubscribe = onSnapshot(
      sessionsQuery,
      (snapshot) => {
        if (!this.root || !this.currentUser?.uid) {
          return;
        }

        const previousActiveSessionIds = new Set(
          this.sessions
            .filter((session) => session.status !== "revoked")
            .map((session) => session.sessionId),
        );
        const sessions = snapshot.docs
          .map((documentSnapshot) =>
            this.serializeRealtimeSession(documentSnapshot),
          )
          .filter((session) => session.status !== "revoked");
        const nextActiveSessionIds = new Set(
          sessions.map((session) => session.sessionId),
        );
        const remoteSessionWasClosed = this.hasRealtimeSnapshot &&
          [...previousActiveSessionIds].some(
            (sessionId) =>
              sessionId !== this.currentSessionId &&
              !nextActiveSessionIds.has(sessionId),
          );

        this.sessions = sessions;
        const resolvedCurrentSessionId = this.resolveFreshCurrentSessionId(
          this.currentSessionId,
        );

        if (resolvedCurrentSessionId !== this.currentSessionId) {
          this.currentSessionId = resolvedCurrentSessionId;
          this.storeSessionId(
            this.currentUser.uid,
            resolvedCurrentSessionId,
          );
        }

        this.hasRealtimeSnapshot = true;
        updatePreloadedLoginActivity(this.currentUser.uid, {
          currentSessionId: this.currentSessionId,
          sessions,
        });
        this.renderSessions();

        if (remoteSessionWasClosed) {
          this.showToast("login_activity_revoke_session_success");
        }
      },
      (error) => {
        console.warn("Login activity realtime updates are unavailable.", error);
      },
    );
  },

  applyPreloadedActivity(activity) {
    if (!activity || !Array.isArray(activity.sessions) || !this.root) {
      return false;
    }

    const storedSessionId = this.readStoredSessionId(
      this.currentUser?.uid,
    );
    const preferredSessionId = String(
      storedSessionId || activity.currentSessionId || "",
    );
    const cachedSessions = activity.sessions.filter(
      (session) => session.status !== "revoked",
    );

    if (
      storedSessionId &&
      !cachedSessions.some(
        (session) => session.sessionId === storedSessionId,
      )
    ) {
      return false;
    }

    this.sessions = cachedSessions;
    this.currentSessionId = preferredSessionId;
    this.renderAccountMode();
    this.renderSessions();
    this.setState("content");
    this.hasLoadedActivity = true;
    return true;
  },

  renderAccountMode() {
    const isAnonymous = Boolean(this.currentUser?.isAnonymous);
    const hasPasswordProvider = this.currentUser?.providerData?.some(
      (provider) => provider.providerId === "password",
    );
    const canRevokeOtherSessions = !isAnonymous && hasPasswordProvider;

    if (this.elements.securitySection) {
      this.elements.securitySection.hidden = !canRevokeOtherSessions;
    }

    if (this.elements.guestNote) {
      this.elements.guestNote.hidden = !isAnonymous;
    }
  },

  renderSessions() {
    if (
      !this.elements.currentSession ||
      !this.elements.recentList ||
      !this.elements.sessionTemplate
    ) {
      return;
    }

    this.elements.currentSession.replaceChildren();
    this.elements.recentList.replaceChildren();

    const currentSession = this.sessions.find(
      (session) => session.sessionId === this.currentSessionId,
    );

    if (currentSession) {
      this.elements.currentSession.append(
        this.createSessionCard(currentSession, true),
      );
    } else {
      this.elements.currentSession.append(
        this.createUnavailableCurrentSession(),
      );
    }

    const recentSessions = this.sessions.filter(
      (session) =>
        session.sessionId !== this.currentSessionId &&
        session.status !== "revoked",
    );

    recentSessions.forEach((session) => {
      this.elements.recentList.append(
        this.createSessionCard(session, false),
      );
    });

    if (this.elements.emptyState) {
      this.elements.emptyState.hidden = recentSessions.length !== 0;
    }

    if (this.elements.recentCount) {
      const countKey = recentSessions.length === 1
        ? "login_activity_recent_count_single"
        : "login_activity_recent_count_multiple";

      this.elements.recentCount.textContent = this.formatTranslation(
        countKey,
        { count: recentSessions.length },
      );
    }

    const hasOtherActiveSession = recentSessions.length > 0;

    if (this.elements.openRevokeButton) {
      this.elements.openRevokeButton.disabled = !hasOtherActiveSession;
    }

    if (!hasOtherActiveSession) {
      this.setRevokeFormOpen(false);
    }
  },

  createUnavailableCurrentSession() {
    const card = document.createElement("article");
    card.className = "login-activity__session-card";

    const icon = document.createElement("span");
    icon.className = "login-activity__device-icon";
    icon.setAttribute("aria-hidden", "true");

    const iconElement = document.createElement("i");
    iconElement.className = "fa-solid fa-circle-question";
    icon.append(iconElement);

    const copy = document.createElement("div");
    copy.className = "login-activity__session-copy";

    const title = document.createElement("h4");
    title.className = "login-activity__session-title";
    title.textContent = this.getTranslation(
      "login_activity_current_unavailable_title",
    );

    const description = document.createElement("p");
    description.className = "login-activity__session-meta";
    description.textContent = this.getTranslation(
      "login_activity_current_unavailable_desc",
    );

    copy.append(title, description);
    card.append(icon, copy);
    return card;
  },

  createSessionCard(session, isCurrent) {
    const fragment = this.elements.sessionTemplate.content.cloneNode(true);
    const card = fragment.querySelector(".login-activity__session-card");
    const icon = fragment.querySelector(".login-activity__device-icon i");
    const title = fragment.querySelector(".login-activity__session-title");
    const badge = fragment.querySelector(".login-activity__session-badge");
    const meta = fragment.querySelector(".login-activity__session-meta");
    const time = fragment.querySelector(".login-activity__session-time");
    const revokeButton = fragment.querySelector(
      ".login-activity__session-revoke",
    );
    const revokeButtonLabel = revokeButton?.querySelector("span");

    const isRevoked = session.status === "revoked";
    card?.classList.toggle("is-revoked", isRevoked);

    if (card) {
      card.dataset.sessionId = session.sessionId;
    }

    if (icon) {
      icon.className = this.getDeviceIconClass(session.deviceType);
    }

    if (title) {
      title.textContent = this.formatDeviceTitle(session);
    }

    if (badge) {
      badge.textContent = this.getTranslation(
        isCurrent
          ? "login_activity_current_badge"
          : isRevoked
            ? "login_activity_revoked_badge"
            : "login_activity_recent_badge",
      );
    }

    if (meta) {
      meta.textContent = this.formatTranslation(
        "login_activity_session_meta",
        {
          device: this.getTranslation(
            `login_activity_device_${session.deviceType || "unknown"}`,
          ),
          method: this.getTranslation(
            `login_activity_method_${session.signInMethod || "unknown"}`,
          ),
        },
      );
    }

    if (time) {
      const timestamp = isRevoked && session.revokedAt
        ? session.revokedAt
        : session.signedInAt;
      const translationKey = isCurrent
        ? "login_activity_active_now"
        : isRevoked
          ? "login_activity_revoked_at"
          : "login_activity_signed_in_at";

      time.textContent = this.formatTranslation(translationKey, {
        date: this.formatDateTime(timestamp),
      });
    }

    if (revokeButton) {
      const deviceTitle = this.formatDeviceTitle(session);

      revokeButton.hidden = isCurrent || isRevoked;
      revokeButton.dataset.sessionId = session.sessionId;
      revokeButton.disabled = this.revokingSessionIds.has(session.sessionId);
      revokeButton.setAttribute(
        "aria-label",
        this.formatTranslation("login_activity_sign_out_session_aria", {
          device: deviceTitle,
        }),
      );
    }

    if (revokeButtonLabel) {
      revokeButtonLabel.textContent = this.getTranslation(
        "login_activity_sign_out_session_button",
      );
    }

    return fragment;
  },

  async handleSessionAction(event) {
    const button = event.target.closest("[data-session-action='revoke']");

    if (!button || this.isRevoking || this.revokingSessionIds.size > 0) {
      return;
    }

    const targetSessionId = String(button.dataset.sessionId || "");
    const user = auth.currentUser;

    if (
      !user?.uid ||
      user.uid !== this.currentUser?.uid ||
      !targetSessionId ||
      targetSessionId === this.currentSessionId
    ) {
      this.showToast("login_activity_revoke_session_error", true);
      return;
    }

    const previousSessions = this.sessions;
    this.revokingSessionIds.add(targetSessionId);
    this.sessions = this.sessions.filter(
      (session) => session.sessionId !== targetSessionId,
    );
    updatePreloadedLoginActivity(user.uid, {
      currentSessionId: this.currentSessionId,
      sessions: this.sessions,
    });
    this.renderSessions();

    try {
      await revokeLoginSession({
        currentSessionId: this.currentSessionId,
        targetSessionId,
        installationId: getSecurityInstallationId(),
        language:
          document.documentElement.lang ||
          navigator.language ||
          "en",
      });
      this.showToast("login_activity_revoke_session_success");
    } catch (error) {
      console.error("The selected login session could not be revoked.", error);
      this.sessions = previousSessions;
      updatePreloadedLoginActivity(user.uid, {
        currentSessionId: this.currentSessionId,
        sessions: this.sessions,
      });
      this.showToast("login_activity_revoke_session_error", true);
      this.renderSessions();
    } finally {
      this.revokingSessionIds.delete(targetSessionId);
    }
  },

  formatDeviceTitle(session) {
    const browser = String(
      session.browser ||
        this.getTranslation("login_activity_unknown_browser"),
    );
    const operatingSystem = String(
      session.operatingSystem ||
        this.getTranslation("login_activity_unknown_system"),
    );

    return `${browser} · ${operatingSystem}`;
  },

  getDeviceIconClass(deviceType) {
    const iconClasses = {
      desktop: "fa-solid fa-desktop",
      mobile: "fa-solid fa-mobile-screen-button",
      tablet: "fa-solid fa-tablet-screen-button",
      unknown: "fa-solid fa-circle-question",
    };

    return iconClasses[deviceType] || iconClasses.unknown;
  },

  formatDateTime(value) {
    const date = new Date(value || "");

    if (Number.isNaN(date.getTime())) {
      return this.getTranslation("login_activity_unknown_date");
    }

    const language =
      document.documentElement.lang ||
      navigator.language ||
      "en";

    return new Intl.DateTimeFormat(language, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  },

  setRevokeFormOpen(isOpen) {
    if (!this.elements.revokeForm) {
      return;
    }

    this.elements.revokeForm.hidden = !isOpen;
    this.elements.openRevokeButton?.setAttribute(
      "aria-expanded",
      String(isOpen),
    );

    if (isOpen) {
      window.requestAnimationFrame(() => {
        this.elements.passwordInput?.focus();
      });
      return;
    }

    if (this.elements.passwordInput) {
      this.elements.passwordInput.value = "";
      this.elements.passwordInput.type = "password";
    }

    this.clearFormError();
    this.updatePasswordToggle();
  },

  togglePasswordVisibility() {
    if (!this.elements.passwordInput) {
      return;
    }

    this.elements.passwordInput.type =
      this.elements.passwordInput.type === "password" ? "text" : "password";

    this.updatePasswordToggle();
    this.elements.passwordInput.focus();
  },

  updatePasswordToggle() {
    if (!this.elements.passwordInput || !this.elements.passwordToggle) {
      return;
    }

    const isVisible = this.elements.passwordInput.type === "text";
    const icon = this.elements.passwordToggle.querySelector("i");

    this.elements.passwordToggle.setAttribute(
      "aria-label",
      this.getTranslation(
        isVisible
          ? "login_activity_hide_password"
          : "login_activity_show_password",
      ),
    );

    if (icon) {
      icon.className = isVisible
        ? "fa-solid fa-eye-slash"
        : "fa-solid fa-eye";
    }
  },

  setFormError(key) {
    if (!this.elements.formError) {
      return;
    }

    this.elements.formError.textContent = this.getTranslation(key);
    this.elements.formError.hidden = false;
  },

  clearFormError() {
    if (!this.elements.formError) {
      return;
    }

    this.elements.formError.textContent = "";
    this.elements.formError.hidden = true;
  },

  setRevoking(isRevoking) {
    this.isRevoking = isRevoking;

    if (this.elements.passwordInput) {
      this.elements.passwordInput.disabled = isRevoking;
    }

    if (this.elements.cancelRevokeButton) {
      this.elements.cancelRevokeButton.disabled = isRevoking;
    }

    if (this.elements.confirmRevokeButton) {
      this.elements.confirmRevokeButton.disabled = isRevoking;
      this.elements.confirmRevokeButton.classList.toggle(
        "is-loading",
        isRevoking,
      );
    }
  },

  async handleRevokeOtherSessions() {
    if (this.isRevoking) {
      return;
    }

    const user = auth.currentUser;
    const password = this.elements.passwordInput?.value || "";

    if (!user || user.uid !== this.currentUser?.uid || !user.email) {
      this.setFormError("login_activity_error_auth_required");
      return;
    }

    if (!password) {
      this.setFormError("login_activity_error_password_required");
      this.elements.passwordInput?.focus();
      return;
    }

    this.clearFormError();
    this.setRevoking(true);

    try {
      const originalUid = user.uid;
      const protectedSessionId = String(
        this.currentSessionId || this.readStoredSessionId(originalUid) || "",
      );
      const installationId = getSecurityInstallationId();

      if (!protectedSessionId || !installationId) {
        throw new Error("LOGIN_ACTIVITY_CURRENT_SESSION_MISSING");
      }

      this.currentSessionId = protectedSessionId;
      this.storeSessionId(originalUid, protectedSessionId);

      const credential = EmailAuthProvider.credential(user.email, password);

      await reauthenticateWithCredential(user, credential);
      await user.getIdToken(true);

      const response = await revokeOtherLoginSessions({
        currentSessionId: protectedSessionId,
        installationId,
        language:
          document.documentElement.lang ||
          navigator.language ||
          "en",
      });
      const returnedUid = String(response.data?.uid || "");

      if (returnedUid !== originalUid) {
        throw new Error("LOGIN_ACTIVITY_UID_MISMATCH");
      }

      const revokedSessionIds = new Set(
        Array.isArray(response.data?.revokedSessionIds)
          ? response.data.revokedSessionIds
          : [],
      );

      this.sessions = this.sessions.filter(
        (session) =>
          session.sessionId === protectedSessionId ||
          !revokedSessionIds.has(session.sessionId),
      );
      updatePreloadedLoginActivity(originalUid, {
        currentSessionId: protectedSessionId,
        sessions: this.sessions,
      });
      this.renderSessions();

      if (this.elements.passwordInput) {
        this.elements.passwordInput.value = "";
      }

      this.setRevokeFormOpen(false);
      this.showToast("login_activity_revoke_success");
    } catch (error) {
      console.error("Other login sessions could not be revoked.", error);
      this.setFormError(this.getRevokeErrorKey(error));
    } finally {
      this.setRevoking(false);
    }
  },

  getRevokeErrorKey(error) {
    const code = String(error?.code || "");
    const message = String(error?.message || "");

    if (
      code.includes("wrong-password") ||
      code.includes("invalid-credential")
    ) {
      return "login_activity_error_wrong_password";
    }

    if (
      code.includes("too-many-requests") ||
      code.includes("resource-exhausted")
    ) {
      return "login_activity_error_too_many_requests";
    }

    if (
      code.includes("network-request-failed") ||
      code.includes("unavailable")
    ) {
      return "login_activity_error_network";
    }

    if (
      code.includes("failed-precondition") ||
      message.includes("Recent authentication")
    ) {
      return "login_activity_error_recent_login";
    }

    if (message.includes("UID_MISMATCH")) {
      return "login_activity_error_uid_mismatch";
    }

    return "login_activity_error_revoke_generic";
  },

  showToast(key, isError = false) {
    if (!this.elements.toast || !this.elements.toastMessage) {
      return;
    }

    window.clearTimeout(this.toastTimer);

    const icon = this.elements.toast.querySelector("i");
    this.elements.toastMessage.textContent = this.getTranslation(key);
    this.elements.toast.classList.toggle("is-error", isError);

    if (icon) {
      icon.className = isError
        ? "fa-solid fa-circle-exclamation"
        : "fa-solid fa-circle-check";
    }

    this.elements.toast.hidden = false;

    this.toastTimer = window.setTimeout(() => {
      if (this.elements.toast) {
        this.elements.toast.hidden = true;
      }
    }, LOGIN_ACTIVITY_TOAST_DURATION_MS);
  },

  handleAuthState(user) {
    if (!user) {
      this.realtimeUnsubscribe?.();
      this.realtimeUnsubscribe = null;
      this.currentUser = null;
      this.currentSessionId = "";
      this.sessions = [];
      this.setState("error");
      return;
    }

    if (this.currentUser?.uid === user.uid && this.isLoading) {
      return;
    }

    this.currentUser = user;
    this.applyPreloadedActivity(readPreloadedLoginActivity(user.uid));
    void this.loadCurrentUserActivity();
  },

  async init() {
    this.root = document.getElementById("login-activity");

    if (!this.root) {
      return;
    }

    this.cacheElements();
    this.bindEvents();
    this.translatePage();

    if (auth.currentUser) {
      this.currentUser = auth.currentUser;
      const restored = this.applyPreloadedActivity(
        readPreloadedLoginActivity(auth.currentUser.uid),
      );

      if (!restored) {
        this.setState("loading");
      }
    } else {
      this.setState("loading");
    }

    this.authUnsubscribe?.();
    this.realtimeUnsubscribe?.();
    this.authUnsubscribe = onAuthStateChanged(auth, (user) => {
      this.handleAuthState(user);
    });
  },

  destroy() {
    this.requestRevision += 1;
    this.setInfoOpen(false);
    this.eventController?.abort();
    this.authUnsubscribe?.();
    window.clearTimeout(this.toastTimer);

    this.eventController = null;
    this.authUnsubscribe = null;
    this.realtimeUnsubscribe = null;
    this.hasRealtimeSnapshot = false;
    this.toastTimer = null;
    this.currentUser = null;
    this.currentSessionId = "";
    this.sessions = [];
    this.elements = {};
    this.root = null;
    this.isLoading = false;
    this.hasLoadedActivity = false;
    this.isRevoking = false;
    this.revokingSessionIds.clear();
  },
};

window.initLoginActivity = () => LoginActivityPage.init();
window.destroyLoginActivity = () => LoginActivityPage.destroy();
