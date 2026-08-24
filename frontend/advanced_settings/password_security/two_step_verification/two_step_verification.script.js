import {
  app,
  auth,
  db,
} from "../../../login/firebase-config.js";

import {
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

import {
  getFunctions,
  httpsCallable,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";

import {
  doc,
  onSnapshot,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

import {
  getSecurityInstallationId,
  getStoredSecuritySessionContext,
  preloadTwoStepVerification,
  readPreloadedTwoStepVerification,
  setSecuritySessionReplacementInProgress,
  syncSecuritySession,
  updatePreloadedTwoStepVerification,
} from "../../../security_alerts.bootstrap.js";

import {
  beginPhoneEnrollment,
  beginResolverPhoneChallenge,
  beginTotpEnrollment,
  createInvisibleRecaptcha,
  createMultiFactorResolver,
  finishPhoneEnrollment,
  finishTotpEnrollment,
  getLocalFactorOverview,
  getResolverFactors,
  isMultiFactorRequiredError,
  reauthenticateWithPassword,
  refreshCurrentUser,
  removeEnrolledFactor,
  renderQrCode,
  resolvePhoneChallenge,
  resolveTotpChallenge,
} from "./two_step_verification.firebase.js";

const TWO_STEP_REGION = "us-central1";
const TOAST_DURATION_MS = 4400;
const RESEND_DELAY_SECONDS = 30;
const TWO_STEP_ACCESS_SESSION_PREFIX = "vibelink:two-step-access:v2";
const TWO_STEP_ACCESS_VALIDITY_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_FACTOR_COUNT = 1;
const LOGIN_PATH = ["localhost", "127.0.0.1"].includes(
  window.location.hostname,
)
  ? "/frontend/login/index.html"
  : "/login/index.html";

const functions = getFunctions(app, TWO_STEP_REGION);

const reconcileTwoStepVerificationStateRuntime = httpsCallable(
  functions,
  "reconcileTwoStepVerificationState",
);

const requestTwoStepEmailVerificationRuntime = httpsCallable(
  functions,
  "requestTwoStepEmailVerification",
);

const verifyTwoStepEmailCodeRuntime = httpsCallable(
  functions,
  "verifyTwoStepEmailCode",
);

const completeTwoStepAccessVerificationRuntime = httpsCallable(
  functions,
  "completeTwoStepAccessVerification",
);

const TwoStepVerificationPage = {
  root: null,
  elements: {},
  currentUser: null,
  overview: null,
  eventController: null,
  authUnsubscribe: null,
  stateUnsubscribe: null,
  stateUid: "",
  requestRevision: 0,
  observedRevision: null,
  isBusy: false,
  flowIntent: "",
  currentScreen: "",
  currentProgressStep: 0,
  pendingFactor: null,
  reauthResolver: null,
  resolverFactor: null,
  resolverVerificationId: "",
  totpEnrollment: null,
  phoneVerificationId: "",
  phoneNumber: "",
  emailChallengeId: "",
  emailVerificationToken: "",
  emailMaskedAddress: "",
  emailDeliveryState: "",
  accessVerifiedUid: "",
  accessVerifiedAt: 0,
  accessRequestPromise: null,
  accessAutoRequestAttempted: false,
  pendingIntentAfterAccess: "",
  pendingFactorAfterAccess: null,
  recaptchaVerifier: null,
  toastTimer: null,
  countdownTimer: null,
  resendTimer: null,

  getText(key, fallback = "") {
    const translated = window.LanguageProvider?.getText?.(key);

    if (translated && translated !== key) {
      return translated;
    }

    return fallback || key;
  },

  formatText(key, replacements, fallback = "") {
    let text = this.getText(key, fallback);

    Object.entries(replacements || {}).forEach(([name, value]) => {
      text = text.replaceAll(`{${name}}`, String(value));
    });

    return text;
  },

  translatePage() {
    window.LanguageProvider?.translatePage?.();

    this.root
      ?.querySelectorAll("[data-i18n-aria-label]")
      .forEach((element) => {
        const key = element.dataset.i18nAriaLabel;
        const translated = this.getText(
          key,
          element.getAttribute("aria-label") || "",
        );

        if (translated) {
          element.setAttribute("aria-label", translated);
        }
      });
  },

  cacheElements() {
    const query = (selector) => this.root.querySelector(selector);

    this.elements = {
      states: [...this.root.querySelectorAll("[data-two-step-state]")],
      screens: [...this.root.querySelectorAll("[data-two-step-screen]")],
      progress: [...this.root.querySelectorAll("[data-two-step-progress]")],
      modes: [...this.root.querySelectorAll("[data-two-step-mode]")],
      panels: query("[data-two-step-panels]"),
      dashboard: query('[data-two-step-state="dashboard"]'),
      flow: query('[data-two-step-state="flow"]'),
      currentMethodIcon: query("[data-two-step-current-icon]"),
      currentMethodTitle: query("[data-two-step-current-title]"),
      currentMethodDetail: query("[data-two-step-current-detail]"),
      blockedTitle: query("[data-two-step-blocked-title]"),
      blockedBody: query("[data-two-step-blocked-body]"),
      loadError: query("[data-two-step-error-message]"),
      flowKicker: query("[data-two-step-flow-kicker]"),
      flowTitle: query("[data-two-step-flow-title]"),
      flowDescription: query("[data-two-step-flow-description]"),
      existingFactors: query("[data-two-step-existing-factors]"),
      existingCodeDescription: query(
        "[data-two-step-existing-code-description]",
      ),
      emailCodeDescription: query("[data-two-step-email-description]"),
      emailResendButton: query('[data-two-step-action="resend-email"]'),
      emailResendLabel: query("[data-two-step-email-resend-label]"),
      qr: query("[data-two-step-qr]"),
      secretKey: query("[data-two-step-secret-key]"),
      countdown: query("[data-two-step-countdown]"),
      phoneCodeDescription: query(
        "[data-two-step-phone-code-description]",
      ),
      resendButton: query('[data-two-step-action="resend-phone"]'),
      resendLabel: query("[data-two-step-resend-label]"),
      removeDescription: query("[data-two-step-remove-description]"),
      successTitle: query("[data-two-step-success-title]"),
      successBody: query("[data-two-step-success-body]"),
      busy: query("[data-two-step-busy]"),
      busyLabel: query("[data-two-step-busy-label]"),
      toast: query("[data-two-step-toast]"),
      toastMessage: query("[data-two-step-toast-message]"),
      password: query("#two-step-password"),
      emailCode: query("#two-step-email-code"),
      existingCode: query("#two-step-existing-code"),
      totpCode: query("#two-step-totp-code"),
      phone: query("#two-step-phone"),
      phoneCode: query("#two-step-phone-code"),
    };
  },

  showState(name) {
    const isPanelState = name === "dashboard" || name === "flow";

    this.elements.states.forEach((element) => {
      const elementState = element.dataset.twoStepState;
      const isManagedPanel =
        elementState === "dashboard" ||
        elementState === "flow";

      if (isManagedPanel) {
        const isActivePanel =
          isPanelState &&
          elementState === name;

        element.hidden = !isActivePanel;
        element.inert = !isActivePanel;

        element.setAttribute(
          "aria-hidden",
          String(!isActivePanel),
        );

        return;
      }

      element.hidden = elementState !== name;
    });

    this.elements.panels.hidden = !isPanelState;

    if (isPanelState) {
      this.root.dataset.twoStepPanel = name;
    } else {
      delete this.root.dataset.twoStepPanel;
    }

    this.root.setAttribute(
      "aria-busy",
      name === "loading" ? "true" : "false",
    );
  },

  showScreen(name, progressStep = 1) {
    const previousScreen = this.currentScreen;
    const previousProgressStep = this.currentProgressStep;

    const transitionDirection =
      previousScreen &&
      progressStep < previousProgressStep
        ? "back"
        : "forward";

    this.currentScreen = name;
    this.currentProgressStep = progressStep;

    this.showState("flow");

    this.elements.screens.forEach((screen) => {
      const isCurrentScreen =
        screen.dataset.twoStepScreen === name;

      screen.hidden = !isCurrentScreen;

      screen.classList.remove(
        "is-entering-forward",
        "is-entering-back",
      );

      if (
        isCurrentScreen &&
        previousScreen !== name
      ) {
        screen.classList.add(
          `is-entering-${transitionDirection}`,
        );
      }
    });

    this.elements.progress.forEach((segment, index) => {
      const step = index + 1;

      segment.classList.toggle(
        "is-active",
        step === progressStep,
      );

      segment.classList.toggle(
        "is-complete",
        step < progressStep,
      );
    });

    const focusTarget = this.elements.flow.querySelector(
      `[data-two-step-screen="${name}"] input, ` +
      `[data-two-step-screen="${name}"] button`,
    );

    window.requestAnimationFrame(() => {
      focusTarget?.focus({
        preventScroll: true,
      });
    });
  },

  setBusy(isBusy, labelKey = "two_step_saving") {
    this.isBusy = Boolean(isBusy);
    this.elements.busy.hidden = !this.isBusy;

    this.root.classList.toggle(
      "is-busy",
      this.isBusy,
    );

    this.elements.flow.setAttribute(
      "aria-busy",
      String(this.isBusy),
    );

    if (labelKey) {
      this.elements.busyLabel.textContent = this.getText(
        labelKey,
        "Saving securely…",
      );
    }
  },

  setFieldError(name, message = "") {
    const element = this.root.querySelector(
      `[data-two-step-error="${name}"]`,
    );

    if (!element) {
      return;
    }

    element.textContent = message;
    element.hidden = !message;
  },

  clearFieldErrors() {
    this.root
      .querySelectorAll("[data-two-step-error]")
      .forEach((element) => {
        element.textContent = "";
        element.hidden = true;
      });
  },

  showToast(message, isError = false) {
    window.clearTimeout(this.toastTimer);

    this.elements.toastMessage.textContent = message;

    this.elements.toast.classList.toggle(
      "is-error",
      isError,
    );

    const icon =
      this.elements.toast.querySelector("i");

    icon.className = isError
      ? "fa-solid fa-circle-exclamation"
      : "fa-solid fa-circle-check";

    this.elements.toast.hidden = false;

    this.toastTimer = window.setTimeout(() => {
      if (this.elements.toast) {
        this.elements.toast.hidden = true;
      }
    }, TOAST_DURATION_MS);
  },

  getErrorMessage(error) {
    const messages = {
      "auth/invalid-credential":
        "two_step_error_password",

      "auth/wrong-password":
        "two_step_error_password",

      "auth/invalid-verification-code":
        "two_step_error_code",

      "auth/code-expired":
        "two_step_error_code_expired",

      "auth/invalid-phone-number":
        "two_step_error_phone",

      "auth/missing-phone-number":
        "two_step_error_phone",

      "auth/too-many-requests":
        "two_step_error_too_many",

      "auth/requires-recent-login":
        "two_step_error_recent_login",

      "auth/maximum-second-factor-count-exceeded":
        "two_step_error_factor_limit",

      "auth/second-factor-already-in-use":
        "two_step_error_factor_exists",

      "auth/user-token-expired":
        "two_step_error_session_expired",

      "auth/invalid-user-token":
        "two_step_error_session_expired",

      "auth/user-signed-out":
        "two_step_error_session_expired",

      "functions/unauthenticated":
        "two_step_error_session_expired",

      "functions/invalid-argument":
        "two_step_email_code_invalid",

      "functions/deadline-exceeded":
        "two_step_email_code_expired",

      "functions/resource-exhausted":
        "two_step_email_code_limited",

      "functions/unavailable":
        "two_step_email_delivery_error",

      "functions/failed-precondition":
        "two_step_access_reauth_error",

      "functions/permission-denied":
        "two_step_access_expired_error",

      "two-step/factor-not-found":
        "two_step_error_factor_missing",

      "two-step/auth-required":
        "two_step_error_session_expired",
    };

    const key =
      messages[error?.code] ||
      messages[error?.message];

    return key
      ? this.getText(
          key,
          "The security check could not be completed.",
        )
      : this.getText(
          "two_step_error_generic",
          "Something went wrong. Please try again.",
        );
  },

  getFactorPresentation(factor) {
    if (factor.type === "totp") {
      return {
        icon: "fa-solid fa-key",

        title: this.getText(
          "two_step_totp_title",
          "Authenticator app",
        ),

        detail: this.getText(
          "two_step_totp_method_detail",
          "Time-based verification codes",
        ),
      };
    }

    return {
      icon: "fa-solid fa-comment",

      title: this.getText(
        "two_step_sms_title",
        "SMS",
      ),

      detail:
        factor.phoneNumber ||
        this.getText(
          "two_step_phone_hidden",
          "Verified mobile number",
        ),
    };
  },

  renderOverview(overview) {
    this.overview = {
      ...overview,

      settingsAccess:
        overview?.settingsAccess ||
        null,

      factors: Array.isArray(overview?.factors)
        ? overview.factors
        : [],
    };

    const activeFactor =
      this.overview.factors[0] || null;

    this.elements.modes.forEach((element) => {
      element.hidden =
        element.dataset.twoStepMode !==
        (activeFactor ? "active" : "setup");
    });

    if (activeFactor) {
      this.renderCurrentMethod(activeFactor);
    }

    this.showState("dashboard");
  },

  renderCurrentMethod(factor) {
    const presentation =
      this.getFactorPresentation(factor);

    this.elements
      .currentMethodIcon
      .querySelector("i")
      .className = presentation.icon;

    this.elements.currentMethodTitle.textContent =
      presentation.title;

    this.elements.currentMethodDetail.textContent =
      presentation.detail;
  },

  getAccessSessionStorageKey(
    uid = this.currentUser?.uid,
  ) {
    const normalizedUid =
      String(uid || "").trim();

    return normalizedUid
      ? `${TWO_STEP_ACCESS_SESSION_PREFIX}:${normalizedUid}`
      : "";
  },

  getAccessSessionIdentity(
    user = this.currentUser,
  ) {
    const session =
      getStoredSecuritySessionContext(user) || {};

    return {
      uid: String(user?.uid || "").trim(),

      sessionId:
        String(session.sessionId || "").trim(),

      installationId: String(
        session.installationId ||
        getSecurityInstallationId(),
      ).trim(),
    };
  },

  clearSessionAccess(
    uid = this.currentUser?.uid,
  ) {
    const key =
      this.getAccessSessionStorageKey(uid);

    if (!key) {
      return;
    }

    try {
      window.sessionStorage.removeItem(key);
    } catch (error) {
      console.warn(
        "[TwoStep] Session access cleanup was unavailable.",
        error,
      );
    }
  },

  persistSessionAccess(expiresAtValue = "") {
    const identity =
      this.getAccessSessionIdentity();

    const key =
      this.getAccessSessionStorageKey(
        identity.uid,
      );

    if (
      !key ||
      !identity.sessionId ||
      !identity.installationId
    ) {
      return false;
    }

    const verifiedAt = Date.now();
    const requestedExpiresAt = Date.parse(
      String(expiresAtValue || ""),
    );
    const expiresAt = Number.isFinite(
      requestedExpiresAt,
    )
      ? Math.min(
          requestedExpiresAt,
          verifiedAt +
            TWO_STEP_ACCESS_VALIDITY_MS,
        )
      : verifiedAt +
        TWO_STEP_ACCESS_VALIDITY_MS;

    if (expiresAt <= verifiedAt) {
      return false;
    }

    try {
      window.sessionStorage.setItem(
        key,
        JSON.stringify({
          ...identity,
          verifiedAt,
          expiresAt,
        }),
      );

      this.accessVerifiedUid =
        identity.uid;

      this.accessVerifiedAt =
        verifiedAt;

      return true;
    } catch (error) {
      console.warn(
        "[TwoStep] Session access could not be cached.",
        error,
      );

      return false;
    }
  },

  restoreSessionAccess() {
    const identity =
      this.getAccessSessionIdentity();

    const key =
      this.getAccessSessionStorageKey(
        identity.uid,
      );

    if (!key) {
      return false;
    }

    try {
      const stored = JSON.parse(
        window.sessionStorage.getItem(key) ||
        "null",
      );

      const verifiedAt = Number(
        stored?.verifiedAt || 0,
      );
      const expiresAt = Number(
        stored?.expiresAt || 0,
      );
      const matchesCurrentSession = Boolean(
        stored &&
        stored.uid === identity.uid &&
        identity.sessionId &&
        stored.sessionId === identity.sessionId &&
        identity.installationId &&
        stored.installationId ===
          identity.installationId &&
        verifiedAt > 0 &&
        expiresAt > Date.now() &&
        expiresAt <=
          verifiedAt +
            TWO_STEP_ACCESS_VALIDITY_MS
      );

      if (!matchesCurrentSession) {
        window.sessionStorage.removeItem(key);

        this.accessVerifiedUid = "";
        this.accessVerifiedAt = 0;

        return false;
      }

      this.accessVerifiedUid =
        identity.uid;

      this.accessVerifiedAt =
        verifiedAt;

      return true;
    } catch (error) {
      this.clearSessionAccess(identity.uid);

      this.accessVerifiedUid = "";
      this.accessVerifiedAt = 0;

      return false;
    }
  },

  hasFreshAccess() {
    const serverAccess =
      this.overview?.settingsAccess;
    const serverExpiresAt = Date.parse(
      String(
        serverAccess?.expiresAt ||
        "",
      ),
    );

    if (
      serverAccess?.valid &&
      Number.isFinite(serverExpiresAt) &&
      serverExpiresAt > Date.now()
    ) {
      this.accessVerifiedUid =
        this.currentUser?.uid || "";

      this.accessVerifiedAt = Date.parse(
        String(
          serverAccess.verifiedAt ||
          "",
        ),
      ) || Date.now();

      return true;
    }

    if (serverAccess) {
      this.clearSessionAccess();

      return false;
    }

    return this.restoreSessionAccess();
  },

  applySettingsAccessGrant(result = {}) {
    const verifiedAt = String(
      result.verifiedAt ||
      new Date().toISOString(),
    );
    const expiresAt = String(
      result.expiresAt || "",
    );
    const expiresAtMillis = Date.parse(
      expiresAt,
    );

    if (
      !Number.isFinite(expiresAtMillis) ||
      expiresAtMillis <= Date.now()
    ) {
      return false;
    }

    const overview = {
      ...(
        this.overview ||
        this.getFallbackOverview(
          this.currentUser,
        )
      ),

      settingsAccess: {
        valid: true,
        verifiedAt,
        expiresAt,
        validityDays: Number(
          result.validityDays || 30,
        ),
      },
    };

    this.overview = overview;

    updatePreloadedTwoStepVerification(
      this.currentUser.uid,
      overview,
    );

    this.persistSessionAccess(
      expiresAt,
    );

    return true;
  },

  getCurrentLanguage() {
    return String(
      window.LanguageProvider
        ?.getCurrentLanguage?.() ||
      document.documentElement.lang ||
      "en",
    ).toLowerCase();
  },

  getFallbackOverview(user) {
    const factors =
      getLocalFactorOverview(user);

    return {
      eligible: Boolean(
        user?.emailVerified &&
        !user.isAnonymous,
      ),

      reason: user?.isAnonymous
        ? "guest"
        : user?.emailVerified
          ? ""
          : "email_unverified",

      enabled: factors.length > 0,
      factorCount: factors.length,
      maxFactorCount: MAX_FACTOR_COUNT,
      factors,
      revision: 0,
    };
  },

  async loadOverview({
    force = false,
    preserveContent = false,
  } = {}) {
    const user = this.currentUser;

    if (!user?.uid) {
      this.showBlockedState("guest");
      return;
    }

    const revision =
      ++this.requestRevision;

    const cached = !force
      ? readPreloadedTwoStepVerification(
          user.uid,
        )
      : null;

    if (cached) {
      this.renderOverview(cached);
    } else if (!preserveContent) {
      this.showState("loading");
    }

    try {
      const loadedOverview =
        await preloadTwoStepVerification(
          user,
          {
            force,
          },
        );

      if (
        revision !== this.requestRevision ||
        this.currentUser?.uid !== user.uid
      ) {
        return;
      }

      const overview =
        loadedOverview ||
        this.getFallbackOverview(user);

      if (force || !cached) {
        updatePreloadedTwoStepVerification(
          user.uid,
          overview,
        );
      }

      if (!overview.eligible) {
        this.showBlockedState(
          overview.reason,
        );

        return;
      }

      this.observedRevision =
        Number(overview.revision || 0);

      this.renderOverview(overview);
      this.startRealtimeState(user.uid);
    } catch (error) {
      if (
        revision !==
        this.requestRevision
      ) {
        return;
      }

      const fallback =
        cached ||
        this.getFallbackOverview(user);

      if (fallback.eligible) {
        this.renderOverview(fallback);
        return;
      }

      if (fallback.reason) {
        this.showBlockedState(
          fallback.reason,
        );

        return;
      }

      console.error(
        "[TwoStep] Overview failed:",
        error,
      );

      this.elements.loadError.textContent =
        this.getErrorMessage(error);

      this.showState("error");
    }
  },

  showBlockedState(reason) {
    const isGuest =
      reason === "guest" ||
      !this.currentUser;

    this.elements.blockedTitle.textContent =
      this.getText(
        isGuest
          ? "two_step_guest_title"
          : "two_step_blocked_title",

        isGuest
          ? "Sign in to manage this setting"
          : "Verify your email first",
      );

    this.elements.blockedBody.textContent =
      this.getText(
        isGuest
          ? "two_step_guest_body"
          : "two_step_blocked_body",

        isGuest
          ? "Two-step verification is available for saved accounts."
          : "A verified email address is required before you can add a second verification step.",
      );

    const action = this.root.querySelector(
      '[data-two-step-action="blocked-action"] span',
    );

    action.textContent = this.getText(
      isGuest
        ? "two_step_guest_action"
        : "two_step_blocked_action",

      isGuest
        ? "Go to sign in"
        : "Open email settings",
    );

    this.root.dataset.blockedReason =
      isGuest ? "guest" : "email";

    this.showState("blocked");
  },

  startRealtimeState(uid) {
    if (
      this.stateUnsubscribe &&
      this.stateUid === uid
    ) {
      return;
    }

    this.stateUnsubscribe?.();

    this.stateUnsubscribe = null;
    this.stateUid = uid;

    this.stateUnsubscribe = onSnapshot(
      doc(
        db,
        "user_security_alerts",
        uid,
      ),

      (snapshot) => {
        if (
          this.currentUser?.uid !== uid
        ) {
          return;
        }

        const revision = Number(
          snapshot
            .data()
            ?.twoStepRevision ||
          0,
        );

        if (
          !revision ||
          revision ===
            this.observedRevision ||
          this.isBusy
        ) {
          return;
        }

        this.observedRevision =
          revision;

        void this.loadOverview({
          force: true,
          preserveContent: true,
        });
      },

      (error) => {
        console.warn(
          "[TwoStep] Realtime state unavailable.",
          error,
        );
      },
    );
  },

  async beginAccessVerification({
    forceResend = false,
  } = {}) {
    if (
      !this.currentUser?.uid ||
      !this.overview?.eligible
    ) {
      return;
    }

    if (
      !forceResend &&
      this.flowIntent === "access" &&
      (
        this.emailChallengeId ||
        this.accessRequestPromise
      )
    ) {
      this.showState("flow");
      return this.accessRequestPromise;
    }

    if (
      !forceResend &&
      this.accessAutoRequestAttempted
    ) {
      this.showState("flow");
      return;
    }

    if (
      this.flowIntent !== "access"
    ) {
      this.resetFlowRuntime();

      this.flowIntent = "access";
      this.elements.emailCode.value = "";
    }

    this.root.dataset.twoStepFlowContext =
      "access";

    this.elements.flowKicker.textContent =
      this.getText(
        "two_step_access_kicker",
        "Security check",
      );

    this.elements.flowTitle.textContent =
      this.getText(
        "two_step_access_flow_title",
        "Confirm it is you",
      );

    this.elements.flowDescription.textContent =
      this.getText(
        "two_step_access_flow_body",
        "Complete these checks before viewing or changing two-step verification.",
      );

    this.showScreen(
      "access-email",
      1,
    );

    this.setFieldError("access-email");

    const requestPromise = (async () => {
      this.accessAutoRequestAttempted = true;

      this.setBusy(
        true,
        "two_step_email_sending",
      );

      try {
        const response =
          await requestTwoStepEmailVerificationRuntime({
            language:
              this.getCurrentLanguage(),

            installationId:
              getSecurityInstallationId(),
          });

        const result =
          response.data || {};

        if (
          result.accessGranted &&
          this.applySettingsAccessGrant(
            result,
          )
        ) {
          const nextIntent =
            this.pendingIntentAfterAccess;

          const nextFactor =
            this.pendingFactorAfterAccess;

          this.pendingIntentAfterAccess =
            "";

          this.pendingFactorAfterAccess =
            null;

          this.resetFlowRuntime();
          this.flowIntent = "";

          window.setTimeout(() => {
            if (nextIntent) {
              void this.beginProtectedFlow(
                nextIntent,
                nextFactor,
              );
            } else {
              this.renderOverview(
                this.overview,
              );
            }
          }, 0);

          return;
        }

        this.emailChallengeId =
          String(
            result.challengeId || "",
          );

        this.emailMaskedAddress =
          String(
            result.maskedEmail || "",
          );

        this.emailDeliveryState =
          result.sent
            ? "sent"
            : "recently-sent";

        this.elements.emailCodeDescription.textContent =
          this.formatText(
            result.sent
              ? "two_step_access_email_sent_body"
              : "two_step_access_email_reused_body",

            {
              email:
                this.emailMaskedAddress,
            },

            result.sent
              ? `We sent a six-digit confirmation code to ${this.emailMaskedAddress || "your verified email"}.`
              : `A code was requested recently for ${this.emailMaskedAddress || "your verified email"}. Check Inbox and Spam, or request another code when the timer ends.`,
          );

        this.startEmailResendCountdown(
          Number(
            result.resendAfterSeconds ||
            RESEND_DELAY_SECONDS,
          ),
        );
      } catch (error) {
        this.setFieldError(
          "access-email",
          this.getErrorMessage(error),
        );

        this.elements
          .emailResendButton
          .disabled = false;

        this.elements
          .emailResendLabel
          .textContent = this.getText(
            "two_step_email_resend",
            "Send another code",
          );
      } finally {
        this.setBusy(false);
        this.accessRequestPromise = null;
      }
    })();

    this.accessRequestPromise =
      requestPromise;

    return requestPromise;
  },

  startEmailResendCountdown(
    delaySeconds =
      RESEND_DELAY_SECONDS,
  ) {
    window.clearInterval(
      this.resendTimer,
    );

    let remaining = Math.max(
      0,
      Math.ceil(delaySeconds),
    );

    const render = () => {
      this.elements
        .emailResendButton
        .disabled = remaining > 0;

      this.elements
        .emailResendLabel
        .textContent =
        remaining > 0
          ? this.formatText(
              "two_step_email_resend_countdown",

              {
                seconds: remaining,
              },

              `Send another code in ${remaining}s`,
            )
          : this.getText(
              "two_step_email_resend",
              "Send another code",
            );
    };

    render();

    if (remaining <= 0) {
      return;
    }

    this.resendTimer =
      window.setInterval(() => {
        remaining -= 1;
        render();

        if (remaining <= 0) {
          window.clearInterval(
            this.resendTimer,
          );
        }
      }, 1000);
  },

  async handleAccessEmailCode(form) {
    const code = String(
      new FormData(form).get("code") ||
      "",
    ).replace(/\D/g, "");

    if (
      code.length !== 6 ||
      !this.emailChallengeId
    ) {
      this.setFieldError(
        "access-email",

        this.getText(
          "two_step_email_code_required",
          "Enter the six-digit code sent to your email.",
        ),
      );

      return;
    }

    this.setBusy(
      true,
      "two_step_email_verifying",
    );

    this.setFieldError("access-email");

    try {
      const response =
        await verifyTwoStepEmailCodeRuntime({
          challengeId:
            this.emailChallengeId,

          code,

          installationId:
            getSecurityInstallationId(),
        });

      this.emailVerificationToken =
        String(
          response.data
            ?.verificationToken ||
          "",
        );

      this.elements.password.value = "";

      this.showScreen(
        "reauth",
        2,
      );
    } catch (error) {
      this.setFieldError(
        "access-email",
        this.getErrorMessage(error),
      );
    } finally {
      this.setBusy(false);
    }
  },

  async beginProtectedFlow(
    intent,
    factor = null,
  ) {
    if (
      this.isBusy ||
      !this.currentUser
    ) {
      return;
    }

    if (!this.hasFreshAccess()) {
      this.pendingIntentAfterAccess =
        intent;

      this.pendingFactorAfterAccess =
        factor;

      await this.beginAccessVerification();
      return;
    }

    if (
      intent.startsWith("enroll-") &&
      (
        this.overview
          ?.factors
          ?.length ||
        0
      ) >= MAX_FACTOR_COUNT
    ) {
      this.showToast(
        this.getText(
          "two_step_single_method_error",
          "Turn off the current method before connecting another one.",
        ),
        true,
      );

      return;
    }

    this.resetFlowRuntime();

    this.flowIntent = intent;

    this.root.dataset.twoStepFlowContext =
      "protected";

    this.pendingFactor = factor;

    this.elements.flowKicker.textContent =
      this.getText(
        "two_step_confirm_kicker",
        "Security confirmation",
      );

    this.elements.flowTitle.textContent =
      this.getText(
        intent === "remove"
          ? "two_step_remove_flow_title"
          : intent === "enroll-phone"
            ? "two_step_sms_flow_title"
            : "two_step_totp_flow_title",

        intent === "remove"
          ? "Turn off two-step verification"
          : intent === "enroll-phone"
            ? "Set up SMS codes"
            : "Set up an authenticator app",
      );

    this.elements.flowDescription.textContent =
      this.getText(
        "two_step_method_flow_body",
        "Follow the secure steps below. Only one verification method can remain active.",
      );

    if (intent === "remove") {
      this.elements.password.value = "";

      this.setFieldError("reauth");

      this.showScreen(
        "reauth",
        1,
      );

      return;
    }

    if (intent === "enroll-phone") {
      this.beginPhoneSetup(1);
      return;
    }

    await this.beginTotpSetup(1);
  },

  async handleReauthentication(form) {
    const password = String(
      new FormData(form).get("password") ||
      "",
    );

    this.clearFieldErrors();

    if (!password) {
      this.setFieldError(
        "reauth",

        this.getText(
          "two_step_password_required",
          "Enter your current password.",
        ),
      );

      return;
    }

    this.setBusy(
      true,
      "two_step_confirming",
    );

    setSecuritySessionReplacementInProgress(
      true,
    );

    try {
      await reauthenticateWithPassword(
        this.currentUser,
        password,
      );

      await this.finishReauthentication();
    } catch (error) {
      if (
        isMultiFactorRequiredError(
          error,
        )
      ) {
        this.reauthResolver =
          createMultiFactorResolver(
            error,
          );

        this.renderExistingFactors();

        this.showScreen(
          "existing-factor",
          this.flowIntent === "access"
            ? 2
            : 1,
        );

        return;
      }

      const errorCode =
        error?.code ||
        error?.message ||
        "";

      if (
        errorCode ===
          "auth/invalid-credential" ||
        errorCode ===
          "auth/wrong-password"
      ) {
        this.setFieldError(
          "reauth",
          this.getErrorMessage(error),
        );
      } else {
        console.error(
          "[TwoStep] Reauthentication failed.",
          error,
        );

        this.showToast(
          this.getErrorMessage(error),
          true,
        );
      }
    } finally {
      this.setBusy(false);

      if (!this.reauthResolver) {
        setSecuritySessionReplacementInProgress(
          false,
        );
      }
    }
  },

  renderExistingFactors() {
    const factors =
      getResolverFactors(
        this.reauthResolver,
      );

    this.elements
      .existingFactors
      .replaceChildren();

    factors.forEach((factor) => {
      const presentation =
        this.getFactorPresentation(
          factor,
        );

      const button =
        document.createElement(
          "button",
        );

      button.type = "button";
      button.className =
        "two-step__choice";

      button.dataset.twoStepAction =
        "existing-factor";

      button.dataset.factorUid =
        factor.uid;

      button.innerHTML = `
        <span class="two-step__choice-icon">
          <i
            class="${presentation.icon}"
            aria-hidden="true"
          ></i>
        </span>

        <span>
          <strong></strong>
          <small></small>
        </span>

        <i
          class="fa-solid fa-chevron-right"
          aria-hidden="true"
        ></i>
      `;

      button
        .querySelector("strong")
        .textContent =
        presentation.title;

      button
        .querySelector("small")
        .textContent =
        presentation.detail;

      this.elements
        .existingFactors
        .appendChild(button);
    });
  },

  async selectExistingFactor(
    factorUid,
  ) {
    const factor =
      getResolverFactors(
        this.reauthResolver,
      ).find(
        (entry) =>
          entry.uid === factorUid,
      );

    if (!factor) {
      return;
    }

    this.resolverFactor = factor;

    this.elements
      .existingCodeDescription
      .textContent =
      factor.type === "phone"
        ? this.formatText(
            "two_step_existing_phone_code_body",

            {
              phone:
                factor.phoneNumber ||
                "",
            },

            `Enter the code sent to ${factor.phoneNumber || "your phone"}.`,
          )
        : this.getText(
            "two_step_existing_totp_code_body",
            "Enter the current code from your authenticator app.",
          );

    if (factor.type === "phone") {
      this.setBusy(
        true,
        "two_step_sending_code",
      );

      try {
        this.recaptchaVerifier =
          this.recaptchaVerifier ||
          createInvisibleRecaptcha(
            "two-step-recaptcha",
          );

        this.resolverVerificationId =
          await beginResolverPhoneChallenge(
            this.reauthResolver,
            factor.hint,
            this.recaptchaVerifier,
          );
      } catch (error) {
        this.showToast(
          this.getErrorMessage(error),
          true,
        );

        return;
      } finally {
        this.setBusy(false);
      }
    }

    this.elements.existingCode.value =
      "";

    this.showScreen(
      "existing-code",
      this.flowIntent === "access"
        ? 2
        : 1,
    );
  },

  async handleExistingCode(form) {
    const code = String(
      new FormData(form).get("code") ||
      "",
    ).replace(/\D/g, "");

    if (code.length !== 6) {
      this.setFieldError(
        "existing-code",

        this.getText(
          "two_step_code_required",
          "Enter the 6-digit code.",
        ),
      );

      return;
    }

    this.setBusy(
      true,
      "two_step_verifying",
    );

    this.setFieldError(
      "existing-code",
    );

    try {
      if (
        this.resolverFactor.type ===
        "totp"
      ) {
        await resolveTotpChallenge(
          this.reauthResolver,
          this.resolverFactor.hint,
          code,
        );
      } else {
        await resolvePhoneChallenge(
          this.reauthResolver,
          this.resolverVerificationId,
          code,
        );
      }

      this.reauthResolver = null;
      this.currentUser = auth.currentUser;

      await this.finishReauthentication();
    } catch (error) {
      const errorCode =
        error?.code ||
        error?.message ||
        "";

      if (
        errorCode ===
          "auth/invalid-verification-code" ||
        errorCode ===
          "auth/code-expired"
      ) {
        this.setFieldError(
          "existing-code",
          this.getErrorMessage(error),
        );
      } else {
        console.error(
          "[TwoStep] Existing factor verification failed.",
          error,
        );

        this.showToast(
          this.getErrorMessage(error),
          true,
        );
      }
    } finally {
      this.setBusy(false);

      if (!this.reauthResolver) {
        setSecuritySessionReplacementInProgress(
          false,
        );
      }
    }
  },

  async finishReauthentication() {
    this.currentUser =
      auth.currentUser ||
      this.currentUser;

    if (!this.currentUser?.uid) {
      throw new Error(
        "two-step/auth-required",
      );
    }

    await this.currentUser.getIdToken(
      true,
    );

    try {
      await syncSecuritySession(
        this.currentUser,
        {
          force: true,
        },
      );
    } catch (error) {
      console.warn(
        "[TwoStep] Security session refresh was deferred after reauthentication.",
        error,
      );
    }

    setSecuritySessionReplacementInProgress(
      false,
    );

    if (
      this.flowIntent === "access"
    ) {
      const accessResponse =
        await completeTwoStepAccessVerificationRuntime({
          challengeId:
            this.emailChallengeId,

          verificationToken:
            this.emailVerificationToken,

          installationId:
            getSecurityInstallationId(),
        });

      const nextIntent =
        this.pendingIntentAfterAccess;

      const nextFactor =
        this.pendingFactorAfterAccess;

      this.accessVerifiedUid =
        this.currentUser.uid;

      this.accessVerifiedAt =
        Date.now();

      this.applySettingsAccessGrant(
        accessResponse.data || {},
      );

      this.pendingIntentAfterAccess =
        "";

      this.pendingFactorAfterAccess =
        null;

      this.resetFlowRuntime();
      this.flowIntent = "";

      if (nextIntent) {
        await this.beginProtectedFlow(
          nextIntent,
          nextFactor,
        );
      } else {
        this.renderOverview(
          this.overview,
        );
      }

      return;
    }

    if (
      this.flowIntent === "remove"
    ) {
      this.renderRemoveConfirmation();

      this.showScreen(
        "remove",
        2,
      );

      return;
    }

    if (
      (
        this.overview
          ?.factors
          ?.length ||
        0
      ) >= MAX_FACTOR_COUNT
    ) {
      this.cancelFlow();

      this.showToast(
        this.getText(
          "two_step_single_method_error",
          "Turn off the current method before connecting another one.",
        ),
        true,
      );

      return;
    }

    if (
      this.flowIntent ===
      "enroll-phone"
    ) {
      this.beginPhoneSetup();
      return;
    }

    await this.beginTotpSetup();
  },

  async beginTotpSetup(
    progressStep = 1,
  ) {
    this.setBusy(
      true,
      "two_step_preparing",
    );

    try {
      this.totpEnrollment =
        await beginTotpEnrollment(
          this.currentUser,
        );

      this.elements.secretKey.textContent =
        this.totpEnrollment.secretKey;

      await renderQrCode(
        this.elements.qr,
        this.totpEnrollment.qrCodeUrl,
      );

      this.elements.totpCode.value =
        "";

      this.startTotpCountdown(
        this.totpEnrollment
          .codeIntervalSeconds,
      );

      this.showScreen(
        "totp",
        progressStep,
      );
    } catch (error) {
      this.showToast(
        this.getErrorMessage(error),
        true,
      );
    } finally {
      this.setBusy(false);
    }
  },

  startTotpCountdown(
    intervalSeconds = 30,
  ) {
    window.clearInterval(
      this.countdownTimer,
    );

    const render = () => {
      const elapsedSeconds =
        Math.floor(
          Date.now() / 1000,
        );

      const remaining =
        intervalSeconds -
        (
          elapsedSeconds %
          intervalSeconds
        );

      this.elements.countdown.textContent =
        this.formatText(
          "two_step_code_refresh_countdown",

          {
            seconds: remaining,
          },

          `Code refreshes in ${remaining}s`,
        );
    };

    render();

    this.countdownTimer =
      window.setInterval(
        render,
        1000,
      );
  },

  async handleTotpEnrollment(form) {
    const code = String(
      new FormData(form).get("code") ||
      "",
    ).replace(/\D/g, "");

    if (
      code.length !== 6 ||
      !this.totpEnrollment?.secret
    ) {
      this.setFieldError(
        "totp",

        this.getText(
          "two_step_code_required",
          "Enter the 6-digit code.",
        ),
      );

      return;
    }

    this.setBusy(
      true,
      "two_step_activating",
    );

    this.setFieldError("totp");

    setSecuritySessionReplacementInProgress(
      true,
    );

    try {
      await finishTotpEnrollment(
        this.currentUser,
        this.totpEnrollment.secret,
        code,

        this.getText(
          "two_step_totp_title",
          "Authenticator app",
        ),
      );

      await this.afterFactorMutation(
        "added",
      );
    } catch (error) {
      this.setFieldError(
        "totp",
        this.getErrorMessage(error),
      );
    } finally {
      setSecuritySessionReplacementInProgress(
        false,
      );

      this.setBusy(false);
    }
  },

  beginPhoneSetup(
    progressStep = 1,
  ) {
    this.elements.phone.value = "";

    this.showScreen(
      "phone",
      progressStep,
    );
  },

  normalizePhoneNumber(value) {
    return String(value || "")
      .trim()
      .replace(/[\s()-]/g, "");
  },

  async handlePhoneEnrollment(form) {
    const phoneNumber =
      this.normalizePhoneNumber(
        new FormData(form).get(
          "phone",
        ),
      );

    if (
      !/^\+[1-9]\d{7,14}$/.test(
        phoneNumber,
      )
    ) {
      this.setFieldError(
        "phone",

        this.getText(
          "two_step_phone_invalid",
          "Enter a valid number with its country code, for example +407…",
        ),
      );

      return;
    }

    this.setBusy(
      true,
      "two_step_sending_code",
    );

    this.setFieldError("phone");

    try {
      this.recaptchaVerifier =
        this.recaptchaVerifier ||
        createInvisibleRecaptcha(
          "two-step-recaptcha",
        );

      this.phoneVerificationId =
        await beginPhoneEnrollment(
          this.currentUser,
          phoneNumber,
          this.recaptchaVerifier,
        );

      this.phoneNumber =
        phoneNumber;

      this.elements.phoneCode.value =
        "";

      this.elements.phoneCodeDescription.textContent =
        this.formatText(
          "two_step_phone_code_body",

          {
            phone: phoneNumber,
          },

          `We sent a 6-digit code to ${phoneNumber}.`,
        );

      this.startResendCountdown();

      this.showScreen(
        "phone-code",
        3,
      );
    } catch (error) {
      this.setFieldError(
        "phone",
        this.getErrorMessage(error),
      );
    } finally {
      this.setBusy(false);
    }
  },

  async handlePhoneCode(form) {
    const code = String(
      new FormData(form).get("code") ||
      "",
    ).replace(/\D/g, "");

    if (
      code.length !== 6 ||
      !this.phoneVerificationId
    ) {
      this.setFieldError(
        "phone-code",

        this.getText(
          "two_step_code_required",
          "Enter the 6-digit code.",
        ),
      );

      return;
    }

    this.setBusy(
      true,
      "two_step_activating",
    );

    this.setFieldError("phone-code");

    setSecuritySessionReplacementInProgress(
      true,
    );

    try {
      await finishPhoneEnrollment(
        this.currentUser,
        this.phoneVerificationId,
        code,

        this.getText(
          "two_step_sms_title",
          "SMS",
        ),
      );

      await this.afterFactorMutation(
        "added",
      );
    } catch (error) {
      this.setFieldError(
        "phone-code",
        this.getErrorMessage(error),
      );
    } finally {
      setSecuritySessionReplacementInProgress(
        false,
      );

      this.setBusy(false);
    }
  },

  startResendCountdown() {
    window.clearInterval(
      this.resendTimer,
    );

    let remaining =
      RESEND_DELAY_SECONDS;

    this.elements
      .resendButton
      .disabled = true;

    const render = () => {
      if (remaining <= 0) {
        window.clearInterval(
          this.resendTimer,
        );

        this.elements
          .resendButton
          .disabled = false;

        this.elements
          .resendLabel
          .textContent = this.getText(
            "two_step_resend_now",
            "Send another code",
          );

        return;
      }

      this.elements
        .resendLabel
        .textContent = this.formatText(
          "two_step_resend_countdown",

          {
            seconds: remaining,
          },

          `Send another code in ${remaining}s`,
        );

      remaining -= 1;
    };

    render();

    this.resendTimer =
      window.setInterval(
        render,
        1000,
      );
  },

  async resendPhoneCode() {
    if (
      this.elements.resendButton.disabled ||
      !this.phoneNumber
    ) {
      return;
    }

    this.setBusy(
      true,
      "two_step_sending_code",
    );

    try {
      this.recaptchaVerifier?.clear();

      this.recaptchaVerifier =
        createInvisibleRecaptcha(
          "two-step-recaptcha",
        );

      this.phoneVerificationId =
        await beginPhoneEnrollment(
          this.currentUser,
          this.phoneNumber,
          this.recaptchaVerifier,
        );

      this.startResendCountdown();

      this.showToast(
        this.getText(
          "two_step_code_sent",
          "A new verification code was sent.",
        ),
      );
    } catch (error) {
      this.showToast(
        this.getErrorMessage(error),
        true,
      );
    } finally {
      this.setBusy(false);
    }
  },

  renderRemoveConfirmation() {
    const presentation =
      this.getFactorPresentation(
        this.pendingFactor || {},
      );

    this.elements.removeDescription.textContent =
      this.formatText(
        "two_step_remove_body",

        {
          method:
            presentation.title,
        },

        `${presentation.title} will no longer be accepted as a second verification step.`,
      );
  },

  async confirmRemove() {
    if (!this.pendingFactor?.uid) {
      return;
    }

    const removalUser =
      this.currentUser;

    const removalUid =
      String(
        removalUser?.uid ||
        "",
      );

    this.setBusy(
      true,
      "two_step_removing",
    );

    setSecuritySessionReplacementInProgress(
      true,
    );

    try {
      const removal =
        await removeEnrolledFactor(
          removalUser,
          this.pendingFactor.uid,
        );

      await this.afterFactorMutation(
        "removed",
        {
          localFactors:
            removal.factors,

          tokenExpired:
            removal.tokenExpired,

          user:
            removalUser,

          uid:
            removalUid,
        },
      );
    } catch (error) {
      if (
        error?.message ===
        "two-step/factor-not-found"
      ) {
        await this.afterFactorMutation(
          "removed",
          {
            localFactors:
              getLocalFactorOverview(
                removalUser,
              ),

            user:
              removalUser,

            uid:
              removalUid,
          },
        );

        return;
      }

      console.error(
        "[TwoStep] Verification method removal failed.",
        error,
      );

      this.showToast(
        this.getErrorMessage(error),
        true,
      );
    } finally {
      setSecuritySessionReplacementInProgress(
        false,
      );

      this.setBusy(false);
    }
  },

  async afterFactorMutation(
    change,
    mutation = {},
  ) {
    const mutationUser =
      mutation.user ||
      auth.currentUser ||
      this.currentUser;

    const mutationUid =
      String(
        mutation.uid ||
        mutationUser?.uid ||
        this.currentUser?.uid ||
        "",
      );

    let sessionInvalidated =
      Boolean(
        mutation.tokenExpired,
      );

    this.currentUser =
      mutationUser;

    if (
      mutationUser?.uid &&
      auth.currentUser?.uid ===
        mutationUser.uid
    ) {
      try {
        await refreshCurrentUser(
          mutationUser,
        );

        this.currentUser =
          auth.currentUser ||
          mutationUser;

        await this.currentUser.getIdToken(
          true,
        );
      } catch (error) {
        sessionInvalidated =
          sessionInvalidated ||
          [
            "auth/user-token-expired",
            "auth/invalid-user-token",
            "auth/user-signed-out",
          ].includes(error?.code);

        console.warn(
          "[TwoStep] Authentication refresh was deferred after the factor changed.",
          error,
        );
      }
    } else {
      sessionInvalidated = true;
    }

    const session =
      getStoredSecuritySessionContext(
        mutationUser,
      ) || {};

    let overview =
      this.getFallbackOverview(
        mutationUser,
      );

    if (
      Array.isArray(
        mutation.localFactors,
      )
    ) {
      overview = {
        ...overview,

        enabled:
          mutation.localFactors.length >
          0,

        factorCount:
          mutation.localFactors.length,

        factors:
          mutation.localFactors,
      };
    }

    const activeUser =
      auth.currentUser?.uid ===
      mutationUid
        ? auth.currentUser
        : null;

    if (activeUser) {
      try {
        const response =
          await reconcileTwoStepVerificationStateRuntime({
            sessionId: String(
              session.sessionId || "",
            ),

            installationId: String(
              session.installationId ||
              getSecurityInstallationId(),
            ),
          });

        overview =
          response.data?.overview ||
          response.data ||
          overview;
      } catch (error) {
        console.warn(
          "[TwoStep] Server state will reconcile on the next refresh.",
          error,
        );
      }

      try {
        await syncSecuritySession(
          activeUser,
          {
            force: true,
          },
        );
      } catch (error) {
        console.warn(
          "[TwoStep] Login session refresh was deferred.",
          error,
        );
      }
    }

    if (mutationUid) {
      updatePreloadedTwoStepVerification(
        mutationUid,
        overview,
      );
    }

    this.overview = overview;

    this.elements.successTitle.textContent =
      this.getText(
        change === "added"
          ? "two_step_success_added_title"
          : "two_step_success_removed_title",

        change === "added"
          ? "Verification method added"
          : "Verification method removed",
      );

    this.elements.successBody.textContent =
      sessionInvalidated
        ? this.getText(
            "two_step_success_removed_reauth_body",
            "The method was removed. Sign in again to continue securely.",
          )
        : this.getText(
            change === "added"
              ? "two_step_success_added_body"
              : "two_step_success_removed_body",

            "Your account protection has been updated on every signed-in device.",
          );

    this.showToast(
      this.getText(
        change === "added"
          ? "two_step_success_added_title"
          : "two_step_success_removed_title",

        change === "added"
          ? "Verification method added"
          : "Verification method removed",
      ),
    );

    this.showScreen(
      "success",
      3,
    );
  },

  async copySecret() {
    const secret =
      this.totpEnrollment?.secretKey;

    if (!secret) {
      return;
    }

    try {
      await navigator.clipboard.writeText(
        secret,
      );

      this.showToast(
        this.getText(
          "two_step_key_copied",
          "Setup key copied.",
        ),
      );
    } catch (error) {
      this.showToast(
        this.getText(
          "two_step_copy_failed",
          "The setup key could not be copied.",
        ),
        true,
      );
    }
  },

  resetFlowRuntime() {
    window.clearInterval(
      this.countdownTimer,
    );

    window.clearInterval(
      this.resendTimer,
    );

    this.clearFieldErrors();

    this.reauthResolver = null;
    this.resolverFactor = null;
    this.resolverVerificationId = "";
    this.totpEnrollment = null;
    this.phoneVerificationId = "";
    this.phoneNumber = "";
    this.emailChallengeId = "";
    this.emailVerificationToken = "";
    this.emailMaskedAddress = "";
    this.emailDeliveryState = "";
    this.accessRequestPromise = null;
    this.accessAutoRequestAttempted = false;

    this.root?.classList.remove(
      "is-busy",
    );

    this.elements.flow?.setAttribute(
      "aria-busy",
      "false",
    );

    this.pendingFactor = null;
    this.currentScreen = "";
    this.currentProgressStep = 0;

    delete this.root
      ?.dataset
      .twoStepFlowContext;

    this.recaptchaVerifier?.clear();
    this.recaptchaVerifier = null;

    setSecuritySessionReplacementInProgress(
      false,
    );
  },

  cancelFlow() {
    if (this.isBusy) {
      return;
    }

    this.resetFlowRuntime();
    this.flowIntent = "";

    this.renderOverview(
      this.overview ||
      this.getFallbackOverview(
        this.currentUser,
      ),
    );
  },

  finishFlow() {
    this.resetFlowRuntime();
    this.flowIntent = "";

    this.renderOverview(
      this.overview ||
      this.getFallbackOverview(
        this.currentUser,
      ),
    );

    void this.loadOverview({
      force: true,
      preserveContent: true,
    });
  },

  handleFlowBack() {
    if (this.isBusy) {
      return;
    }

    if (
      this.flowIntent === "access"
    ) {
      if (
        this.currentScreen ===
        "access-email"
      ) {
        return;
      }

      if (
        this.currentScreen ===
        "reauth"
      ) {
        this.showScreen(
          "access-email",
          1,
        );

        return;
      }

      if (
        this.currentScreen ===
        "existing-factor"
      ) {
        this.showScreen(
          "reauth",
          2,
        );

        return;
      }

      if (
        this.currentScreen ===
        "existing-code"
      ) {
        this.showScreen(
          "existing-factor",
          2,
        );

        return;
      }
    }

    if (
      ["totp", "phone"].includes(
        this.currentScreen,
      )
    ) {
      this.cancelFlow();
      return;
    }

    if (
      this.currentScreen ===
      "phone-code"
    ) {
      this.showScreen(
        "phone",
        2,
      );

      return;
    }

    if (
      this.currentScreen ===
      "existing-code"
    ) {
      this.showScreen(
        "existing-factor",
        1,
      );

      return;
    }

    this.cancelFlow();
  },

  handleBlockedAction() {
      if (
        this.root.dataset.blockedReason ===
        "guest"
      ) {
        window.location.href = LOGIN_PATH;

        return;
      }

    if (
      typeof window.openSettingsSubpage ===
      "function"
    ) {
      void window.openSettingsSubpage(
        "email_address",
        "contact_information",

        this.root.querySelector(
          '[data-two-step-action="blocked-action"]',
        ),
      );
    }
  },

  bindEvents() {
    this.eventController?.abort();

    this.eventController =
      new AbortController();

    const { signal } =
      this.eventController;

    this.root.addEventListener(
      "click",

      (event) => {
        const button =
          event.target.closest(
            "[data-two-step-action]",
          );

        if (
          !button ||
          this.isBusy
        ) {
          return;
        }

        const action =
          button.dataset.twoStepAction;

        if (
          action === "setup-totp"
        ) {
          void this.beginProtectedFlow(
            "enroll-totp",
          );
        } else if (
          action === "setup-phone"
        ) {
          void this.beginProtectedFlow(
            "enroll-phone",
          );
        } else if (
          action === "remove-active"
        ) {
          const factor =
            this.overview
              ?.factors
              ?.[0] ||
            null;

          void this.beginProtectedFlow(
            "remove",
            factor,
          );
        } else if (
          action === "refresh" ||
          action === "retry"
        ) {
          void this.loadOverview({
            force: true,

            preserveContent:
              action === "refresh",
          });
        } else if (
          action === "blocked-action"
        ) {
          this.handleBlockedAction();
        } else if (
          action === "flow-back" ||
          action === "cancel-flow"
        ) {
          this.handleFlowBack();
        } else if (
          action === "existing-factor"
        ) {
          void this.selectExistingFactor(
            button.dataset.factorUid,
          );
        } else if (
          action === "toggle-password"
        ) {
          const visible =
            this.elements.password.type ===
            "text";

          this.elements.password.type =
            visible
              ? "password"
              : "text";

          button
            .querySelector("i")
            .className = visible
            ? "fa-solid fa-eye"
            : "fa-solid fa-eye-slash";
        } else if (
          action === "copy-secret"
        ) {
          void this.copySecret();
        } else if (
          action === "resend-phone"
        ) {
          void this.resendPhoneCode();
        } else if (
          action === "resend-email"
        ) {
          void this.beginAccessVerification({
            forceResend: true,
          });
        } else if (
          action === "confirm-remove"
        ) {
          void this.confirmRemove();
        } else if (
          action === "finish"
        ) {
          this.finishFlow();
        }
      },

      {
        signal,
      },
    );

    this.root
      .querySelectorAll(
        "[data-two-step-form]",
      )
      .forEach((form) => {
        form.addEventListener(
          "submit",

          (event) => {
            event.preventDefault();

            const name =
              form.dataset.twoStepForm;

            if (
              name === "access-email"
            ) {
              void this.handleAccessEmailCode(
                form,
              );
            } else if (
              name === "reauth"
            ) {
              void this.handleReauthentication(
                form,
              );
            } else if (
              name === "existing-code"
            ) {
              void this.handleExistingCode(
                form,
              );
            } else if (
              name === "totp"
            ) {
              void this.handleTotpEnrollment(
                form,
              );
            } else if (
              name === "phone"
            ) {
              void this.handlePhoneEnrollment(
                form,
              );
            } else if (
              name === "phone-code"
            ) {
              void this.handlePhoneCode(
                form,
              );
            }
          },

          {
            signal,
          },
        );
      });

    this.root
      .querySelectorAll(
        ".two-step__code-input",
      )
      .forEach((input) => {
        input.addEventListener(
          "input",

          () => {
            input.value =
              input.value
                .replace(/\D/g, "")
                .slice(0, 6);
          },

          {
            signal,
          },
        );
      });

    window.addEventListener(
      "vibelink:language-changed",

      () => {
        const flowIsVisible =
          this.root.dataset.twoStepPanel ===
          "flow";

        this.translatePage();

        if (
          this.flowIntent === "access" &&
          this.emailMaskedAddress
        ) {
          this.elements.emailCodeDescription.textContent =
            this.formatText(
              this.emailDeliveryState ===
                "sent"
                ? "two_step_access_email_sent_body"
                : "two_step_access_email_reused_body",

              {
                email:
                  this.emailMaskedAddress,
              },

              this.emailDeliveryState ===
                "sent"
                ? `We sent a six-digit confirmation code to ${this.emailMaskedAddress}.`
                : `A code was requested recently for ${this.emailMaskedAddress}. Check Inbox and Spam, or request another code when the timer ends.`,
            );
        }

        if (
          this.overview &&
          !flowIsVisible
        ) {
          this.renderOverview(
            this.overview,
          );
        }
      },

      {
        signal,
      },
    );

    window.addEventListener(
      "vibelink:settings-subpage-resumed",

      (event) => {
        if (
          event.detail?.moduleName ===
          "two_step_verification"
        ) {
          void this.loadOverview({
            preserveContent: true,
          });
        }
      },

      {
        signal,
      },
    );
  },

  async init() {
    this.root =
      document.getElementById(
        "two-step-verification",
      );

    if (!this.root) {
      return;
    }

    this.cacheElements();
    this.bindEvents();
    this.translatePage();

    this.accessAutoRequestAttempted =
      false;

    const initialUser =
      auth.currentUser;

    const initialCache =
      initialUser
        ? readPreloadedTwoStepVerification(
            initialUser.uid,
          )
        : null;

    const initialOverview =
      initialUser
        ? initialCache ||
          this.getFallbackOverview(
            initialUser,
          )
        : null;

    if (
      initialUser &&
      initialOverview?.eligible
    ) {
      this.currentUser =
        initialUser;

      this.renderOverview(
        initialOverview,
      );
    } else if (
      initialUser &&
      initialOverview?.reason
    ) {
      this.currentUser =
        initialUser;

      this.showBlockedState(
        initialOverview.reason,
      );
    } else {
      this.showState("loading");
    }

    this.authUnsubscribe?.();

    this.authUnsubscribe =
      onAuthStateChanged(
        auth,

        (user) => {
          const previousUid =
            this.currentUser?.uid ||
            "";

          this.currentUser = user;

          if (!user) {
            this.clearSessionAccess(
              previousUid,
            );

            this.accessVerifiedUid =
              "";

            this.accessVerifiedAt = 0;

            this.showBlockedState(
              "guest",
            );

            return;
          }

          if (
            previousUid &&
            previousUid !== user.uid
          ) {
            this.clearSessionAccess(
              previousUid,
            );

            this.resetFlowRuntime();

            this.accessVerifiedUid =
              "";

            this.accessVerifiedAt = 0;

            this.pendingIntentAfterAccess =
              "";

            this.pendingFactorAfterAccess =
              null;
          }

          const cached =
            readPreloadedTwoStepVerification(
              user.uid,
            );

          const immediateOverview =
            cached ||
            this.getFallbackOverview(
              user,
            );

          if (
            immediateOverview.eligible
          ) {
            this.renderOverview(
              immediateOverview,
            );
          } else {
            this.showBlockedState(
              immediateOverview.reason,
            );
          }

          void preloadTwoStepVerification(
            user,
          )
            .then((overview) => {
              if (
                !overview ||
                this.currentUser?.uid !==
                  user.uid
              ) {
                return;
              }

              if (!overview.eligible) {
                this.showBlockedState(
                  overview.reason,
                );

                return;
              }

              this.observedRevision =
                Number(
                  overview.revision ||
                  0,
                );

              this.renderOverview(
                overview,
              );

              this.startRealtimeState(
                user.uid,
              );
            })
            .catch(() => {
              this.loadOverview({
                preserveContent:
                  Boolean(cached),
              });
            });
        },
      );
  },

  destroy() {
    this.requestRevision += 1;

    this.eventController?.abort();
    this.authUnsubscribe?.();
    this.stateUnsubscribe?.();

    window.clearTimeout(
      this.toastTimer,
    );

    this.resetFlowRuntime();

    this.root = null;
    this.elements = {};
    this.currentUser = null;
    this.overview = null;
    this.eventController = null;
    this.authUnsubscribe = null;
    this.stateUnsubscribe = null;
    this.stateUid = "";
    this.observedRevision = null;
    this.isBusy = false;
    this.flowIntent = "";
    this.currentScreen = "";
    this.currentProgressStep = 0;
    this.accessVerifiedUid = "";
    this.accessVerifiedAt = 0;
    this.pendingIntentAfterAccess = "";
    this.pendingFactorAfterAccess = null;
    this.accessAutoRequestAttempted = false;
  },
};

window.initTwoStepVerification =
  () => TwoStepVerificationPage.init();

window.destroyTwoStepVerification =
  () => TwoStepVerificationPage.destroy();
