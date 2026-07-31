import {
  app,
  auth,
} from "../../../login/firebase-config.js";

import {
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signInWithCustomToken,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

import {
  getFunctions,
  httpsCallable,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";

const LOGIN_ACTIVITY_REGION = "us-central1";
const LOGIN_ACTIVITY_STORAGE_KEY =
  "vibelink_login_activity_session";
const LOGIN_ACTIVITY_TOAST_DURATION_MS = 4400;
const LOGIN_ACTIVITY_SESSION_CLAIM =
  "vibelinkSessionId";

const functions = getFunctions(
  app,
  LOGIN_ACTIVITY_REGION,
);

const ensureLoginActivitySession = httpsCallable(
  functions,
  "ensureLoginActivitySession",
);

const getLoginActivity = httpsCallable(
  functions,
  "getLoginActivity",
);

const revokeOtherLoginSessions = httpsCallable(
  functions,
  "revokeOtherLoginSessions",
);

const LoginActivityPage = {
  root: null,
  currentUser: null,
  currentSessionId: "",
  sessions: [],
  elements: {},
  eventController: null,
  authUnsubscribe: null,
  toastTimer: null,
  requestRevision: 0,
  isLoading: false,
  isRevoking: false,
  isReplacingSession: false,

  getTranslation(key, fallback = "") {
    const translated =
      window.LanguageProvider?.getText?.(key);

    if (
      translated &&
      translated !== key
    ) {
      return translated;
    }

    return fallback || key;
  },

  formatTranslation(
    key,
    replacements = {},
  ) {
    let text = this.getTranslation(key);

    Object
      .entries(replacements)
      .forEach(([name, value]) => {
        text = text.replaceAll(
          `{${name}}`,
          String(value),
        );
      });

    return text;
  },

  translatePage() {
    window.LanguageProvider?.translatePage?.();

    if (!this.root) {
      return;
    }

    this.root
      .querySelectorAll("[data-i18n]")
      .forEach((element) => {
        const fallback =
          element.dataset.i18nFallback ||
          element.textContent.trim();

        if (fallback) {
          element.dataset.i18nFallback =
            fallback;
        }

        element.textContent =
          this.getTranslation(
            element.dataset.i18n,
            fallback,
          );
      });

    this.root
      .querySelectorAll(
        "[data-i18n-aria-label]",
      )
      .forEach((element) => {
        element.setAttribute(
          "aria-label",
          this.getTranslation(
            element.dataset.i18nAriaLabel,
          ),
        );
      });

    this.root
      .querySelectorAll(
        "[data-i18n-placeholder]",
      )
      .forEach((element) => {
        element.setAttribute(
          "placeholder",
          this.getTranslation(
            element.dataset.i18nPlaceholder,
          ),
        );
      });

    this.updatePasswordToggle();

    if (
      this.sessions.length > 0 &&
      this.currentSessionId
    ) {
      this.renderSessions();
    }
  },

  cacheElements() {
    this.elements = {
      infoWrapper:
        this.root.querySelector(
          ".login-activity__info-wrapper",
        ),

      infoButton:
        this.root.querySelector(
          "#login-activity-info-button",
        ),

      loading:
        this.root.querySelector(
          "#login-activity-loading",
        ),

      errorState:
        this.root.querySelector(
          "#login-activity-error-state",
        ),

      retryButton:
        this.root.querySelector(
          "#login-activity-retry",
        ),

      content:
        this.root.querySelector(
          "#login-activity-content",
        ),

      currentSession:
        this.root.querySelector(
          "#login-activity-current-session",
        ),

      recentList:
        this.root.querySelector(
          "#login-activity-recent-list",
        ),

      recentCount:
        this.root.querySelector(
          "#login-activity-recent-count",
        ),

      emptyState:
        this.root.querySelector(
          "#login-activity-empty-state",
        ),

      securitySection:
        this.root.querySelector(
          "#login-activity-security-section",
        ),

      openRevokeButton:
        this.root.querySelector(
          "#login-activity-open-revoke",
        ),

      revokeForm:
        this.root.querySelector(
          "#login-activity-revoke-form",
        ),

      passwordInput:
        this.root.querySelector(
          "#login-activity-password",
        ),

      passwordToggle:
        this.root.querySelector(
          "#login-activity-password-toggle",
        ),

      formError:
        this.root.querySelector(
          "#login-activity-form-error",
        ),

      cancelRevokeButton:
        this.root.querySelector(
          "#login-activity-cancel-revoke",
        ),

      confirmRevokeButton:
        this.root.querySelector(
          "#login-activity-confirm-revoke",
        ),

      guestNote:
        this.root.querySelector(
          "#login-activity-guest-note",
        ),

      toast:
        this.root.querySelector(
          "#login-activity-toast",
        ),

      toastMessage:
        this.root.querySelector(
          "#login-activity-toast-message",
        ),

      sessionTemplate:
        this.root.querySelector(
          "#login-activity-session-template",
        ),
    };
  },

  bindEvents() {
    this.eventController?.abort();

    this.eventController =
      new AbortController();

    const {
      signal,
    } = this.eventController;

    this.elements.infoButton
      ?.addEventListener(
        "click",
        () => {
          this.setInfoOpen(true);
        },
        {
          signal,
        },
      );

    this.elements.infoWrapper
      ?.addEventListener(
        "focusin",
        () => {
          this.setInfoOpen(true);
        },
        {
          signal,
        },
      );

    this.elements.infoWrapper
      ?.addEventListener(
        "focusout",
        (event) => {
          if (
            this.elements.infoWrapper
              ?.contains(
                event.relatedTarget,
              )
          ) {
            return;
          }

          this.setInfoOpen(false);
        },
        {
          signal,
        },
      );

    this.elements.retryButton
      ?.addEventListener(
        "click",
        () => {
          void this.loadCurrentUserActivity();
        },
        {
          signal,
        },
      );

    this.elements.openRevokeButton
      ?.addEventListener(
        "click",
        () => {
          this.setRevokeFormOpen(true);
        },
        {
          signal,
        },
      );

    this.elements.cancelRevokeButton
      ?.addEventListener(
        "click",
        () => {
          this.setRevokeFormOpen(false);
        },
        {
          signal,
        },
      );

    this.elements.passwordToggle
      ?.addEventListener(
        "click",
        () => {
          this.togglePasswordVisibility();
        },
        {
          signal,
        },
      );

    this.elements.revokeForm
      ?.addEventListener(
        "submit",
        (event) => {
          event.preventDefault();

          void this
            .handleRevokeOtherSessions();
        },
        {
          signal,
        },
      );

    this.elements.passwordInput
      ?.addEventListener(
        "input",
        () => {
          this.clearFormError();
        },
        {
          signal,
        },
      );

    document.addEventListener(
      "click",
      (event) => {
        if (
          this.elements.infoWrapper &&
          !this.elements.infoWrapper
            .contains(event.target)
        ) {
          this.setInfoOpen(false);
        }
      },
      {
        signal,
      },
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
      {
        signal,
      },
    );

    window.addEventListener(
      "vibelink:language-changed",
      () => {
        this.translatePage();
      },
      {
        signal,
      },
    );
  },

  setInfoOpen(isOpen) {
    this.elements.infoWrapper
      ?.classList
      .toggle(
        "is-open",
        isOpen,
      );

    this.elements.infoButton
      ?.setAttribute(
        "aria-expanded",
        String(isOpen),
      );
  },

  setState(state) {
    const isLoading =
      state === "loading";

    const isError =
      state === "error";

    const isContent =
      state === "content";

    this.root
      ?.classList
      .toggle(
        "is-loading",
        isLoading,
      );

    this.root
      ?.setAttribute(
        "aria-busy",
        String(isLoading),
      );

    if (this.elements.loading) {
      this.elements.loading.hidden =
        !isLoading;
    }

    if (this.elements.errorState) {
      this.elements.errorState.hidden =
        !isError;
    }

    if (this.elements.content) {
      this.elements.content.hidden =
        !isContent;
    }
  },

  readStoredSessionId(uid) {
    try {
      const stored = JSON.parse(
        window.localStorage.getItem(
          LOGIN_ACTIVITY_STORAGE_KEY,
        ) || "null",
      );

      if (
        stored?.uid === uid &&
        typeof stored?.sessionId ===
          "string"
      ) {
        return stored.sessionId;
      }
    } catch (error) {
      console.warn(
        "Stored login session could not be read.",
        error,
      );
    }

    return "";
  },

  storeSessionId(
    uid,
    sessionId,
  ) {
    try {
      window.localStorage.setItem(
        LOGIN_ACTIVITY_STORAGE_KEY,
        JSON.stringify({
          uid,
          sessionId,
        }),
      );
    } catch (error) {
      console.warn(
        "Login session could not be stored locally.",
        error,
      );
    }
  },

  clearStoredSessionId() {
    try {
      window.localStorage.removeItem(
        LOGIN_ACTIVITY_STORAGE_KEY,
      );
    } catch (error) {
      console.warn(
        "Stored login session could not be removed.",
        error,
      );
    }
  },

  async resolveCurrentSessionId(user) {
    let claimSessionId = "";

    try {
      const tokenResult =
        await user.getIdTokenResult();

      claimSessionId = String(
        tokenResult.claims?.[
          LOGIN_ACTIVITY_SESSION_CLAIM
        ] || "",
      );
    } catch (error) {
      console.warn(
        "Login session claim could not be read.",
        error,
      );
    }

    const storedSessionId =
      this.readStoredSessionId(
        user.uid,
      );

    const response =
      await ensureLoginActivitySession({
        storedSessionId:
          claimSessionId ||
          storedSessionId,
      });

    const sessionId = String(
      response.data?.sessionId || "",
    );

    if (!sessionId) {
      throw new Error(
        "LOGIN_SESSION_ID_MISSING",
      );
    }

    this.storeSessionId(
      user.uid,
      sessionId,
    );

    return sessionId;
  },

  async loadCurrentUserActivity() {
    const user = auth.currentUser;

    if (!user) {
      this.currentUser = null;
      this.currentSessionId = "";
      this.sessions = [];

      this.setState("error");

      return;
    }

    const revision =
      ++this.requestRevision;

    this.currentUser = user;
    this.isLoading = true;

    this.setState("loading");

    try {
      const currentSessionId =
        await this
          .resolveCurrentSessionId(user);

      const response =
        await getLoginActivity();

      if (
        revision !==
          this.requestRevision ||
        !this.root
      ) {
        return;
      }

      this.currentSessionId =
        currentSessionId;

      this.sessions =
        Array.isArray(
          response.data?.sessions,
        )
          ? response.data.sessions
          : [];

      this.renderAccountMode();
      this.renderSessions();
      this.setState("content");
    } catch (error) {
      if (
        revision !==
          this.requestRevision ||
        !this.root
      ) {
        return;
      }

      console.error(
        "Login activity could not be loaded.",
        error,
      );

      this.setState("error");
    } finally {
      if (
        revision ===
        this.requestRevision
      ) {
        this.isLoading = false;
      }
    }
  },

  renderAccountMode() {
    const isAnonymous =
      Boolean(
        this.currentUser?.isAnonymous,
      );

    const hasPasswordProvider =
      this.currentUser
        ?.providerData
        ?.some(
          (provider) =>
            provider.providerId ===
            "password",
        );

    const canRevokeOtherSessions =
      !isAnonymous &&
      hasPasswordProvider;

    if (
      this.elements.securitySection
    ) {
      this.elements
        .securitySection
        .hidden =
          !canRevokeOtherSessions;
    }

    if (this.elements.guestNote) {
      this.elements.guestNote.hidden =
        !isAnonymous;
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

    this.elements
      .currentSession
      .replaceChildren();

    this.elements
      .recentList
      .replaceChildren();

    const currentSession =
      this.sessions.find(
        (session) =>
          session.sessionId ===
          this.currentSessionId,
      );

    if (currentSession) {
      this.elements
        .currentSession
        .append(
          this.createSessionCard(
            currentSession,
            true,
          ),
        );
    } else {
      this.elements
        .currentSession
        .append(
          this
            .createUnavailableCurrentSession(),
        );
    }

    const recentSessions =
      this.sessions.filter(
        (session) =>
          session.sessionId !==
          this.currentSessionId,
      );

    recentSessions.forEach(
      (session) => {
        this.elements
          .recentList
          .append(
            this.createSessionCard(
              session,
              false,
            ),
          );
      },
    );

    if (this.elements.emptyState) {
      this.elements.emptyState.hidden =
        recentSessions.length !== 0;
    }

    if (this.elements.recentCount) {
      const countKey =
        recentSessions.length === 1
          ? "login_activity_recent_count_single"
          : "login_activity_recent_count_multiple";

      this.elements
        .recentCount
        .textContent =
          this.formatTranslation(
            countKey,
            {
              count:
                recentSessions.length,
            },
          );
    }

    const hasOtherActiveSession =
      recentSessions.some(
        (session) =>
          session.status !==
          "revoked",
      );

    if (
      this.elements.openRevokeButton
    ) {
      this.elements
        .openRevokeButton
        .disabled =
          !hasOtherActiveSession;
    }

    if (!hasOtherActiveSession) {
      this.setRevokeFormOpen(false);
    }
  },

  createUnavailableCurrentSession() {
    const card =
      document.createElement(
        "article",
      );

    card.className =
      "login-activity__session-card";

    const icon =
      document.createElement(
        "span",
      );

    icon.className =
      "login-activity__device-icon";

    icon.setAttribute(
      "aria-hidden",
      "true",
    );

    const iconElement =
      document.createElement("i");

    iconElement.className =
      "fa-solid fa-circle-question";

    icon.append(iconElement);

    const copy =
      document.createElement("div");

    copy.className =
      "login-activity__session-copy";

    const title =
      document.createElement("h4");

    title.className =
      "login-activity__session-title";

    title.textContent =
      this.getTranslation(
        "login_activity_current_unavailable_title",
      );

    const description =
      document.createElement("p");

    description.className =
      "login-activity__session-meta";

    description.textContent =
      this.getTranslation(
        "login_activity_current_unavailable_desc",
      );

    copy.append(
      title,
      description,
    );

    card.append(
      icon,
      copy,
    );

    return card;
  },

  createSessionCard(
    session,
    isCurrent,
  ) {
    const fragment =
      this.elements
        .sessionTemplate
        .content
        .cloneNode(true);

    const card =
      fragment.querySelector(
        ".login-activity__session-card",
      );

    const icon =
      fragment.querySelector(
        ".login-activity__device-icon i",
      );

    const title =
      fragment.querySelector(
        ".login-activity__session-title",
      );

    const badge =
      fragment.querySelector(
        ".login-activity__session-badge",
      );

    const meta =
      fragment.querySelector(
        ".login-activity__session-meta",
      );

    const time =
      fragment.querySelector(
        ".login-activity__session-time",
      );

    const isRevoked =
      session.status === "revoked";

    card?.classList.toggle(
      "is-revoked",
      isRevoked,
    );

    if (icon) {
      icon.className =
        this.getDeviceIconClass(
          session.deviceType,
        );
    }

    if (title) {
      title.textContent =
        this.formatDeviceTitle(
          session,
        );
    }

    if (badge) {
      badge.textContent =
        this.getTranslation(
          isCurrent
            ? "login_activity_current_badge"
            : isRevoked
              ? "login_activity_revoked_badge"
              : "login_activity_recent_badge",
        );
    }

    if (meta) {
      meta.textContent =
        this.formatTranslation(
          "login_activity_session_meta",
          {
            device:
              this.getTranslation(
                `login_activity_device_${
                  session.deviceType ||
                  "unknown"
                }`,
              ),

            method:
              this.getTranslation(
                `login_activity_method_${
                  session.signInMethod ||
                  "unknown"
                }`,
              ),
          },
        );
    }

    if (time) {
      const timestamp =
        isRevoked &&
        session.revokedAt
          ? session.revokedAt
          : session.signedInAt;

      const translationKey =
        isCurrent
          ? "login_activity_active_now"
          : isRevoked
            ? "login_activity_revoked_at"
            : "login_activity_signed_in_at";

      time.textContent =
        this.formatTranslation(
          translationKey,
          {
            date:
              this.formatDateTime(
                timestamp,
              ),
          },
        );
    }

    return fragment;
  },

  formatDeviceTitle(session) {
    const browser = String(
      session.browser ||
      this.getTranslation(
        "login_activity_unknown_browser",
      ),
    );

    const operatingSystem = String(
      session.operatingSystem ||
      this.getTranslation(
        "login_activity_unknown_system",
      ),
    );

    return (
      `${browser} · ` +
      operatingSystem
    );
  },

  getDeviceIconClass(
    deviceType,
  ) {
    const iconClasses = {
      desktop:
        "fa-solid fa-desktop",

      mobile:
        "fa-solid fa-mobile-screen-button",

      tablet:
        "fa-solid fa-tablet-screen-button",

      unknown:
        "fa-solid fa-circle-question",
    };

    return (
      iconClasses[deviceType] ||
      iconClasses.unknown
    );
  },

  formatDateTime(value) {
    const date =
      new Date(value || "");

    if (
      Number.isNaN(
        date.getTime(),
      )
    ) {
      return this.getTranslation(
        "login_activity_unknown_date",
      );
    }

    const language =
      document.documentElement.lang ||
      navigator.language ||
      "en";

    return new Intl.DateTimeFormat(
      language,
      {
        dateStyle: "medium",
        timeStyle: "short",
      },
    ).format(date);
  },

  setRevokeFormOpen(isOpen) {
    if (!this.elements.revokeForm) {
      return;
    }

    this.elements
      .revokeForm
      .hidden =
        !isOpen;

    this.elements
      .openRevokeButton
      ?.setAttribute(
        "aria-expanded",
        String(isOpen),
      );

    if (isOpen) {
      window.requestAnimationFrame(
        () => {
          this.elements
            .passwordInput
            ?.focus();
        },
      );

      return;
    }

    if (
      this.elements.passwordInput
    ) {
      this.elements
        .passwordInput
        .value = "";

      this.elements
        .passwordInput
        .type = "password";
    }

    this.clearFormError();
    this.updatePasswordToggle();
  },

  togglePasswordVisibility() {
    if (
      !this.elements.passwordInput
    ) {
      return;
    }

    this.elements
      .passwordInput
      .type =
        this.elements
          .passwordInput
          .type === "password"
          ? "text"
          : "password";

    this.updatePasswordToggle();

    this.elements
      .passwordInput
      .focus();
  },

  updatePasswordToggle() {
    if (
      !this.elements.passwordInput ||
      !this.elements.passwordToggle
    ) {
      return;
    }

    const isVisible =
      this.elements
        .passwordInput
        .type === "text";

    const icon =
      this.elements
        .passwordToggle
        .querySelector("i");

    this.elements
      .passwordToggle
      .setAttribute(
        "aria-label",
        this.getTranslation(
          isVisible
            ? "login_activity_hide_password"
            : "login_activity_show_password",
        ),
      );

    if (icon) {
      icon.className =
        isVisible
          ? "fa-solid fa-eye-slash"
          : "fa-solid fa-eye";
    }
  },

  setFormError(key) {
    if (!this.elements.formError) {
      return;
    }

    this.elements
      .formError
      .textContent =
        this.getTranslation(key);

    this.elements
      .formError
      .hidden = false;
  },

  clearFormError() {
    if (!this.elements.formError) {
      return;
    }

    this.elements
      .formError
      .textContent = "";

    this.elements
      .formError
      .hidden = true;
  },

  setRevoking(isRevoking) {
    this.isRevoking =
      isRevoking;

    if (
      this.elements.passwordInput
    ) {
      this.elements
        .passwordInput
        .disabled =
          isRevoking;
    }

    if (
      this.elements
        .cancelRevokeButton
    ) {
      this.elements
        .cancelRevokeButton
        .disabled =
          isRevoking;
    }

    if (
      this.elements
        .confirmRevokeButton
    ) {
      this.elements
        .confirmRevokeButton
        .disabled =
          isRevoking;

      this.elements
        .confirmRevokeButton
        .classList
        .toggle(
          "is-loading",
          isRevoking,
        );
    }
  },

  async handleRevokeOtherSessions() {
    if (this.isRevoking) {
      return;
    }

    const user =
      auth.currentUser;

    const password =
      this.elements
        .passwordInput
        ?.value || "";

    if (
      !user ||
      user.uid !==
        this.currentUser?.uid ||
      !user.email
    ) {
      this.setFormError(
        "login_activity_error_auth_required",
      );

      return;
    }

    if (!password) {
      this.setFormError(
        "login_activity_error_password_required",
      );

      this.elements
        .passwordInput
        ?.focus();

      return;
    }

    this.clearFormError();
    this.setRevoking(true);

    try {
      const originalUid =
        user.uid;

      const credential =
        EmailAuthProvider
          .credential(
            user.email,
            password,
          );

      await reauthenticateWithCredential(
        user,
        credential,
      );

      await user.getIdToken(true);

      const response =
        await revokeOtherLoginSessions({
          currentSessionId:
            this.currentSessionId,
        });

      const customToken =
        String(
          response.data
            ?.customToken || "",
        );

      const returnedUid =
        String(
          response.data
            ?.uid || "",
        );

      if (
        !customToken ||
        returnedUid !==
          originalUid
      ) {
        throw new Error(
          "LOGIN_ACTIVITY_INVALID_RESTORE_TOKEN",
        );
      }

      this.isReplacingSession =
        true;

      const signInResult =
        await signInWithCustomToken(
          auth,
          customToken,
        );

      if (
        signInResult.user.uid !==
        originalUid
      ) {
        await signOut(auth);

        this.clearStoredSessionId();

        throw new Error(
          "LOGIN_ACTIVITY_UID_MISMATCH",
        );
      }

      this.currentUser =
        signInResult.user;

      this.currentSessionId =
        String(
          response.data
            ?.currentSessionId ||
          this.currentSessionId,
        );

      this.storeSessionId(
        originalUid,
        this.currentSessionId,
      );

      if (
        this.elements.passwordInput
      ) {
        this.elements
          .passwordInput
          .value = "";
      }

      this.setRevokeFormOpen(
        false,
      );

      this.showToast(
        "login_activity_revoke_success",
      );

      await this
        .loadCurrentUserActivity();
    } catch (error) {
      console.error(
        "Other login sessions could not be revoked.",
        error,
      );

      this.setFormError(
        this.getRevokeErrorKey(
          error,
        ),
      );
    } finally {
      this.isReplacingSession =
        false;

      this.setRevoking(false);
    }
  },

  getRevokeErrorKey(error) {
    const code =
      String(error?.code || "");

    const message =
      String(
        error?.message || "",
      );

    if (
      code.includes(
        "wrong-password",
      ) ||
      code.includes(
        "invalid-credential",
      )
    ) {
      return (
        "login_activity_" +
        "error_wrong_password"
      );
    }

    if (
      code.includes(
        "too-many-requests",
      ) ||
      code.includes(
        "resource-exhausted",
      )
    ) {
      return (
        "login_activity_" +
        "error_too_many_requests"
      );
    }

    if (
      code.includes(
        "network-request-failed",
      ) ||
      code.includes(
        "unavailable",
      )
    ) {
      return (
        "login_activity_" +
        "error_network"
      );
    }

    if (
      code.includes(
        "failed-precondition",
      ) ||
      message.includes(
        "Recent authentication",
      )
    ) {
      return (
        "login_activity_" +
        "error_recent_login"
      );
    }

    if (
      message.includes(
        "UID_MISMATCH",
      )
    ) {
      return (
        "login_activity_" +
        "error_uid_mismatch"
      );
    }

    return (
      "login_activity_" +
      "error_revoke_generic"
    );
  },

  showToast(
    key,
    isError = false,
  ) {
    if (
      !this.elements.toast ||
      !this.elements.toastMessage
    ) {
      return;
    }

    window.clearTimeout(
      this.toastTimer,
    );

    const icon =
      this.elements
        .toast
        .querySelector("i");

    this.elements
      .toastMessage
      .textContent =
        this.getTranslation(key);

    this.elements
      .toast
      .classList
      .toggle(
        "is-error",
        isError,
      );

    if (icon) {
      icon.className =
        isError
          ? "fa-solid fa-circle-exclamation"
          : "fa-solid fa-circle-check";
    }

    this.elements.toast.hidden =
      false;

    this.toastTimer =
      window.setTimeout(
        () => {
          if (
            this.elements.toast
          ) {
            this.elements
              .toast
              .hidden = true;
          }
        },
        LOGIN_ACTIVITY_TOAST_DURATION_MS,
      );
  },

  handleAuthState(user) {
    if (
      this.isReplacingSession
    ) {
      this.currentUser = user;
      return;
    }

    if (!user) {
      this.currentUser = null;
      this.currentSessionId = "";
      this.sessions = [];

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

    this.currentUser = user;

    void this
      .loadCurrentUserActivity();
  },

  async init() {
    this.root =
      document.getElementById(
        "login-activity",
      );

    if (!this.root) {
      return;
    }

    this.cacheElements();
    this.bindEvents();
    this.translatePage();
    this.setState("loading");

    this.authUnsubscribe?.();

    this.authUnsubscribe =
      onAuthStateChanged(
        auth,
        (user) => {
          this.handleAuthState(
            user,
          );
        },
      );
  },

  destroy() {
    this.requestRevision += 1;

    this.setInfoOpen(false);
    this.eventController?.abort();
    this.authUnsubscribe?.();

    window.clearTimeout(
      this.toastTimer,
    );

    this.eventController = null;
    this.authUnsubscribe = null;
    this.toastTimer = null;
    this.currentUser = null;
    this.currentSessionId = "";
    this.sessions = [];
    this.elements = {};
    this.root = null;
    this.isLoading = false;
    this.isRevoking = false;
    this.isReplacingSession = false;
  },
};

window.initLoginActivity =
  () => LoginActivityPage.init();

window.destroyLoginActivity =
  () => LoginActivityPage.destroy();
