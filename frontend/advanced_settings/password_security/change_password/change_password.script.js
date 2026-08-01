import {
  app,
  auth,
} from "../../../login/firebase-config.js";

import {
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  updatePassword,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

import {
  getFunctions,
  httpsCallable,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";

const CHANGE_PASSWORD_MINIMUM_LENGTH = 6;
const CHANGE_PASSWORD_RESET_COOLDOWN_SECONDS = 60;
const CHANGE_PASSWORD_TOAST_DURATION_MS = 5200;
const CHANGE_PASSWORD_REDIRECT_DELAY_MS = 260;
const SECURITY_ALERT_REGION = "us-central1";

const securityAlertFunctions = getFunctions(app, SECURITY_ALERT_REGION);
const recordSecurityAction = httpsCallable(
  securityAlertFunctions,
  "recordSecurityAction",
);

function createSecuritySourceEventId(prefix) {
  const randomId = window.crypto?.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  return `${prefix}:${randomId}`;
}

async function recordSecurityActionSafely(type, sourcePrefix) {
  try {
    await recordSecurityAction({
      type,
      sourceEventId: createSecuritySourceEventId(sourcePrefix),
    });
  } catch (error) {
    console.error(
      "The account action succeeded, but its security alert could not be recorded.",
      error,
    );
  }
}

const ChangePasswordPage = {
  root: null,
  currentUser: null,
  elements: {},
  eventController: null,
  authUnsubscribe: null,
  resetCooldownTimer: null,
  toastTimer: null,
  redirectTimer: null,
  resetCooldownRemaining: 0,
  isSubmitting: false,
  isSendingReset: false,
  isRedirecting: false,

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

    this.root.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
      element.setAttribute(
        "aria-label",
        this.getTranslation(element.dataset.i18nAriaLabel),
      );
    });

    this.root.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
      element.setAttribute(
        "placeholder",
        this.getTranslation(element.dataset.i18nPlaceholder),
      );
    });

    this.updatePasswordToggles();
    this.updateSubmitButton();
    this.updateResetButton();
    this.translateVisibleToast();
  },

  cacheElements() {
    this.elements = {
      backButton: this.root.querySelector("#change-password-back"),
      guestView: this.root.querySelector("#change-password-guest-view"),
      unavailableView: this.root.querySelector(
        "#change-password-unavailable-view",
      ),
      registeredView: this.root.querySelector(
        "#change-password-registered-view",
      ),
      saveGuestButton: this.root.querySelector(
        "#change-password-save-guest",
      ),
      accountEmail: this.root.querySelector(
        "#change-password-account-email",
      ),
      form: this.root.querySelector("#change-password-form"),
      currentPassword: this.root.querySelector(
        "#change-password-current",
      ),
      newPassword: this.root.querySelector("#change-password-new"),
      confirmPassword: this.root.querySelector(
        "#change-password-confirm",
      ),
      lengthRule: this.root.querySelector(
        "#change-password-rule-length",
      ),
      differentRule: this.root.querySelector(
        "#change-password-rule-different",
      ),
      matchRule: this.root.querySelector(
        "#change-password-rule-match",
      ),
      formError: this.root.querySelector(
        "#change-password-form-error",
      ),
      submitButton: this.root.querySelector(
        "#change-password-submit",
      ),
      resetButton: this.root.querySelector(
        "#change-password-reset-button",
      ),
    };
  },

  hasRequiredStructure() {
    return Object.values(this.elements).every(Boolean);
  },

  setLoading(isLoading) {
    if (!this.root) {
      return;
    }

    this.root.classList.toggle("is-loading", isLoading);
    this.root.setAttribute("aria-busy", String(isLoading));
  },

  showView(view) {
    this.elements.guestView.hidden = view !== "guest";
    this.elements.unavailableView.hidden = view !== "unavailable";
    this.elements.registeredView.hidden = view !== "registered";
  },

  clearError() {
    this.elements.formError.replaceChildren();
    this.elements.formError.hidden = true;
  },

  showError(key) {
    this.elements.formError.textContent = this.getTranslation(key);
    this.elements.formError.hidden = false;
  },

  hasPasswordProvider(user = this.currentUser) {
    return Boolean(
      user?.providerData?.some(
        (provider) => provider.providerId === "password",
      ),
    );
  },

  getFormState() {
    const currentPassword = this.elements.currentPassword.value;
    const newPassword = this.elements.newPassword.value;
    const confirmPassword = this.elements.confirmPassword.value;

    const hasMinimumLength =
      newPassword.length >= CHANGE_PASSWORD_MINIMUM_LENGTH;

    const isDifferent =
      Boolean(currentPassword) &&
      Boolean(newPassword) &&
      currentPassword !== newPassword;

    const passwordsMatch =
      Boolean(newPassword) &&
      Boolean(confirmPassword) &&
      newPassword === confirmPassword;

    return {
      currentPassword,
      newPassword,
      confirmPassword,
      hasMinimumLength,
      isDifferent,
      passwordsMatch,
      isValid:
        Boolean(currentPassword) &&
        hasMinimumLength &&
        isDifferent &&
        passwordsMatch,
    };
  },

  updateRequirements() {
    if (!this.root) {
      return;
    }

    const state = this.getFormState();

    this.elements.lengthRule.classList.toggle(
      "is-valid",
      state.hasMinimumLength,
    );

    this.elements.differentRule.classList.toggle(
      "is-valid",
      state.isDifferent,
    );

    this.elements.matchRule.classList.toggle(
      "is-valid",
      state.passwordsMatch,
    );
  },

  updateSubmitButton() {
    if (!this.root) {
      return;
    }

    const label = this.elements.submitButton.querySelector("span");

    label.textContent = this.getTranslation(
      this.isSubmitting
        ? "change_password_submitting_button"
        : "change_password_submit_button",
    );

    this.elements.submitButton.disabled =
      this.isSubmitting ||
      !this.getFormState().isValid;
  },

  updateResetButton() {
    if (!this.root) {
      return;
    }

    const label = this.elements.resetButton.querySelector("span");

    if (this.isSendingReset) {
      label.textContent = this.getTranslation(
        "change_password_reset_sending_button",
      );
    } else if (this.resetCooldownRemaining > 0) {
      label.textContent = this.formatTranslation(
        "change_password_reset_cooldown_button",
        {
          seconds: this.resetCooldownRemaining,
        },
      );
    } else {
      label.textContent = this.getTranslation(
        "change_password_reset_button",
      );
    }

    this.elements.resetButton.disabled =
      this.isSendingReset ||
      this.resetCooldownRemaining > 0 ||
      !this.currentUser?.email;
  },

  setSubmitting(isSubmitting) {
    this.isSubmitting = isSubmitting;

    [
      this.elements.currentPassword,
      this.elements.newPassword,
      this.elements.confirmPassword,
    ].forEach((input) => {
      input.disabled = isSubmitting;
    });

    this.root.querySelectorAll("[data-password-toggle]").forEach((button) => {
      button.disabled = isSubmitting;
    });

    this.updateSubmitButton();
  },

  setResetSending(isSending) {
    this.isSendingReset = isSending;
    this.updateResetButton();
  },

  resetForm() {
    this.elements.form.reset();
    this.clearError();
    this.resetPasswordVisibility();
    this.updateRequirements();
    this.updateSubmitButton();
  },

  updatePasswordToggles() {
    if (!this.root) {
      return;
    }

    this.root.querySelectorAll("[data-password-toggle]").forEach((button) => {
      const input = this.root.querySelector(
        `#${button.dataset.passwordToggle}`,
      );

      if (!input) {
        return;
      }

      const isVisible = input.type === "text";
      const icon = button.querySelector("i");

      button.setAttribute(
        "aria-label",
        this.getTranslation(
          isVisible
            ? "change_password_hide_password"
            : "change_password_show_password",
        ),
      );

      icon.className = isVisible
        ? "fa-solid fa-eye-slash"
        : "fa-solid fa-eye";
    });
  },

  togglePassword(button) {
    const input = this.root.querySelector(
      `#${button.dataset.passwordToggle}`,
    );

    if (!input || input.disabled) {
      return;
    }

    const selectionStart = input.selectionStart;
    const selectionEnd = input.selectionEnd;

    input.type = input.type === "password"
      ? "text"
      : "password";

    this.updatePasswordToggles();
    input.focus({ preventScroll: true });

    if (
      selectionStart !== null &&
      selectionEnd !== null
    ) {
      input.setSelectionRange(selectionStart, selectionEnd);
    }
  },

  resetPasswordVisibility() {
    if (!this.root) {
      return;
    }

    this.root.querySelectorAll("[data-password-toggle]").forEach((button) => {
      const input = this.root.querySelector(
        `#${button.dataset.passwordToggle}`,
      );

      if (input) {
        input.type = "password";
      }
    });

    this.updatePasswordToggles();
  },

  getErrorKey(error) {
    const errorKeys = {
      "auth/invalid-credential": "change_password_error_current_incorrect",
      "auth/wrong-password": "change_password_error_current_incorrect",
      "auth/weak-password": "change_password_error_weak_password",
      "auth/too-many-requests": "change_password_error_too_many_requests",
      "auth/network-request-failed": "change_password_error_network",
      "auth/requires-recent-login": "change_password_error_recent_login",
      "auth/user-disabled": "change_password_error_user_disabled",
      "auth/operation-not-allowed": "change_password_error_unavailable",
    };

    return errorKeys[error?.code] || "change_password_error_generic";
  },

  async handleSubmit(event) {
    event.preventDefault();

    if (
      this.isSubmitting ||
      !this.currentUser ||
      this.currentUser.isAnonymous ||
      !this.hasPasswordProvider()
    ) {
      return;
    }

    this.clearError();

    const state = this.getFormState();

    if (!state.currentPassword) {
      this.showError("change_password_error_current_required");
      this.elements.currentPassword.focus();
      return;
    }

    if (!state.hasMinimumLength) {
      this.showError("change_password_error_weak_password");
      this.elements.newPassword.focus();
      return;
    }

    if (!state.isDifferent) {
      this.showError("change_password_error_same_password");
      this.elements.newPassword.focus();
      return;
    }

    if (!state.passwordsMatch) {
      this.showError("change_password_error_passwords_mismatch");
      this.elements.confirmPassword.focus();
      return;
    }

    const email = this.currentUser.email;

    if (!email) {
      this.showError("change_password_error_email_missing");
      return;
    }

    this.setSubmitting(true);

    try {
      const credential = EmailAuthProvider.credential(
        email,
        state.currentPassword,
      );

      await reauthenticateWithCredential(
        this.currentUser,
        credential,
      );

      await updatePassword(
        this.currentUser,
        state.newPassword,
      );

      await recordSecurityActionSafely(
        "password_changed",
        `password-change:${this.currentUser.uid}`,
      );

      this.resetForm();

      this.showToast(
        "success",
        "change_password_toast_success_title",
        "change_password_toast_success_message",
      );
    } catch (error) {
      console.error("Password update failed.", error);

      const errorKey = this.getErrorKey(error);
      this.showError(errorKey);

      this.showToast(
        "error",
        "change_password_toast_error_title",
        errorKey,
      );
    } finally {
      this.setSubmitting(false);
    }
  },

  setFirebaseEmailLanguage() {
    const documentLanguage =
      document.documentElement.lang?.trim().toLowerCase() || "";

    auth.languageCode = documentLanguage.startsWith("ro")
      ? "ro"
      : "en";
  },

  startResetCooldown() {
    this.clearResetCooldown();
    this.resetCooldownRemaining =
      CHANGE_PASSWORD_RESET_COOLDOWN_SECONDS;
    this.updateResetButton();

    this.resetCooldownTimer = window.setInterval(() => {
      this.resetCooldownRemaining -= 1;

      if (this.resetCooldownRemaining <= 0) {
        this.clearResetCooldown();
        return;
      }

      this.updateResetButton();
    }, 1000);
  },

  clearResetCooldown() {
    if (this.resetCooldownTimer) {
      window.clearInterval(this.resetCooldownTimer);
    }

    this.resetCooldownTimer = null;
    this.resetCooldownRemaining = 0;

    if (this.root) {
      this.updateResetButton();
    }
  },

  async sendResetEmail() {
    if (
      this.isSendingReset ||
      this.resetCooldownRemaining > 0 ||
      !this.currentUser?.email ||
      this.currentUser.isAnonymous
    ) {
      return;
    }

    this.setResetSending(true);
    this.setFirebaseEmailLanguage();

    try {
      await sendPasswordResetEmail(
        auth,
        this.currentUser.email,
      );

      await recordSecurityActionSafely(
        "password_reset_requested",
        `password-reset-request:${this.currentUser.uid}`,
      );

      this.startResetCooldown();

      this.showToast(
        "success",
        "change_password_toast_reset_sent_title",
        "change_password_toast_reset_sent_message",
      );
    } catch (error) {
      console.error("Password reset email could not be sent.", error);

      this.showToast(
        "error",
        "change_password_toast_error_title",
        this.getErrorKey(error),
      );
    } finally {
      this.setResetSending(false);
    }
  },

  requestSubpageClose() {
    if (typeof window.closeSettingsSubpage === "function") {
      window.closeSettingsSubpage("password_security");
      return;
    }

    window.history.back();
  },

  requestEmailAddressPage() {
    const event = new CustomEvent("vibelink:settings-navigate", {
      detail: {
        parent: "password_security",
        page: "email_address",
      },
      cancelable: true,
    });

    window.dispatchEvent(event);
  },

  getVisibleToast() {
    return document.querySelector(".change-password-toast");
  },

  translateVisibleToast() {
    const toast = this.getVisibleToast();

    if (!toast) {
      return;
    }

    toast.querySelector(".change-password-toast__copy strong").textContent =
      this.getTranslation(toast.dataset.titleKey);

    toast.querySelector(".change-password-toast__copy span").textContent =
      this.getTranslation(toast.dataset.messageKey);

    toast.querySelector(".change-password-toast__close").setAttribute(
      "aria-label",
      this.getTranslation("change_password_toast_close"),
    );
  },

  removeToast(toast = this.getVisibleToast(), clearTimer = true) {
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
    }, 190);
  },

  showToast(type, titleKey, messageKey) {
    this.removeToast();

    const toast = document.createElement("div");
    const icon = type === "success"
      ? "fa-circle-check"
      : "fa-circle-exclamation";

    toast.className = "change-password-toast";
    toast.dataset.type = type;
    toast.dataset.titleKey = titleKey;
    toast.dataset.messageKey = messageKey;
    toast.setAttribute("role", type === "error" ? "alert" : "status");
    toast.setAttribute("aria-live", type === "error" ? "assertive" : "polite");

    toast.innerHTML = `
      <span class="change-password-toast__icon" aria-hidden="true">
        <i class="fa-solid ${icon}"></i>
      </span>

      <div class="change-password-toast__copy">
        <strong></strong>
        <span></span>
      </div>

      <button class="change-password-toast__close" type="button">
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    `;

    toast
      .querySelector(".change-password-toast__close")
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
    }, CHANGE_PASSWORD_TOAST_DURATION_MS);
  },

  handleSignedOutAccess() {
    if (this.isRedirecting) {
      return;
    }

    this.isRedirecting = true;
    this.setLoading(false);

    this.showToast(
      "error",
      "change_password_toast_session_required_title",
      "change_password_toast_session_required_message",
    );

    this.redirectTimer = window.setTimeout(() => {
      this.requestSubpageClose();
    }, CHANGE_PASSWORD_REDIRECT_DELAY_MS);
  },

  handleAuthState(user) {
    if (!user) {
      this.currentUser = null;
      this.handleSignedOutAccess();
      return;
    }

    this.currentUser = user;
    this.isRedirecting = false;

    if (user.isAnonymous) {
      this.showView("guest");
      this.setLoading(false);
      return;
    }

    if (!user.email || !this.hasPasswordProvider(user)) {
      this.showView("unavailable");
      this.setLoading(false);
      return;
    }

    this.elements.accountEmail.textContent = user.email;
    this.showView("registered");
    this.setLoading(false);
    this.updateResetButton();
  },

  handleInput() {
    this.clearError();
    this.updateRequirements();
    this.updateSubmitButton();
  },

  handleRootClick(event) {
    const passwordToggle = event.target.closest(
      "[data-password-toggle]",
    );

    if (passwordToggle) {
      this.togglePassword(passwordToggle);
      return;
    }

    if (event.target.closest("#change-password-reset-button")) {
      void this.sendResetEmail();
      return;
    }

    if (event.target.closest("#change-password-save-guest")) {
      this.requestEmailAddressPage();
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

    this.elements.form.addEventListener(
      "submit",
      (event) => {
        void this.handleSubmit(event);
      },
      {
        signal,
      },
    );

    this.elements.form.addEventListener(
      "input",
      () => {
        this.handleInput();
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
    this.handleAuthState(auth.currentUser);
  },

  init(containerId) {
    const container = document.getElementById(containerId);

    const root = container?.matches?.("#change-password")
      ? container
      : container?.querySelector?.("#change-password") ||
        document.getElementById("change-password");

    if (!root) {
      console.warn("Change Password root was not found.");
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
      console.error("Change Password structure is incomplete.");
      this.root = null;
      this.elements = {};
      return;
    }

    root.dataset.ready = "true";

    this.bindEvents();
    this.translatePage();

    this.authUnsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        this.handleAuthState(user);
      },
    );
  },

  destroy() {
    this.authUnsubscribe?.();
    this.eventController?.abort();
    this.clearResetCooldown();

    if (this.redirectTimer) {
      window.clearTimeout(this.redirectTimer);
    }

    if (this.toastTimer) {
      window.clearTimeout(this.toastTimer);
    }

    this.getVisibleToast()?.remove();
    this.root?.removeAttribute("data-ready");

    this.root = null;
    this.currentUser = null;
    this.elements = {};
    this.eventController = null;
    this.authUnsubscribe = null;
    this.resetCooldownTimer = null;
    this.toastTimer = null;
    this.redirectTimer = null;
    this.resetCooldownRemaining = 0;
    this.isSubmitting = false;
    this.isSendingReset = false;
    this.isRedirecting = false;
  },
};

export function initChangePassword(
  containerId = "settings-subpage-content",
) {
  ChangePasswordPage.init(containerId);
}

export function destroyChangePassword() {
  ChangePasswordPage.destroy();
}

window.initChangePassword = initChangePassword;
window.destroyChangePassword = destroyChangePassword;