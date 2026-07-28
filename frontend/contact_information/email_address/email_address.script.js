import {
  auth,
  db,
} from "../../login/firebase-config.js";

import {
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reload,
  sendEmailVerification,
  updateProfile,
  verifyBeforeUpdateEmail,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

import {
  doc,
  getDoc,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

const EMAIL_VERIFICATION_COOLDOWN_MS = 60000;
const EMAIL_ACCESS_REDIRECT_DELAY_MS = 260;
const EMAIL_TOAST_DURATION_MS = 5400;
const EMAIL_MINIMUM_PASSWORD_LENGTH = 6;
const EMAIL_MAXIMUM_PUBLIC_NAME_LENGTH = 50;

const EmailAddressPage = {
  root: null,
  currentUser: null,
  currentGuestName: "",
  suggestedGuestName: "",
  conversionDraft: null,
  conversionStep: 1,
  elements: {},
  eventController: null,
  authUnsubscribe: null,
  cooldownTimer: null,
  accessRedirectTimer: null,
  toastTimer: null,
  isConverting: false,
  isChangingEmail: false,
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

    this.translateVisibleToast();
    this.updatePasswordToggles();
    this.updateConversionSubmitButton();
    this.updateChangeSubmitButton();
    this.updateVerificationButton();
    this.renderDynamicValues();
  },

  cacheElements() {
    this.elements = {
      backButton: this.root.querySelector("#email-address-back"),
      infoButton: this.root.querySelector("#email-address-info-button"),
      infoTooltip: this.root.querySelector("#email-address-info-tooltip"),
      guestView: this.root.querySelector("#email-address-guest-view"),
      registeredView: this.root.querySelector("#email-address-registered-view"),
      credentialsForm: this.root.querySelector(
        "#email-address-credentials-form",
      ),
      identityForm: this.root.querySelector("#email-address-identity-form"),
      guestEmail: this.root.querySelector("#email-address-guest-email"),
      guestPassword: this.root.querySelector("#email-address-guest-password"),
      guestPasswordConfirm: this.root.querySelector(
        "#email-address-guest-password-confirm",
      ),
      credentialsError: this.root.querySelector(
        "#email-address-credentials-error",
      ),
      identityError: this.root.querySelector("#email-address-identity-error"),
      privateEmailValue: this.root.querySelector(
        "#email-address-private-email-value",
      ),
      currentNameValue: this.root.querySelector(
        "#email-address-current-name-value",
      ),
      suggestedNameValue: this.root.querySelector(
        "#email-address-suggested-name-value",
      ),
      currentNameOption: this.root.querySelector("#email-address-name-current"),
      suggestedNameOption: this.root.querySelector(
        "#email-address-name-suggested",
      ),
      stepBackButton: this.root.querySelector(
        "#email-address-step-back-button",
      ),
      continueButton: this.root.querySelector(
        "#email-address-continue-button",
      ),
      saveAccountButton: this.root.querySelector(
        "#email-address-save-account-button",
      ),
      currentEmailValue: this.root.querySelector(
        "#email-address-current-value",
      ),
      verification: this.root.querySelector("#email-address-verification"),
      emailDetail: this.root.querySelector("#email-address-email-detail"),
      emailVerification: this.root.querySelector(
        "#email-address-email-verification",
      ),
      managementActions: this.root.querySelector(
        "#email-address-management-actions",
      ),
      changeButton: this.root.querySelector("#email-address-change-button"),
      verifyButton: this.root.querySelector("#email-address-verify-button"),
      verifiedNote: this.root.querySelector("#email-address-verified-note"),
      changePanel: this.root.querySelector("#email-address-change-panel"),
      changeCloseButton: this.root.querySelector(
        "#email-address-change-close",
      ),
      changeCancelButton: this.root.querySelector(
        "#email-address-change-cancel",
      ),
      changeForm: this.root.querySelector("#email-address-change-form"),
      newEmail: this.root.querySelector("#email-address-new-email"),
      currentPassword: this.root.querySelector(
        "#email-address-current-password",
      ),
      changeError: this.root.querySelector("#email-address-change-error"),
      changeSubmitButton: this.root.querySelector(
        "#email-address-change-submit",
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
    this.elements.registeredView.hidden = view !== "registered";
  },

  setInfoTooltip(isOpen) {
    this.elements.infoTooltip.hidden = !isOpen;

    this.elements.infoButton.setAttribute(
      "aria-expanded",
      String(isOpen),
    );
  },

  toggleInfoTooltip() {
    this.setInfoTooltip(
      this.elements.infoTooltip.hidden,
    );
  },

  closeInfoTooltip() {
    if (!this.elements.infoTooltip.hidden) {
      this.setInfoTooltip(false);
    }
  },

  clearError(element) {
    if (!element) {
      return;
    }

    element.replaceChildren();
    element.hidden = true;
  },

  showError(element, key) {
    if (!element) {
      return;
    }

    element.textContent = this.getTranslation(key);
    element.hidden = false;
  },

  normalizePublicName(value) {
    return String(value || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, EMAIL_MAXIMUM_PUBLIC_NAME_LENGTH);
  },

  createSuggestedName(email) {
    const localPart = String(email || "")
      .split("@")[0]
      .split("+")[0]
      .replace(/[._-]+/g, " ")
      .replace(/[^\p{L}\p{N}\s']/gu, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (!localPart) {
      return this.currentGuestName;
    }

    const suggestion = localPart
      .split(" ")
      .filter(Boolean)
      .map((part) => {
        const firstCharacter = part.charAt(0);

        return `${firstCharacter.toLocaleUpperCase()}${part.slice(1)}`;
      })
      .join(" ");

    return (
      this.normalizePublicName(suggestion) ||
      this.currentGuestName
    );
  },

  async getGuestProfileName(user) {
    const fallbackName =
      this.normalizePublicName(user?.displayName) ||
      this.getTranslation("email_address_guest_default_name");

    if (!user?.uid) {
      return fallbackName;
    }

    const references = [
      doc(db, "users_profile", user.uid),
      doc(db, "home", user.uid),
    ];

    try {
      const results = await Promise.allSettled(
        references.map((reference) => getDoc(reference)),
      );

      for (const result of results) {
        if (
          result.status !== "fulfilled" ||
          !result.value.exists()
        ) {
          continue;
        }

        const profileName = this.normalizePublicName(
          result.value.data()?.name,
        );

        if (profileName) {
          return profileName;
        }
      }
    } catch (error) {
      console.error("Guest profile name could not be loaded.", error);
    }

    return fallbackName;
  },

  renderDynamicValues() {
    if (!this.root || !this.hasRequiredStructure()) {
      return;
    }

    this.elements.currentNameValue.textContent =
      this.currentGuestName ||
      this.getTranslation("email_address_guest_default_name");

    this.elements.suggestedNameValue.textContent =
      this.suggestedGuestName ||
      this.currentGuestName ||
      this.getTranslation("email_address_guest_default_name");

    this.elements.privateEmailValue.textContent =
      this.conversionDraft?.email ||
      this.getTranslation("email_address_missing_value");

    if (
      this.currentUser &&
      !this.currentUser.isAnonymous
    ) {
      const email =
        this.currentUser.email ||
        this.getTranslation("email_address_missing_value");

      this.elements.currentEmailValue.textContent = email;
      this.elements.emailDetail.textContent = email;

      this.renderVerification(
        Boolean(this.currentUser.emailVerified),
      );
    }
  },

  renderVerification(isVerified) {
    const statusKey = isVerified
      ? "email_address_status_verified"
      : "email_address_status_unverified";

    this.elements.verification.classList.toggle(
      "is-verified",
      isVerified,
    );

    this.elements.verification.classList.toggle(
      "is-unverified",
      !isVerified,
    );

    this.elements.verification.querySelector("span").textContent =
      this.getTranslation(statusKey);

    this.elements.emailVerification.textContent =
      this.getTranslation(statusKey);

    this.elements.verifiedNote.hidden = !isVerified;
    this.elements.verifyButton.hidden = isVerified;
  },

  renderConversionStep() {
    const isFirstStep = this.conversionStep === 1;

    this.elements.credentialsForm.hidden = !isFirstStep;
    this.elements.identityForm.hidden = isFirstStep;

    this.root
      .querySelectorAll("[data-conversion-step-indicator]")
      .forEach((indicator) => {
        const step = Number(
          indicator.dataset.conversionStepIndicator,
        );

        indicator.classList.toggle(
          "is-active",
          step === this.conversionStep,
        );

        indicator.classList.toggle(
          "is-complete",
          step < this.conversionStep,
        );
      });

    if (!isFirstStep) {
      this.renderDynamicValues();
    }
  },

  setConversionStep(step, focusTarget = null) {
    this.conversionStep = step === 2 ? 2 : 1;
    this.renderConversionStep();

    window.requestAnimationFrame(() => {
      focusTarget?.focus?.({
        preventScroll: true,
      });
    });
  },

  updatePasswordToggles() {
    this.root
      ?.querySelectorAll("[data-password-toggle]")
      .forEach((button) => {
        const input = this.root.querySelector(
          `#${button.dataset.passwordToggle}`,
        );

        if (!input) {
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
      });
  },

  togglePassword(button) {
    const input = this.root.querySelector(
      `#${button.dataset.passwordToggle}`,
    );

    if (!input) {
      return;
    }

    input.type =
      input.type === "password"
        ? "text"
        : "password";

    this.updatePasswordToggles();
  },

  resetPasswordVisibility() {
    [
      this.elements.guestPassword,
      this.elements.guestPasswordConfirm,
      this.elements.currentPassword,
    ].forEach((input) => {
      input.type = "password";
    });

    this.updatePasswordToggles();
  },

  validateCredentialsStep() {
    const email = this.elements.guestEmail.value.trim();
    const password = this.elements.guestPassword.value;
    const passwordConfirmation =
      this.elements.guestPasswordConfirm.value;

    this.clearError(this.elements.credentialsError);

    if (
      !email ||
      !this.elements.guestEmail.validity.valid
    ) {
      this.showError(
        this.elements.credentialsError,
        "email_address_error_invalid_email",
      );

      this.elements.guestEmail.focus();
      return null;
    }

    if (!password) {
      this.showError(
        this.elements.credentialsError,
        "email_address_error_new_password_required",
      );

      this.elements.guestPassword.focus();
      return null;
    }

    if (password.length < EMAIL_MINIMUM_PASSWORD_LENGTH) {
      this.showError(
        this.elements.credentialsError,
        "email_address_error_weak_password",
      );

      this.elements.guestPassword.focus();
      return null;
    }

    if (password !== passwordConfirmation) {
      this.showError(
        this.elements.credentialsError,
        "email_address_error_password_mismatch",
      );

      this.elements.guestPasswordConfirm.focus();
      return null;
    }

    return {
      email,
      password,
    };
  },

  handleCredentialsSubmit(event) {
    event.preventDefault();

    if (
      this.isConverting ||
      !this.currentUser?.isAnonymous
    ) {
      return;
    }

    const draft = this.validateCredentialsStep();

    if (!draft) {
      return;
    }

    this.conversionDraft = draft;

    this.suggestedGuestName =
      this.createSuggestedName(draft.email);

    this.elements.currentNameOption.checked = true;
    this.elements.suggestedNameOption.checked = false;

    this.clearError(this.elements.identityError);

    this.setConversionStep(
      2,
      this.elements.currentNameOption,
    );
  },

  returnToCredentialsStep() {
    if (this.isConverting) {
      return;
    }

    this.clearError(this.elements.identityError);

    this.setConversionStep(
      1,
      this.elements.guestEmail,
    );
  },

  getSelectedPublicName() {
    const selectedOption = this.root.querySelector(
      'input[name="guestPublicName"]:checked',
    );

    return selectedOption?.value === "suggested"
      ? this.suggestedGuestName
      : this.currentGuestName;
  },

  setConversionSubmitting(isSubmitting) {
    this.isConverting = isSubmitting;

    [
      this.elements.guestEmail,
      this.elements.guestPassword,
      this.elements.guestPasswordConfirm,
      this.elements.currentNameOption,
      this.elements.suggestedNameOption,
      this.elements.stepBackButton,
    ].forEach((element) => {
      element.disabled = isSubmitting;
    });

    this.root
      .querySelectorAll(
        '[data-password-toggle^="email-address-guest-"]',
      )
      .forEach((button) => {
        button.disabled = isSubmitting;
      });

    this.updateConversionSubmitButton();
  },

  updateConversionSubmitButton() {
    const button = this.elements.saveAccountButton;

    if (!button) {
      return;
    }

    button.disabled = this.isConverting;

    button.querySelector("span").textContent =
      this.getTranslation(
        this.isConverting
          ? "email_address_save_account_saving"
          : "email_address_save_account_button",
      );

    button.querySelector("i").className =
      this.isConverting
        ? "fa-solid fa-circle-notch fa-spin"
        : "fa-solid fa-user-check";
  },

  async syncPublicName(user, publicName) {
    const normalizedName =
      this.normalizePublicName(publicName);

    if (
      !normalizedName ||
      normalizedName === this.currentGuestName
    ) {
      return;
    }

    await updateProfile(user, {
      displayName: normalizedName,
    });

    const batch = writeBatch(db);

    batch.set(
      doc(db, "users_profile", user.uid),
      {
        name: normalizedName,
      },
      {
        merge: true,
      },
    );

    batch.set(
      doc(db, "home", user.uid),
      {
        name: normalizedName,
      },
      {
        merge: true,
      },
    );

    await batch.commit();
  },

  isEmailCollision(error) {
    return [
      "auth/email-already-in-use",
      "auth/credential-already-in-use",
    ].includes(error?.code);
  },

  async handleIdentitySubmit(event) {
    event.preventDefault();

    if (
      this.isConverting ||
      !this.currentUser?.isAnonymous ||
      !this.conversionDraft
    ) {
      return;
    }

    this.clearError(this.elements.identityError);
    this.setConversionSubmitting(true);

    const anonymousUser = this.currentUser;

    const selectedPublicName =
      this.getSelectedPublicName();

    let linkedUser = null;
    let profileSyncFailed = false;
    let verificationFailed = false;

    try {
      const credential = EmailAuthProvider.credential(
        this.conversionDraft.email,
        this.conversionDraft.password,
      );

      const userCredential = await linkWithCredential(
        anonymousUser,
        credential,
      );

      linkedUser = userCredential.user;
      this.currentUser = linkedUser;

      try {
        await this.syncPublicName(
          linkedUser,
          selectedPublicName,
        );
      } catch (error) {
        profileSyncFailed = true;

        console.error(
          "The linked account name could not be synchronized.",
          error,
        );
      }

      try {
        await sendEmailVerification(linkedUser);
        this.startVerificationCooldown(linkedUser);
      } catch (error) {
        verificationFailed = true;

        console.error(
          "The account was linked, but verification could not be sent.",
          error,
        );
      }

      await reload(linkedUser);

      await this.applyRegisteredUser(
        auth.currentUser || linkedUser,
      );

      if (profileSyncFailed && verificationFailed) {
        this.showToast(
          "warning",
          "email_address_toast_account_saved_warning_title",
          "email_address_toast_account_saved_warning_message",
        );
      } else if (profileSyncFailed) {
        this.showToast(
          "warning",
          "email_address_toast_name_sync_warning_title",
          "email_address_toast_name_sync_warning_message",
        );
      } else if (verificationFailed) {
        this.showToast(
          "warning",
          "email_address_toast_verification_warning_title",
          "email_address_toast_verification_warning_message",
        );
      } else {
        this.showToast(
          "success",
          "email_address_toast_account_saved_title",
          "email_address_toast_account_saved_message",
        );
      }
    } catch (error) {
      console.error("Guest account conversion failed.", error);

      if (linkedUser) {
        await this.applyRegisteredUser(linkedUser);

        this.showToast(
          "warning",
          "email_address_toast_account_saved_warning_title",
          "email_address_toast_account_saved_warning_message",
        );
      } else if (this.isEmailCollision(error)) {
        this.setConversionStep(
          1,
          this.elements.guestEmail,
        );

        this.showError(
          this.elements.credentialsError,
          "email_address_error_email_in_use",
        );
      } else {
        this.showError(
          this.elements.identityError,
          this.getErrorKey(error),
        );
      }
    } finally {
      this.setConversionSubmitting(false);
    }
  },

  getCooldownStorageKey(user = this.currentUser) {
    return `vibelink_email_verification_cooldown_${
      user?.uid || "guest"
    }`;
  },

  getCooldownEnd(user = this.currentUser) {
    const storedValue = Number(
      sessionStorage.getItem(
        this.getCooldownStorageKey(user),
      ),
    );

    return Number.isFinite(storedValue)
      ? storedValue
      : 0;
  },

  startVerificationCooldown(user = this.currentUser) {
    const cooldownEnd =
      Date.now() + EMAIL_VERIFICATION_COOLDOWN_MS;

    sessionStorage.setItem(
      this.getCooldownStorageKey(user),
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

    if (
      !button ||
      !this.currentUser ||
      this.currentUser.isAnonymous
    ) {
      return;
    }

    this.clearCooldownTimer();

    if (this.currentUser.emailVerified) {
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

  async sendVerification() {
    if (
      this.isSendingVerification ||
      !this.currentUser ||
      this.currentUser.isAnonymous ||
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
      console.error("Email verification failed.", error);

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

  openChangePanel() {
    if (
      this.isChangingEmail ||
      !this.currentUser ||
      this.currentUser.isAnonymous
    ) {
      return;
    }

    this.clearError(this.elements.changeError);
    this.elements.changeForm.reset();
    this.resetPasswordVisibility();

    this.elements.managementActions.hidden = true;
    this.elements.changePanel.hidden = false;

    window.requestAnimationFrame(() => {
      this.elements.newEmail.focus({
        preventScroll: true,
      });
    });
  },

  closeChangePanel(restoreFocus = true) {
    if (
      this.elements.changePanel.hidden ||
      this.isChangingEmail
    ) {
      return;
    }

    this.elements.changePanel.hidden = true;
    this.elements.managementActions.hidden = false;
    this.elements.changeForm.reset();

    this.clearError(this.elements.changeError);
    this.resetPasswordVisibility();

    if (restoreFocus) {
      this.elements.changeButton.focus({
        preventScroll: true,
      });
    }
  },

  validateChangeForm(newEmail, currentPassword) {
    this.clearError(this.elements.changeError);

    if (
      !newEmail ||
      !this.elements.newEmail.validity.valid
    ) {
      this.showError(
        this.elements.changeError,
        "email_address_error_invalid_email",
      );

      this.elements.newEmail.focus();
      return false;
    }

    if (
      newEmail.toLowerCase() ===
      (this.currentUser?.email || "").toLowerCase()
    ) {
      this.showError(
        this.elements.changeError,
        "email_address_error_same_email",
      );

      this.elements.newEmail.focus();
      return false;
    }

    if (!currentPassword) {
      this.showError(
        this.elements.changeError,
        "email_address_error_password_required",
      );

      this.elements.currentPassword.focus();
      return false;
    }

    return true;
  },

  setChangeSubmitting(isSubmitting) {
    this.isChangingEmail = isSubmitting;

    [
      this.elements.newEmail,
      this.elements.currentPassword,
      this.elements.changeCloseButton,
      this.elements.changeCancelButton,
    ].forEach((element) => {
      element.disabled = isSubmitting;
    });

    const passwordToggle = this.root.querySelector(
      '[data-password-toggle="email-address-current-password"]',
    );

    if (passwordToggle) {
      passwordToggle.disabled = isSubmitting;
    }

    this.updateChangeSubmitButton();
  },

  updateChangeSubmitButton() {
    const button = this.elements.changeSubmitButton;

    if (!button) {
      return;
    }

    button.disabled = this.isChangingEmail;

    button.querySelector("span").textContent =
      this.getTranslation(
        this.isChangingEmail
          ? "email_address_change_submit_sending"
          : "email_address_change_submit_button",
      );

    button.querySelector("i").className =
      this.isChangingEmail
        ? "fa-solid fa-circle-notch fa-spin"
        : "fa-solid fa-paper-plane";
  },

  async handleChangeSubmit(event) {
    event.preventDefault();

    if (
      this.isChangingEmail ||
      !this.currentUser?.email ||
      this.currentUser.isAnonymous
    ) {
      return;
    }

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

    this.setChangeSubmitting(true);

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

      this.setChangeSubmitting(false);
      this.closeChangePanel(true);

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

      this.setChangeSubmitting(false);

      this.showError(
        this.elements.changeError,
        this.getErrorKey(error),
      );
    }
  },

  getErrorKey(error) {
    const errorKeys = {
      "auth/invalid-email":
        "email_address_error_invalid_email",

      "auth/email-already-in-use":
        "email_address_error_email_in_use",

      "auth/credential-already-in-use":
        "email_address_error_email_in_use",

      "auth/weak-password":
        "email_address_error_weak_password",

      "auth/password-does-not-meet-requirements":
        "email_address_error_weak_password",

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

  getVisibleToast() {
    return document.querySelector(
      ".email-address-toast",
    );
  },

  translateVisibleToast() {
    const toast = this.getVisibleToast();

    if (!toast) {
      return;
    }

    toast.querySelector(
      ".email-address-toast__copy strong",
    ).textContent = this.getTranslation(
      toast.dataset.titleKey,
    );

    toast.querySelector(
      ".email-address-toast__copy span",
    ).textContent = this.getTranslation(
      toast.dataset.messageKey,
    );

    toast.querySelector(
      ".email-address-toast__close",
    ).setAttribute(
      "aria-label",
      this.getTranslation(
        "email_address_toast_close",
      ),
    );
  },

  removeToast(
    toast = this.getVisibleToast(),
    clearTimer = true,
  ) {
    if (!toast) {
      return;
    }

    if (
      clearTimer &&
      this.toastTimer
    ) {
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
          : "fa-triangle-exclamation";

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
      .querySelector(
        ".email-address-toast__close",
      )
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

  resetConversionState() {
    this.conversionDraft = null;
    this.conversionStep = 1;
    this.suggestedGuestName = "";

    this.elements.credentialsForm.reset();
    this.elements.identityForm.reset();
    this.elements.currentNameOption.checked = true;

    this.clearError(
      this.elements.credentialsError,
    );

    this.clearError(
      this.elements.identityError,
    );

    this.resetPasswordVisibility();
    this.renderConversionStep();
  },

  async applyAnonymousUser(user) {
    const revision = ++this.syncRevision;

    this.currentUser = user;
    this.isRedirectingAccess = false;

    this.showView("guest");
    this.setLoading(false);

    const guestName =
      await this.getGuestProfileName(user);

    if (
      revision !== this.syncRevision ||
      !this.root ||
      this.currentUser?.uid !== user.uid
    ) {
      return;
    }

    this.currentGuestName = guestName;
    this.renderDynamicValues();
  },

  async applyRegisteredUser(user) {
    ++this.syncRevision;

    this.currentUser = user;
    this.currentGuestName = "";
    this.suggestedGuestName = "";
    this.isRedirectingAccess = false;

    this.resetConversionState();
    this.showView("registered");
    this.setLoading(false);
    this.renderDynamicValues();
    this.updateVerificationButton();
  },

  async refreshUser() {
    if (!this.currentUser) {
      return;
    }

    const user = this.currentUser;

    try {
      await reload(user);

      if (!this.root) {
        return;
      }

      const refreshedUser =
        auth.currentUser || user;

      if (refreshedUser.isAnonymous) {
        await this.applyAnonymousUser(
          refreshedUser,
        );
      } else {
        await this.applyRegisteredUser(
          refreshedUser,
        );
      }
    } catch (error) {
      console.error(
        "Email address refresh failed.",
        error,
      );
    }
  },

  requestSubpageClose() {
    if (
      typeof window.closeSettingsSubpage ===
      "function"
    ) {
      window.closeSettingsSubpage(
        "contact_information",
      );

      return;
    }

    this.elements.backButton?.click();
  },

  handleSignedOutAccess() {
    if (this.isRedirectingAccess) {
      return;
    }

    this.isRedirectingAccess = true;
    this.setLoading(false);

    this.showToast(
      "error",
      "email_address_toast_session_required_title",
      "email_address_toast_session_required_message",
    );

    this.accessRedirectTimer =
      window.setTimeout(() => {
        this.requestSubpageClose();
      }, EMAIL_ACCESS_REDIRECT_DELAY_MS);
  },

  async handleAuthState(user) {
    if (!user) {
      this.currentUser = null;
      this.handleSignedOutAccess();
      return;
    }

    if (user.isAnonymous) {
      await this.applyAnonymousUser(user);
      return;
    }

    await this.applyRegisteredUser(user);
    void this.refreshUser();
  },

  handleRootClick(event) {
    if (
      event.target.closest(
        "#email-address-info-button",
      )
    ) {
      this.toggleInfoTooltip();
      return;
    }

    const passwordToggle =
      event.target.closest(
        "[data-password-toggle]",
      );

    if (passwordToggle) {
      this.togglePassword(passwordToggle);
      return;
    }

    if (
      event.target.closest(
        "#email-address-step-back-button",
      )
    ) {
      this.returnToCredentialsStep();
      return;
    }

    if (
      event.target.closest(
        "#email-address-change-button",
      )
    ) {
      this.openChangePanel();
      return;
    }

    if (
      event.target.closest(
        "#email-address-change-close, #email-address-change-cancel",
      )
    ) {
      this.closeChangePanel(true);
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

  handleKeydown(event) {
    if (
      event.key === "Escape" &&
      !this.elements.infoTooltip.hidden
    ) {
      event.preventDefault();
      this.closeInfoTooltip();

      this.elements.infoButton.focus({
        preventScroll: true,
      });

      return;
    }

    if (
      event.key === "Escape" &&
      !this.elements.changePanel.hidden
    ) {
      event.preventDefault();
      this.closeChangePanel(true);
    }
  },

  bindEvents() {
    this.eventController =
      new AbortController();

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

    this.elements.credentialsForm.addEventListener(
      "submit",
      (event) => {
        this.handleCredentialsSubmit(event);
      },
      {
        signal,
      },
    );

    this.elements.identityForm.addEventListener(
      "submit",
      (event) => {
        void this.handleIdentitySubmit(event);
      },
      {
        signal,
      },
    );

    this.elements.changeForm.addEventListener(
      "submit",
      (event) => {
        void this.handleChangeSubmit(event);
      },
      {
        signal,
      },
    );

    document.addEventListener(
      "click",
      (event) => {
        if (
          !event.target.closest(
            ".email-address__info",
          )
        ) {
          this.closeInfoTooltip();
        }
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

    this.bindEvents();
    this.translatePage();

    this.authUnsubscribe =
      onAuthStateChanged(
        auth,
        (user) => {
          void this.handleAuthState(user);
        },
      );
  },

  destroy() {
    this.syncRevision += 1;
    this.clearCooldownTimer();

    if (this.accessRedirectTimer) {
      window.clearTimeout(
        this.accessRedirectTimer,
      );
    }

    this.authUnsubscribe?.();
    this.eventController?.abort();
    this.root?.removeAttribute("data-ready");

    this.root = null;
    this.currentUser = null;
    this.currentGuestName = "";
    this.suggestedGuestName = "";
    this.conversionDraft = null;
    this.conversionStep = 1;
    this.elements = {};
    this.eventController = null;
    this.authUnsubscribe = null;
    this.cooldownTimer = null;
    this.accessRedirectTimer = null;
    this.toastTimer = null;
    this.isConverting = false;
    this.isChangingEmail = false;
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