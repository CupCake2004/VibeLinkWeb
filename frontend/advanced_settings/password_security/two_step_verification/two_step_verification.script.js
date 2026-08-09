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
const MAX_FACTOR_COUNT = 1;

const functions = getFunctions(app, TWO_STEP_REGION);

const getTwoStepVerificationOverviewRuntime = httpsCallable(
  functions,
  "getTwoStepVerificationOverview",
);

const reconcileTwoStepVerificationStateRuntime = httpsCallable(
  functions,
  "reconcileTwoStepVerificationState",
);

const TwoStepVerificationPage = {
  root: null,
  elements: {},
  currentUser: null,
  overview: null,
  eventController: null,
  authUnsubscribe: null,
  stateUnsubscribe: null,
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
      const isSlidingPanel = elementState === "dashboard" || elementState === "flow";

      if (isSlidingPanel) {
        const isActivePanel = isPanelState && elementState === name;

        element.hidden = false;
        element.inert = !isActivePanel;
        element.setAttribute("aria-hidden", String(!isActivePanel));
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

    this.root?.setAttribute(
      "aria-busy",
      name === "loading" ? "true" : "false",
    );
  },

  showScreen(name, progressStep = 1) {
    const previousScreen = this.currentScreen;
    const previousProgressStep = this.currentProgressStep;
    const transitionDirection =
      previousScreen && progressStep < previousProgressStep
        ? "back"
        : "forward";

    this.currentScreen = name;
    this.currentProgressStep = progressStep;
    this.showState("flow");

    this.elements.screens.forEach((screen) => {
      const isCurrentScreen = screen.dataset.twoStepScreen === name;

      screen.hidden = !isCurrentScreen;
      screen.classList.remove(
        "is-entering-forward",
        "is-entering-back",
      );

      if (isCurrentScreen && previousScreen !== name) {
        screen.classList.add(`is-entering-${transitionDirection}`);
      }
    });

    this.elements.progress.forEach((segment, index) => {
      const step = index + 1;
      segment.classList.toggle("is-active", step === progressStep);
      segment.classList.toggle("is-complete", step < progressStep);
    });

    const focusTarget = this.elements.flow.querySelector(
      `[data-two-step-screen="${name}"] input, ` +
      `[data-two-step-screen="${name}"] button`,
    );

    window.requestAnimationFrame(() => focusTarget?.focus());
  },

  setBusy(isBusy, labelKey = "two_step_saving") {
    this.isBusy = Boolean(isBusy);
    this.elements.busy.hidden = !this.isBusy;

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
    this.root.querySelectorAll("[data-two-step-error]").forEach((element) => {
      element.textContent = "";
      element.hidden = true;
    });
  },

  showToast(message, isError = false) {
    window.clearTimeout(this.toastTimer);

    this.elements.toastMessage.textContent = message;
    this.elements.toast.classList.toggle("is-error", isError);

    const icon = this.elements.toast.querySelector("i");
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
      "auth/invalid-credential": "two_step_error_password",
      "auth/wrong-password": "two_step_error_password",
      "auth/invalid-verification-code": "two_step_error_code",
      "auth/code-expired": "two_step_error_code_expired",
      "auth/invalid-phone-number": "two_step_error_phone",
      "auth/missing-phone-number": "two_step_error_phone",
      "auth/too-many-requests": "two_step_error_too_many",
      "auth/requires-recent-login": "two_step_error_recent_login",
      "auth/maximum-second-factor-count-exceeded": "two_step_error_factor_limit",
      "auth/second-factor-already-in-use": "two_step_error_factor_exists",
      "auth/user-token-expired": "two_step_error_session_expired",
      "functions/unauthenticated": "two_step_error_session_expired",
      "two-step/factor-not-found": "two_step_error_factor_missing",
    };

    const key = messages[error?.code] || messages[error?.message];

    return key
      ? this.getText(key, "The security check could not be completed.")
      : this.getText(
        "two_step_error_generic",
        "Something went wrong. Please try again.",
      );
  },

  getFactorPresentation(factor) {
    if (factor.type === "totp") {
      return {
        icon: "fa-solid fa-mobile-screen-button",
        title: factor.displayName || this.getText(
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
      icon: "fa-solid fa-comment-sms",
      title: factor.displayName || this.getText(
        "two_step_sms_title",
        "Text message",
      ),
      detail: factor.phoneNumber || this.getText(
        "two_step_phone_hidden",
        "Verified mobile number",
      ),
    };
  },

  renderOverview(overview) {
    this.overview = {
      ...overview,
      factors: Array.isArray(overview?.factors) ? overview.factors : [],
    };

    const activeFactor = this.overview.factors[0] || null;

    this.elements.modes.forEach((element) => {
      element.hidden = element.dataset.twoStepMode !== (
        activeFactor ? "active" : "setup"
      );
    });

    if (activeFactor) {
      this.renderCurrentMethod(activeFactor);
    }

    this.showState("dashboard");
  },

  renderCurrentMethod(factor) {
    const presentation = this.getFactorPresentation(factor);

    this.elements.currentMethodIcon.querySelector("i").className =
      presentation.icon;
    this.elements.currentMethodTitle.textContent = presentation.title;
    this.elements.currentMethodDetail.textContent = presentation.detail;
  },

  getFallbackOverview(user) {
    const factors = getLocalFactorOverview(user);

    return {
      eligible: Boolean(user?.emailVerified && !user.isAnonymous),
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

  async loadOverview({ force = false, preserveContent = false } = {}) {
    const user = this.currentUser;

    if (!user?.uid) {
      this.showBlockedState("guest");
      return;
    }

    const revision = ++this.requestRevision;
    const cached = !force
      ? readPreloadedTwoStepVerification(user.uid)
      : null;

    if (cached) {
      this.renderOverview(cached);
    } else if (!preserveContent) {
      this.showState("loading");
    }

    try {
      const response = await getTwoStepVerificationOverviewRuntime({
        installationId: getSecurityInstallationId(),
      });

      if (revision !== this.requestRevision || this.currentUser?.uid !== user.uid) {
        return;
      }

      const overview = response.data || this.getFallbackOverview(user);
      updatePreloadedTwoStepVerification(user.uid, overview);

      if (!overview.eligible) {
        this.showBlockedState(overview.reason);
        return;
      }

      this.observedRevision = Number(overview.revision || 0);
      this.renderOverview(overview);
      this.startRealtimeState(user.uid);
    } catch (error) {
      if (revision !== this.requestRevision) {
        return;
      }

      const fallback = cached || this.getFallbackOverview(user);

      if (fallback.eligible) {
        this.renderOverview(fallback);
        return;
      }

      if (fallback.reason) {
        this.showBlockedState(fallback.reason);
        return;
      }

      console.error("[TwoStep] Overview failed:", error);
      this.elements.loadError.textContent = this.getErrorMessage(error);
      this.showState("error");
    }
  },

  showBlockedState(reason) {
    const isGuest = reason === "guest" || !this.currentUser;

    this.elements.blockedTitle.textContent = this.getText(
      isGuest ? "two_step_guest_title" : "two_step_blocked_title",
      isGuest ? "Sign in to manage this setting" : "Verify your email first",
    );

    this.elements.blockedBody.textContent = this.getText(
      isGuest ? "two_step_guest_body" : "two_step_blocked_body",
      isGuest
        ? "Two-step verification is available for saved accounts."
        : "A verified email address is required before you can add a second verification step.",
    );

    const action = this.root.querySelector(
      '[data-two-step-action="blocked-action"] span',
    );

    action.textContent = this.getText(
      isGuest ? "two_step_guest_action" : "two_step_blocked_action",
      isGuest ? "Go to sign in" : "Open email settings",
    );

    this.root.dataset.blockedReason = isGuest ? "guest" : "email";
    this.showState("blocked");
  },

  startRealtimeState(uid) {
    this.stateUnsubscribe?.();
    this.stateUnsubscribe = onSnapshot(
      doc(db, "user_security_alerts", uid),
      (snapshot) => {
        const revision = Number(snapshot.data()?.twoStepRevision || 0);

        if (!revision || revision === this.observedRevision || this.isBusy) {
          return;
        }

        this.observedRevision = revision;
        void this.loadOverview({ force: true, preserveContent: true });
      },
      (error) => console.warn("[TwoStep] Realtime state unavailable.", error),
    );
  },

  async beginProtectedFlow(intent, factor = null) {
    if (this.isBusy || !this.currentUser) {
      return;
    }

    if (
      intent.startsWith("enroll-") &&
      (this.overview?.factors?.length || 0) >= MAX_FACTOR_COUNT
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
    this.pendingFactor = factor;
    this.elements.flowKicker.textContent = this.getText(
      "two_step_confirm_kicker",
      "Security confirmation",
    );
    this.elements.flowTitle.textContent = this.getText(
      intent === "remove"
        ? "two_step_remove_flow_title"
        : intent === "enroll-phone"
          ? "two_step_sms_flow_title"
          : "two_step_totp_flow_title",
      intent === "remove"
        ? "Turn off two-step verification"
        : intent === "enroll-phone"
          ? "Set up text message codes"
          : "Set up an authenticator app",
    );
    this.elements.flowDescription.textContent = this.getText(
      "two_step_reauth_flow_body",
      "Confirm your identity before making this protected change.",
    );

    this.showScreen("reauth", 1);
  },

  async handleReauthentication(form) {
    const password = String(new FormData(form).get("password") || "");

    this.clearFieldErrors();

    if (!password) {
      this.setFieldError(
        "reauth",
        this.getText("two_step_password_required", "Enter your current password."),
      );
      return;
    }

    this.setBusy(true, "two_step_confirming");
    setSecuritySessionReplacementInProgress(true);

    try {
      await reauthenticateWithPassword(this.currentUser, password);
      await this.finishReauthentication();
    } catch (error) {
      if (isMultiFactorRequiredError(error)) {
        this.reauthResolver = createMultiFactorResolver(error);
        this.renderExistingFactors();
        this.showScreen("existing-factor", 1);
        return;
      }

      this.setFieldError("reauth", this.getErrorMessage(error));
    } finally {
      this.setBusy(false);

      if (!this.reauthResolver) {
        setSecuritySessionReplacementInProgress(false);
      }
    }
  },

  renderExistingFactors() {
    const factors = getResolverFactors(this.reauthResolver);
    this.elements.existingFactors.replaceChildren();

    factors.forEach((factor) => {
      const presentation = this.getFactorPresentation(factor);
      const button = document.createElement("button");

      button.type = "button";
      button.className = "two-step__choice";
      button.dataset.twoStepAction = "existing-factor";
      button.dataset.factorUid = factor.uid;
      button.innerHTML = `
        <span class="two-step__choice-icon"><i class="${presentation.icon}" aria-hidden="true"></i></span>
        <span><strong></strong><small></small></span>
        <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
      `;
      button.querySelector("strong").textContent = presentation.title;
      button.querySelector("small").textContent = presentation.detail;
      this.elements.existingFactors.appendChild(button);
    });
  },

  async selectExistingFactor(factorUid) {
    const factor = getResolverFactors(this.reauthResolver).find(
      (entry) => entry.uid === factorUid,
    );

    if (!factor) {
      return;
    }

    this.resolverFactor = factor;
    this.elements.existingCodeDescription.textContent =
      factor.type === "phone"
        ? this.formatText(
          "two_step_existing_phone_code_body",
          { phone: factor.phoneNumber || "" },
          `Enter the code sent to ${factor.phoneNumber || "your phone"}.`,
        )
        : this.getText(
          "two_step_existing_totp_code_body",
          "Enter the current code from your authenticator app.",
        );

    if (factor.type === "phone") {
      this.setBusy(true, "two_step_sending_code");

      try {
        this.recaptchaVerifier = this.recaptchaVerifier ||
          createInvisibleRecaptcha("two-step-recaptcha");
        this.resolverVerificationId = await beginResolverPhoneChallenge(
          this.reauthResolver,
          factor.hint,
          this.recaptchaVerifier,
        );
      } catch (error) {
        this.showToast(this.getErrorMessage(error), true);
        return;
      } finally {
        this.setBusy(false);
      }
    }

    this.elements.existingCode.value = "";
    this.showScreen("existing-code", 1);
  },

  async handleExistingCode(form) {
    const code = String(new FormData(form).get("code") || "").replace(/\D/g, "");

    if (code.length !== 6) {
      this.setFieldError(
        "existing-code",
        this.getText("two_step_code_required", "Enter the 6-digit code."),
      );
      return;
    }

    this.setBusy(true, "two_step_verifying");
    this.setFieldError("existing-code");

    try {
      if (this.resolverFactor.type === "totp") {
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
      this.setFieldError("existing-code", this.getErrorMessage(error));
    } finally {
      this.setBusy(false);

      if (!this.reauthResolver) {
        setSecuritySessionReplacementInProgress(false);
      }
    }
  },

  async finishReauthentication() {
    this.currentUser = auth.currentUser || this.currentUser;
    await this.currentUser.getIdToken(true);
    await syncSecuritySession(this.currentUser, { force: true });
    setSecuritySessionReplacementInProgress(false);

    if (this.flowIntent === "remove") {
      this.renderRemoveConfirmation();
      this.showScreen("remove", 2);
      return;
    }

    if ((this.overview?.factors?.length || 0) >= MAX_FACTOR_COUNT) {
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

    if (this.flowIntent === "enroll-phone") {
      this.beginPhoneSetup();
      return;
    }

    await this.beginTotpSetup();
  },

  async beginTotpSetup() {
    this.setBusy(true, "two_step_preparing");

    try {
      this.totpEnrollment = await beginTotpEnrollment(this.currentUser);
      this.elements.secretKey.textContent = this.totpEnrollment.secretKey;
      await renderQrCode(
        this.elements.qr,
        this.totpEnrollment.qrCodeUrl,
      );
      this.elements.totpCode.value = "";
      this.startTotpCountdown(this.totpEnrollment.codeIntervalSeconds);
      this.showScreen("totp", 2);
    } catch (error) {
      this.showToast(this.getErrorMessage(error), true);
    } finally {
      this.setBusy(false);
    }
  },

  startTotpCountdown(intervalSeconds = 30) {
    window.clearInterval(this.countdownTimer);

    const render = () => {
      const elapsedSeconds = Math.floor(Date.now() / 1000);
      const remaining = intervalSeconds - (elapsedSeconds % intervalSeconds);
      this.elements.countdown.textContent = this.formatText(
        "two_step_code_refresh_countdown",
        { seconds: remaining },
        `Code refreshes in ${remaining}s`,
      );
    };

    render();
    this.countdownTimer = window.setInterval(render, 1000);
  },

  async handleTotpEnrollment(form) {
    const code = String(new FormData(form).get("code") || "").replace(/\D/g, "");

    if (code.length !== 6 || !this.totpEnrollment?.secret) {
      this.setFieldError(
        "totp",
        this.getText("two_step_code_required", "Enter the 6-digit code."),
      );
      return;
    }

    this.setBusy(true, "two_step_activating");
    this.setFieldError("totp");
    setSecuritySessionReplacementInProgress(true);

    try {
      await finishTotpEnrollment(
        this.currentUser,
        this.totpEnrollment.secret,
        code,
        this.getText("two_step_totp_title", "Authenticator app"),
      );
      await this.afterFactorMutation("added");
    } catch (error) {
      this.setFieldError("totp", this.getErrorMessage(error));
    } finally {
      setSecuritySessionReplacementInProgress(false);
      this.setBusy(false);
    }
  },

  beginPhoneSetup() {
    this.elements.phone.value = "";
    this.showScreen("phone", 2);
  },

  normalizePhoneNumber(value) {
    return String(value || "")
      .trim()
      .replace(/[\s()-]/g, "");
  },

  async handlePhoneEnrollment(form) {
    const phoneNumber = this.normalizePhoneNumber(
      new FormData(form).get("phone"),
    );

    if (!/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
      this.setFieldError(
        "phone",
        this.getText(
          "two_step_phone_invalid",
          "Enter a valid number with its country code, for example +407…",
        ),
      );
      return;
    }

    this.setBusy(true, "two_step_sending_code");
    this.setFieldError("phone");

    try {
      this.recaptchaVerifier = this.recaptchaVerifier ||
        createInvisibleRecaptcha("two-step-recaptcha");
      this.phoneVerificationId = await beginPhoneEnrollment(
        this.currentUser,
        phoneNumber,
        this.recaptchaVerifier,
      );
      this.phoneNumber = phoneNumber;
      this.elements.phoneCode.value = "";
      this.elements.phoneCodeDescription.textContent = this.formatText(
        "two_step_phone_code_body",
        { phone: phoneNumber },
        `We sent a 6-digit code to ${phoneNumber}.`,
      );
      this.startResendCountdown();
      this.showScreen("phone-code", 3);
    } catch (error) {
      this.setFieldError("phone", this.getErrorMessage(error));
    } finally {
      this.setBusy(false);
    }
  },

  async handlePhoneCode(form) {
    const code = String(new FormData(form).get("code") || "").replace(/\D/g, "");

    if (code.length !== 6 || !this.phoneVerificationId) {
      this.setFieldError(
        "phone-code",
        this.getText("two_step_code_required", "Enter the 6-digit code."),
      );
      return;
    }

    this.setBusy(true, "two_step_activating");
    this.setFieldError("phone-code");
    setSecuritySessionReplacementInProgress(true);

    try {
      await finishPhoneEnrollment(
        this.currentUser,
        this.phoneVerificationId,
        code,
        this.getText("two_step_sms_title", "Text message"),
      );
      await this.afterFactorMutation("added");
    } catch (error) {
      this.setFieldError("phone-code", this.getErrorMessage(error));
    } finally {
      setSecuritySessionReplacementInProgress(false);
      this.setBusy(false);
    }
  },

  startResendCountdown() {
    window.clearInterval(this.resendTimer);

    let remaining = RESEND_DELAY_SECONDS;
    this.elements.resendButton.disabled = true;

    const render = () => {
      if (remaining <= 0) {
        window.clearInterval(this.resendTimer);
        this.elements.resendButton.disabled = false;
        this.elements.resendLabel.textContent = this.getText(
          "two_step_resend_now",
          "Send another code",
        );
        return;
      }

      this.elements.resendLabel.textContent = this.formatText(
        "two_step_resend_countdown",
        { seconds: remaining },
        `Send another code in ${remaining}s`,
      );
      remaining -= 1;
    };

    render();
    this.resendTimer = window.setInterval(render, 1000);
  },

  async resendPhoneCode() {
    if (this.elements.resendButton.disabled || !this.phoneNumber) {
      return;
    }

    this.setBusy(true, "two_step_sending_code");

    try {
      this.recaptchaVerifier?.clear();
      this.recaptchaVerifier = createInvisibleRecaptcha("two-step-recaptcha");
      this.phoneVerificationId = await beginPhoneEnrollment(
        this.currentUser,
        this.phoneNumber,
        this.recaptchaVerifier,
      );
      this.startResendCountdown();
      this.showToast(
        this.getText("two_step_code_sent", "A new verification code was sent."),
      );
    } catch (error) {
      this.showToast(this.getErrorMessage(error), true);
    } finally {
      this.setBusy(false);
    }
  },

  renderRemoveConfirmation() {
    const presentation = this.getFactorPresentation(this.pendingFactor || {});
    this.elements.removeDescription.textContent = this.formatText(
      "two_step_remove_body",
      { method: presentation.title },
      `${presentation.title} will no longer be accepted as a second verification step.`,
    );
  },

  async confirmRemove() {
    if (!this.pendingFactor?.uid) {
      return;
    }

    this.setBusy(true, "two_step_removing");
    setSecuritySessionReplacementInProgress(true);

    try {
      const removal = await removeEnrolledFactor(
        this.currentUser,
        this.pendingFactor.uid,
      );

      await this.afterFactorMutation("removed", {
        localFactors: removal.factors,
        tokenExpired: removal.tokenExpired,
      });
    } catch (error) {
      this.showToast(this.getErrorMessage(error), true);
    } finally {
      setSecuritySessionReplacementInProgress(false);
      this.setBusy(false);
    }
  },

  async afterFactorMutation(change, mutation = {}) {
    this.currentUser = auth.currentUser || this.currentUser;

    try {
      await refreshCurrentUser(this.currentUser);
      this.currentUser = auth.currentUser || this.currentUser;
      await this.currentUser.getIdToken(true);
    } catch (error) {
      if (error?.code !== "auth/user-token-expired") {
        throw error;
      }
    }

    const session = getStoredSecuritySessionContext(this.currentUser) || {};
    let overview = this.getFallbackOverview(this.currentUser);

    if (Array.isArray(mutation.localFactors)) {
      overview = {
        ...overview,
        enabled: mutation.localFactors.length > 0,
        factorCount: mutation.localFactors.length,
        factors: mutation.localFactors,
      };
    }

    try {
      const response = await reconcileTwoStepVerificationStateRuntime({
        sessionId: String(session.sessionId || ""),
        installationId: String(
          session.installationId || getSecurityInstallationId(),
        ),
      });

      overview = response.data?.overview || response.data || overview;
    } catch (error) {
      console.warn("[TwoStep] Server state will reconcile on the next refresh.", error);
    }

    try {
      await syncSecuritySession(this.currentUser, { force: true });
    } catch (error) {
      console.warn("[TwoStep] Login session refresh was deferred.", error);
    }

    updatePreloadedTwoStepVerification(this.currentUser.uid, overview);
    this.overview = overview;

    this.elements.successTitle.textContent = this.getText(
      change === "added"
        ? "two_step_success_added_title"
        : "two_step_success_removed_title",
      change === "added" ? "Verification method added" : "Verification method removed",
    );
    this.elements.successBody.textContent = mutation.tokenExpired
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

    this.showScreen("success", 3);
  },

  async copySecret() {
    const secret = this.totpEnrollment?.secretKey;

    if (!secret) {
      return;
    }

    try {
      await navigator.clipboard.writeText(secret);
      this.showToast(this.getText("two_step_key_copied", "Setup key copied."));
    } catch (error) {
      this.showToast(this.getText("two_step_copy_failed", "The setup key could not be copied."), true);
    }
  },

  resetFlowRuntime() {
    window.clearInterval(this.countdownTimer);
    window.clearInterval(this.resendTimer);
    this.clearFieldErrors();
    this.reauthResolver = null;
    this.resolverFactor = null;
    this.resolverVerificationId = "";
    this.totpEnrollment = null;
    this.phoneVerificationId = "";
    this.phoneNumber = "";
    this.pendingFactor = null;
    this.currentScreen = "";
    this.currentProgressStep = 0;

    this.recaptchaVerifier?.clear();
    this.recaptchaVerifier = null;
    setSecuritySessionReplacementInProgress(false);
  },

  cancelFlow() {
    if (this.isBusy) {
      return;
    }

    this.resetFlowRuntime();
    this.flowIntent = "";
    this.renderOverview(this.overview || this.getFallbackOverview(this.currentUser));
  },

  finishFlow() {
    this.resetFlowRuntime();
    this.flowIntent = "";
    this.renderOverview(this.overview || this.getFallbackOverview(this.currentUser));
    void this.loadOverview({ force: true, preserveContent: true });
  },

  handleFlowBack() {
    if (this.isBusy) {
      return;
    }

    if (["totp", "phone"].includes(this.currentScreen)) {
      this.cancelFlow();
      return;
    }

    if (this.currentScreen === "phone-code") {
      this.showScreen("phone", 2);
      return;
    }

    if (this.currentScreen === "existing-code") {
      this.showScreen("existing-factor", 1);
      return;
    }

    this.cancelFlow();
  },

  handleBlockedAction() {
    if (this.root.dataset.blockedReason === "guest") {
      window.location.href = "/frontend/login/index.html";
      return;
    }

    if (typeof window.openSettingsSubpage === "function") {
      void window.openSettingsSubpage(
        "email_address",
        "contact_information",
        this.root.querySelector('[data-two-step-action="blocked-action"]'),
      );
    }
  },

  bindEvents() {
    this.eventController?.abort();
    this.eventController = new AbortController();
    const { signal } = this.eventController;

    this.root.addEventListener("click", (event) => {
      const button = event.target.closest("[data-two-step-action]");

      if (!button || this.isBusy) {
        return;
      }

      const action = button.dataset.twoStepAction;

      if (action === "setup-totp") {
        void this.beginProtectedFlow("enroll-totp");
      } else if (action === "setup-phone") {
        void this.beginProtectedFlow("enroll-phone");
      } else if (action === "remove-active") {
        const factor = this.overview?.factors?.[0] || null;
        void this.beginProtectedFlow("remove", factor);
      } else if (action === "refresh" || action === "retry") {
        void this.loadOverview({ force: true, preserveContent: action === "refresh" });
      } else if (action === "blocked-action") {
        this.handleBlockedAction();
      } else if (action === "flow-back" || action === "cancel-flow") {
        this.handleFlowBack();
      } else if (action === "existing-factor") {
        void this.selectExistingFactor(button.dataset.factorUid);
      } else if (action === "toggle-password") {
        const visible = this.elements.password.type === "text";
        this.elements.password.type = visible ? "password" : "text";
        button.querySelector("i").className = visible
          ? "fa-solid fa-eye"
          : "fa-solid fa-eye-slash";
      } else if (action === "copy-secret") {
        void this.copySecret();
      } else if (action === "resend-phone") {
        void this.resendPhoneCode();
      } else if (action === "confirm-remove") {
        void this.confirmRemove();
      } else if (action === "finish") {
        this.finishFlow();
      }
    }, { signal });

    this.root.querySelectorAll("[data-two-step-form]").forEach((form) => {
      form.addEventListener("submit", (event) => {
        event.preventDefault();

        const name = form.dataset.twoStepForm;

        if (name === "reauth") {
          void this.handleReauthentication(form);
        } else if (name === "existing-code") {
          void this.handleExistingCode(form);
        } else if (name === "totp") {
          void this.handleTotpEnrollment(form);
        } else if (name === "phone") {
          void this.handlePhoneEnrollment(form);
        } else if (name === "phone-code") {
          void this.handlePhoneCode(form);
        }
      }, { signal });
    });

    this.root.querySelectorAll(".two-step__code-input").forEach((input) => {
      input.addEventListener("input", () => {
        input.value = input.value.replace(/\D/g, "").slice(0, 6);
      }, { signal });
    });

    window.addEventListener("vibelink:language-changed", () => {
      const flowIsVisible = !this.elements.flow.hidden;

      this.translatePage();

      if (this.overview && !flowIsVisible) {
        this.renderOverview(this.overview);
      }
    }, { signal });

    window.addEventListener("vibelink:settings-subpage-resumed", (event) => {
      if (event.detail?.moduleName === "two_step_verification") {
        void this.loadOverview({ force: true, preserveContent: true });
      }
    }, { signal });
  },

  async init() {
    this.root = document.getElementById("two-step-verification");

    if (!this.root) {
      return;
    }

    this.cacheElements();
    this.bindEvents();
    this.translatePage();
    this.showState("loading");

    this.authUnsubscribe?.();
    this.authUnsubscribe = onAuthStateChanged(auth, (user) => {
      const previousUid = this.currentUser?.uid || "";
      this.currentUser = user;

      if (!user) {
        this.showBlockedState("guest");
        return;
      }

      if (previousUid && previousUid !== user.uid) {
        this.resetFlowRuntime();
      }

      const cached = readPreloadedTwoStepVerification(user.uid);

      if (cached?.eligible) {
        this.renderOverview(cached);
      }

      void preloadTwoStepVerification(user, { force: true })
        .then((overview) => {
          if (!overview || this.currentUser?.uid !== user.uid) {
            return;
          }

          if (!overview.eligible) {
            this.showBlockedState(overview.reason);
            return;
          }

          this.observedRevision = Number(overview.revision || 0);
          this.renderOverview(overview);
          this.startRealtimeState(user.uid);
        })
        .catch(() => this.loadOverview({ preserveContent: Boolean(cached) }));
    });
  },

  destroy() {
    this.requestRevision += 1;
    this.eventController?.abort();
    this.authUnsubscribe?.();
    this.stateUnsubscribe?.();
    window.clearTimeout(this.toastTimer);
    this.resetFlowRuntime();

    this.root = null;
    this.elements = {};
    this.currentUser = null;
    this.overview = null;
    this.eventController = null;
    this.authUnsubscribe = null;
    this.stateUnsubscribe = null;
    this.observedRevision = null;
    this.isBusy = false;
    this.flowIntent = "";
    this.currentScreen = "";
    this.currentProgressStep = 0;
  },
};

window.initTwoStepVerification = () => TwoStepVerificationPage.init();
window.destroyTwoStepVerification = () => TwoStepVerificationPage.destroy();
