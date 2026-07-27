import { auth } from "../../login/firebase-config.js";

import {
  EmailAuthProvider,
  getIdTokenResult,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reload,
  sendEmailVerification,
  verifyBeforeUpdateEmail,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

const EMAIL_VERIFICATION_COOLDOWN_MS = 60000;
const EMAIL_DRAWER_TRANSITION_MS = 340;
const EMAIL_ACCESS_REDIRECT_DELAY_MS = 260;
const EMAIL_TOAST_DURATION_MS = 5400;

const EmailAddressPage = {
  root: null,
  currentUser: null,
  providerType: "unsupported",
  elements: {},
  eventController: null,
  authUnsubscribe: null,
  drawerCloseTimer: null,
  cooldownTimer: null,
  accessRedirectTimer: null,
  toastTimer: null,
  lastFocusedElement: null,
  isSubmitting: false,
  isSendingVerification: false,
  isRedirectingAccess: false,
  syncRevision: 0,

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

  getTranslationScopes() {
    return [this.root, this.elements.drawer].filter(Boolean);
  },

  translatePage() {
    window.LanguageProvider?.translatePage?.();

    this.getTranslationScopes().forEach((scope) => {
      scope.querySelectorAll("[data-i18n]").forEach((element) => {
        element.textContent = this.getTranslation(element.dataset.i18n);
      });

      scope.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
        element.setAttribute(
          "aria-label",
          this.getTranslation(element.dataset.i18nAriaLabel),
        );
      });

      scope.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
        element.setAttribute(
          "placeholder",
          this.getTranslation(element.dataset.i18nPlaceholder),
        );
      });
    });

    this.translateVisibleToast();
    this.renderUser();
    this.updatePasswordToggle();
    this.updateVerificationButton();
  },

  cacheElements() {
    this.elements = {
      backButton: this.root.querySelector("#email-address-back"),
      currentValue: this.root.querySelector("#email-address-current-value"),
      overviewIcon: this.root.querySelector("#email-address-overview-icon"),
      provider: this.root.querySelector("#email-address-provider"),
      verification: this.root.querySelector("#email-address-verification"),
      emailProvider: this.root.querySelector("#email-address-email-provider"),
      googleProvider: this.root.querySelector("#email-address-google-provider"),
      emailDetail: this.root.querySelector("#email-address-email-detail"),
      googleDetail: this.root.querySelector("#email-address-google-detail"),
      emailVerification: this.root.querySelector(
        "#email-address-email-verification",
      ),
      emailUnavailable: this.root.querySelector(
        "#email-address-email-unavailable",
      ),
      googleUnavailable: this.root.querySelector(
        "#email-address-google-unavailable",
      ),
      googleActiveNote: this.root.querySelector(
        "#email-address-google-active-note",
      ),
      actions: this.root.querySelector(".email-address__actions"),
      changeButton: this.root.querySelector("#email-address-change-button"),
      verifyButton: this.root.querySelector("#email-address-verify-button"),
      verifiedNote: this.root.querySelector("#email-address-verified-note"),
      drawer: this.root.querySelector("#email-address-drawer"),
      drawerPanel: this.root.querySelector(".email-address-drawer__panel"),
      form: this.root.querySelector("#email-address-change-form"),
      newEmail: this.root.querySelector("#email-address-new-email"),
      currentPassword: this.root.querySelector(
        "#email-address-current-password",
      ),
      passwordToggle: this.root.querySelector("#email-address-password-toggle"),
      formError: this.root.querySelector("#email-address-form-error"),
      submitButton: this.root.querySelector("#email-address-submit-button"),
    };
  },

  hasRequiredStructure() {
    return Object.values(this.elements).every(Boolean);
  },

  portalDrawer() {
    if (
      this.elements.drawer &&
      this.elements.drawer.parentElement !== document.body
    ) {
      document.body.appendChild(this.elements.drawer);
    }
  },

  normalizeProvider(providerId) {
    if (providerId === "password") {
      return "password";
    }

    if (providerId === "google.com") {
      return "google.com";
    }

    if (providerId === "anonymous") {
      return "anonymous";
    }

    return "unsupported";
  },

  async resolveProviderType(user) {
    if (!user) {
      return "signed-out";
    }

    if (user.isAnonymous) {
      return "anonymous";
    }

    try {
      const tokenResult = await getIdTokenResult(user);

      const sessionProvider =
        tokenResult.signInProvider ||
        tokenResult.claims?.firebase?.sign_in_provider;

      const normalizedSessionProvider =
        this.normalizeProvider(sessionProvider);

      if (normalizedSessionProvider !== "unsupported") {
        return normalizedSessionProvider;
      }
    } catch (error) {
      console.warn(
        "Unable to read the active Firebase sign-in provider.",
        error,
      );
    }

    const linkedProviders = new Set(
      user.providerData.map((provider) => provider.providerId),
    );

    if (
      linkedProviders.has("google.com") &&
      !linkedProviders.has("password")
    ) {
      return "google.com";
    }

    if (
      linkedProviders.has("password") &&
      !linkedProviders.has("google.com")
    ) {
      return "password";
    }

    if (linkedProviders.has("google.com")) {
      return "google.com";
    }

    if (linkedProviders.has("password")) {
      return "password";
    }

    return "unsupported";
  },

  isEmailProvider() {
    return this.providerType === "password";
  },

  setLoading(isLoading) {
    if (!this.root) {
      return;
    }

    this.root.classList.toggle("is-loading", isLoading);
    this.root.setAttribute("aria-busy", String(isLoading));
  },

  setProviderState(card, isActive) {
    card.classList.toggle("is-active", isActive);
    card.classList.toggle("is-disabled", !isActive);
    card.setAttribute("aria-disabled", String(!isActive));

    const state = card.querySelector("[data-provider-state]");

    state.textContent = this.getTranslation(
      isActive
        ? "email_address_provider_active"
        : "email_address_provider_unavailable",
    );
  },

  renderVerification(isVerified) {
    const {
      verification,
      emailVerification,
      verifiedNote,
      verifyButton,
    } = this.elements;

    const statusKey = isVerified
      ? "email_address_status_verified"
      : "email_address_status_unverified";

    verification.classList.toggle("is-verified", isVerified);
    verification.classList.toggle("is-unverified", !isVerified);

    verification.querySelector("span").textContent =
      this.getTranslation(statusKey);

    emailVerification.textContent = this.getTranslation(statusKey);
    verifiedNote.hidden = !this.isEmailProvider() || !isVerified;
    verifyButton.hidden = !this.isEmailProvider() || isVerified;
  },

  renderOverviewProvider() {
    const isEmail = this.providerType === "password";
    const isGoogle = this.providerType === "google.com";

    this.elements.provider.textContent = this.getTranslation(
      isEmail
        ? "email_address_method_email"
        : isGoogle
          ? "email_address_method_google"
          : "email_address_method_unknown",
    );

    this.elements.overviewIcon.className = isGoogle
      ? "fa-brands fa-google"
      : "fa-solid fa-envelope";
  },

  renderUser() {
    if (
      !this.root ||
      !this.hasRequiredStructure() ||
      !this.currentUser ||
      this.currentUser.isAnonymous
    ) {
      return;
    }

    const isEmail = this.providerType === "password";
    const isGoogle = this.providerType === "google.com";

    const email =
      this.currentUser.email ||
      this.getTranslation("email_address_missing_value");

    this.elements.currentValue.textContent = email;
    this.elements.emailDetail.textContent = email;
    this.elements.googleDetail.textContent = email;

    this.renderOverviewProvider();
    this.setProviderState(this.elements.emailProvider, isEmail);
    this.setProviderState(this.elements.googleProvider, isGoogle);
    this.renderVerification(Boolean(this.currentUser.emailVerified));

    this.elements.actions.hidden = !isEmail;
    this.elements.emailUnavailable.hidden = isEmail;
    this.elements.googleUnavailable.hidden = isGoogle;
    this.elements.googleActiveNote.hidden = !isGoogle;

    this.elements.changeButton.disabled =
      !isEmail || this.isSubmitting;

    this.updateVerificationButton();
  },

  getCooldownStorageKey() {
    return `vibelink_email_verification_cooldown_${
      this.currentUser?.uid || "guest"
    }`;
  },

  getCooldownEnd() {
    const storedValue = Number(
      sessionStorage.getItem(this.getCooldownStorageKey()),
    );

    return Number.isFinite(storedValue)
      ? storedValue
      : 0;
  },

  startVerificationCooldown() {
    const cooldownEnd =
      Date.now() + EMAIL_VERIFICATION_COOLDOWN_MS;

    sessionStorage.setItem(
      this.getCooldownStorageKey(),
      String(cooldownEnd),
    );

    this.updateVerificationButton();
  },

  clearCooldownTimer() {
    if (!this.cooldownTimer) {
      return;
    }

    window.clearTimeout(this.cooldownTimer);
    this.cooldownTimer = null;
  },

  updateVerificationButton() {
    const button = this.elements.verifyButton;

    if (!button || !this.currentUser) {
      return;
    }

    this.clearCooldownTimer();

    if (
      !this.isEmailProvider() ||
      this.currentUser.emailVerified
    ) {
      button.hidden = true;
      return;
    }

    button.hidden = false;

    const remainingMilliseconds = Math.max(
      0,
      this.getCooldownEnd() - Date.now(),
    );

    const remainingSeconds = Math.ceil(
      remainingMilliseconds / 1000,
    );

    const label = button.querySelector("span");

    if (this.isSendingVerification) {
      button.disabled = true;

      label.textContent = this.getTranslation(
        "email_address_verify_sending",
      );

      return;
    }

    if (remainingSeconds > 0) {
      button.disabled = true;

      label.textContent = this.formatTranslation(
        "email_address_verify_cooldown",
        {
          seconds: remainingSeconds,
        },
      );

      this.cooldownTimer = window.setTimeout(() => {
        this.updateVerificationButton();
      }, 1000);

      return;
    }

    button.disabled = false;

    label.textContent = this.getTranslation(
      "email_address_verify_button",
    );
  },

  getVisibleToast() {
    return document.querySelector(".email-address-toast");
  },

  translateVisibleToast() {
    const toast = this.getVisibleToast();

    if (!toast) {
      return;
    }

    const title = toast.querySelector(
      ".email-address-toast__copy strong",
    );

    const message = toast.querySelector(
      ".email-address-toast__copy span",
    );

    const closeButton = toast.querySelector(
      ".email-address-toast__close",
    );

    title.textContent = this.getTranslation(
      toast.dataset.titleKey,
    );

    message.textContent = this.getTranslation(
      toast.dataset.messageKey,
    );

    closeButton.setAttribute(
      "aria-label",
      this.getTranslation("email_address_toast_close"),
    );
  },

  removeToast(
    toast = this.getVisibleToast(),
    clearTimer = true,
  ) {
    if (!toast) {
      return;
    }

    if (clearTimer && this.toastTimer) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }

    toast.classList.remove("is-visible");

    window.setTimeout(() => {
      toast.remove();
    }, 230);
  },

  showToast(type, titleKey, messageKey) {
    const currentToast = this.getVisibleToast();

    if (currentToast) {
      currentToast.remove();
    }

    if (this.toastTimer) {
      window.clearTimeout(this.toastTimer);
    }

    const toast = document.createElement("div");

    toast.className = "email-address-toast";
    toast.dataset.type = type;
    toast.dataset.titleKey = titleKey;
    toast.dataset.messageKey = messageKey;

    toast.setAttribute(
      "role",
      type === "error"
        ? "alert"
        : "status",
    );

    const iconClass =
      type === "success"
        ? "fa-circle-check"
        : type === "error"
          ? "fa-circle-exclamation"
          : "fa-circle-info";

    toast.innerHTML = `
      <span class="email-address-toast__icon" aria-hidden="true">
        <i class="fa-solid ${iconClass}"></i>
      </span>

      <div class="email-address-toast__copy">
        <strong></strong>
        <span></span>
      </div>

      <button class="email-address-toast__close" type="button">
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    `;

    toast
      .querySelector(".email-address-toast__close")
      .addEventListener(
        "click",
        () => {
          this.removeToast(toast);
        },
        {
          once: true,
        },
      );

    document.body.appendChild(toast);
    this.translateVisibleToast();

    window.requestAnimationFrame(() => {
      toast.classList.add("is-visible");
    });

    this.toastTimer = window.setTimeout(() => {
      this.removeToast(toast, false);
    }, EMAIL_TOAST_DURATION_MS);
  },

  showFormError(key) {
    this.elements.formError.textContent =
      this.getTranslation(key);

    this.elements.formError.hidden = false;
  },

  clearFormError() {
    this.elements.formError.replaceChildren();
    this.elements.formError.hidden = true;
  },

  updatePasswordToggle() {
    const input = this.elements.currentPassword;
    const button = this.elements.passwordToggle;

    if (!input || !button) {
      return;
    }

    const isVisible = input.type === "text";

    button.setAttribute(
      "aria-label",
      this.getTranslation(
        isVisible
          ? "email_address_hide_password"
          : "email_address_show_password",
      ),
    );

    button.querySelector("i").className = `fa-solid ${
      isVisible
        ? "fa-eye-slash"
        : "fa-eye"
    }`;
  },

  togglePasswordVisibility() {
    this.elements.currentPassword.type =
      this.elements.currentPassword.type === "password"
        ? "text"
        : "password";

    this.updatePasswordToggle();
  },

  clearDrawerCloseTimer() {
    if (!this.drawerCloseTimer) {
      return;
    }

    window.clearTimeout(this.drawerCloseTimer);
    this.drawerCloseTimer = null;
  },

  openDrawer() {
    if (!this.isEmailProvider() || this.isSubmitting) {
      return;
    }

    this.clearDrawerCloseTimer();
    this.clearFormError();
    this.elements.form.reset();

    this.elements.currentPassword.type = "password";
    this.updatePasswordToggle();

    this.lastFocusedElement = document.activeElement;
    this.elements.drawer.hidden = false;

    document.body.classList.add(
      "email-address-drawer-open",
    );

    window.requestAnimationFrame(() => {
      this.elements.drawer.classList.add("is-open");

      this.elements.newEmail.focus({
        preventScroll: true,
      });
    });
  },

  closeDrawer(restoreFocus = true) {
    if (
      !this.elements.drawer ||
      this.elements.drawer.hidden ||
      this.isSubmitting
    ) {
      return;
    }

    this.clearDrawerCloseTimer();
    this.elements.drawer.classList.remove("is-open");

    document.body.classList.remove(
      "email-address-drawer-open",
    );

    const transitionDuration = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
      ? 0
      : EMAIL_DRAWER_TRANSITION_MS;

    this.drawerCloseTimer = window.setTimeout(() => {
      if (!this.elements.drawer) {
        return;
      }

      this.elements.drawer.hidden = true;
      this.elements.form.reset();
      this.clearFormError();

      if (
        restoreFocus &&
        this.lastFocusedElement?.isConnected
      ) {
        this.lastFocusedElement.focus({
          preventScroll: true,
        });
      }

      this.lastFocusedElement = null;
    }, transitionDuration);
  },

  setSubmitting(isSubmitting) {
    this.isSubmitting = isSubmitting;

    const {
      submitButton,
      newEmail,
      currentPassword,
      passwordToggle,
      changeButton,
    } = this.elements;

    submitButton.disabled = isSubmitting;
    newEmail.disabled = isSubmitting;
    currentPassword.disabled = isSubmitting;
    passwordToggle.disabled = isSubmitting;

    changeButton.disabled =
      isSubmitting || !this.isEmailProvider();

    submitButton.querySelector("span").textContent =
      this.getTranslation(
        isSubmitting
          ? "email_address_submit_sending"
          : "email_address_submit_button",
      );

    submitButton.querySelector("i").className =
      isSubmitting
        ? "fa-solid fa-circle-notch fa-spin"
        : "fa-solid fa-paper-plane";
  },

  getErrorKey(error) {
    const errorKeys = {
      "auth/invalid-email":
        "email_address_error_invalid_email",

      "auth/email-already-in-use":
        "email_address_error_email_in_use",

      "auth/wrong-password":
        "email_address_error_wrong_password",

      "auth/invalid-credential":
        "email_address_error_wrong_password",

      "auth/requires-recent-login":
        "email_address_error_recent_login",

      "auth/too-many-requests":
        "email_address_error_too_many_requests",

      "auth/network-request-failed":
        "email_address_error_network",

      "auth/user-token-expired":
        "email_address_error_session_expired",

      "auth/user-disabled":
        "email_address_error_account_disabled",

      "auth/operation-not-allowed":
        "email_address_error_operation_not_allowed",
    };

    return (
      errorKeys[error?.code] ||
      "email_address_error_generic"
    );
  },

  validateChangeForm(newEmail, currentPassword) {
    if (
      !newEmail ||
      !this.elements.newEmail.validity.valid
    ) {
      this.showFormError(
        "email_address_error_invalid_email",
      );

      this.elements.newEmail.focus();
      return false;
    }

    if (
      newEmail.toLowerCase() ===
      (this.currentUser?.email || "").toLowerCase()
    ) {
      this.showFormError(
        "email_address_error_same_email",
      );

      this.elements.newEmail.focus();
      return false;
    }

    if (!currentPassword) {
      this.showFormError(
        "email_address_error_password_required",
      );

      this.elements.currentPassword.focus();
      return false;
    }

    return true;
  },

  async handleChangeSubmit(event) {
    event.preventDefault();

    if (
      this.isSubmitting ||
      !this.isEmailProvider() ||
      !this.currentUser?.email
    ) {
      return;
    }

    this.clearFormError();

    const newEmail =
      this.elements.newEmail.value.trim();

    const currentPassword =
      this.elements.currentPassword.value;

    if (
      !this.validateChangeForm(
        newEmail,
        currentPassword,
      )
    ) {
      return;
    }

    this.setSubmitting(true);

    try {
      const credential =
        EmailAuthProvider.credential(
          this.currentUser.email,
          currentPassword,
        );

      await reauthenticateWithCredential(
        this.currentUser,
        credential,
      );

      await verifyBeforeUpdateEmail(
        this.currentUser,
        newEmail,
      );

      this.setSubmitting(false);
      this.closeDrawer(true);

      this.showToast(
        "success",
        "email_address_toast_change_sent_title",
        "email_address_toast_change_sent_message",
      );
    } catch (error) {
      console.error(
        "Email address update verification failed.",
        error,
      );

      this.setSubmitting(false);
      this.showFormError(this.getErrorKey(error));
    }
  },

  async sendVerification() {
    if (
      this.isSendingVerification ||
      !this.isEmailProvider() ||
      !this.currentUser ||
      this.currentUser.emailVerified ||
      this.getCooldownEnd() > Date.now()
    ) {
      return;
    }

    this.isSendingVerification = true;
    this.updateVerificationButton();

    try {
      await sendEmailVerification(this.currentUser);
      this.startVerificationCooldown();

      this.showToast(
        "success",
        "email_address_toast_verification_sent_title",
        "email_address_toast_verification_sent_message",
      );
    } catch (error) {
      console.error(
        "Email verification failed.",
        error,
      );

      this.showToast(
        "error",
        "email_address_toast_error_title",
        this.getErrorKey(error),
      );
    } finally {
      this.isSendingVerification = false;
      this.updateVerificationButton();
    }
  },

  async applyAuthenticatedUser(user) {
    const revision = ++this.syncRevision;

    const providerType =
      await this.resolveProviderType(user);

    if (
      revision !== this.syncRevision ||
      !this.root
    ) {
      return;
    }

    this.currentUser = user;
    this.providerType = providerType;
    this.isRedirectingAccess = false;

    this.setLoading(false);
    this.renderUser();
  },

  async refreshUser() {
    if (
      !this.currentUser ||
      this.currentUser.isAnonymous
    ) {
      return;
    }

    const user = this.currentUser;

    try {
      await reload(user);

      if (!this.root) {
        return;
      }

      await this.applyAuthenticatedUser(
        auth.currentUser || user,
      );
    } catch (error) {
      console.error(
        "Email address refresh failed.",
        error,
      );
    }
  },

  requestSubpageClose() {
    if (
      typeof window.closeSettingsSubpage === "function"
    ) {
      window.closeSettingsSubpage(
        "contact_information",
      );

      return;
    }

    this.elements.backButton?.click();
  },

  handleRestrictedAccess(reason) {
    if (this.isRedirectingAccess) {
      return;
    }

    this.isRedirectingAccess = true;
    this.setLoading(false);

    if (reason === "anonymous") {
      this.showToast(
        "info",
        "email_address_toast_account_required_title",
        "email_address_toast_account_required_message",
      );
    } else {
      this.showToast(
        "error",
        "email_address_toast_session_required_title",
        "email_address_toast_session_required_message",
      );
    }

    this.accessRedirectTimer = window.setTimeout(() => {
      this.requestSubpageClose();
    }, EMAIL_ACCESS_REDIRECT_DELAY_MS);
  },

  async handleAuthState(user) {
    if (!user) {
      this.currentUser = null;
      this.providerType = "signed-out";

      this.handleRestrictedAccess("signed-out");
      return;
    }

    if (user.isAnonymous) {
      this.currentUser = user;
      this.providerType = "anonymous";

      this.handleRestrictedAccess("anonymous");
      return;
    }

    await this.applyAuthenticatedUser(user);
    void this.refreshUser();
  },

  handleFocusTrap(event) {
    if (
      event.key !== "Tab" ||
      this.elements.drawer?.hidden
    ) {
      return;
    }

    const focusable = Array.from(
      this.elements.drawerPanel.querySelectorAll(
        "button:not(:disabled), input:not(:disabled)",
      ),
    ).filter(
      (element) => element.offsetParent !== null,
    );

    if (focusable.length === 0) {
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (
      event.shiftKey &&
      document.activeElement === first
    ) {
      event.preventDefault();
      last.focus();
      return;
    }

    if (
      !event.shiftKey &&
      document.activeElement === last
    ) {
      event.preventDefault();
      first.focus();
    }
  },

  handleKeydown(event) {
    if (
      event.key === "Escape" &&
      !this.elements.drawer?.hidden
    ) {
      event.preventDefault();
      this.closeDrawer(true);
      return;
    }

    this.handleFocusTrap(event);
  },

  handleRootClick(event) {
    if (
      event.target.closest(
        "#email-address-change-button",
      )
    ) {
      this.openDrawer();
      return;
    }

    if (
      event.target.closest(
        "#email-address-verify-button",
      )
    ) {
      void this.sendVerification();
    }
  },

  handleDrawerClick(event) {
    if (
      event.target.closest(
        "#email-address-password-toggle",
      )
    ) {
      this.togglePasswordVisibility();
      return;
    }

    if (
      event.target.closest(
        "[data-email-drawer-close]",
      )
    ) {
      this.closeDrawer(true);
    }
  },

  bindEvents() {
    this.eventController = new AbortController();
    const { signal } = this.eventController;

    this.root.addEventListener(
      "click",
      (event) => {
        this.handleRootClick(event);
      },
      {
        signal,
      },
    );

    this.elements.drawer.addEventListener(
      "click",
      (event) => {
        this.handleDrawerClick(event);
      },
      {
        signal,
      },
    );

    this.elements.form.addEventListener(
      "submit",
      (event) => {
        void this.handleChangeSubmit(event);
      },
      {
        signal,
      },
    );

    document.addEventListener(
      "keydown",
      (event) => {
        this.handleKeydown(event);
      },
      {
        signal,
      },
    );

    window.addEventListener(
      "focus",
      () => {
        void this.refreshUser();
      },
      {
        signal,
      },
    );

    document.addEventListener(
      "visibilitychange",
      () => {
        if (
          document.visibilityState === "visible"
        ) {
          void this.refreshUser();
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

  refresh() {
    if (!this.root) {
      return;
    }

    this.translatePage();
    void this.refreshUser();
  },

  init(containerId) {
    const container =
      document.getElementById(containerId);

    const root = container?.matches?.(
      "#email-address",
    )
      ? container
      : container?.querySelector?.(
            "#email-address",
          ) ||
        document.getElementById(
          "email-address",
        );

    if (!root) {
      console.warn(
        "Email Address root was not found.",
      );

      return;
    }

    if (
      this.root === root &&
      root.dataset.ready === "true"
    ) {
      this.refresh();
      return;
    }

    if (this.root) {
      this.destroy();
    }

    this.root = root;
    this.cacheElements();

    if (!this.hasRequiredStructure()) {
      console.error(
        "Email Address structure is incomplete.",
      );

      this.root = null;
      this.elements = {};

      return;
    }

    root.dataset.ready = "true";

    this.portalDrawer();
    this.bindEvents();
    this.translatePage();

    this.authUnsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        void this.handleAuthState(user);
      },
    );
  },

  destroy() {
    this.syncRevision += 1;

    this.clearCooldownTimer();
    this.clearDrawerCloseTimer();

    if (this.accessRedirectTimer) {
      window.clearTimeout(
        this.accessRedirectTimer,
      );
    }

    this.authUnsubscribe?.();
    this.eventController?.abort();

    document.body.classList.remove(
      "email-address-drawer-open",
    );

    this.elements.drawer?.remove();
    this.root?.removeAttribute("data-ready");

    this.root = null;
    this.currentUser = null;
    this.providerType = "unsupported";
    this.elements = {};
    this.eventController = null;
    this.authUnsubscribe = null;
    this.drawerCloseTimer = null;
    this.cooldownTimer = null;
    this.accessRedirectTimer = null;
    this.toastTimer = null;
    this.lastFocusedElement = null;
    this.isSubmitting = false;
    this.isSendingVerification = false;
    this.isRedirectingAccess = false;
  },
};

export function initEmailAddress(
  containerId = "settings-subpage-content",
) {
  EmailAddressPage.init(containerId);
}

export function destroyEmailAddress() {
  EmailAddressPage.destroy();
}

window.initEmailAddress = initEmailAddress;
window.destroyEmailAddress = destroyEmailAddress;