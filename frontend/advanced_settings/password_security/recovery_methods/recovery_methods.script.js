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
  doc,
  onSnapshot,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

import {
  beginResolverPhoneChallenge,
  createInvisibleRecaptcha,
  createMultiFactorResolver,
  getResolverFactors,
  isMultiFactorRequiredError,
  resolvePhoneChallenge,
  resolveTotpChallenge,
} from "../two_step_verification/two_step_verification.firebase.js";

import {
  preloadRecoveryMethods,
  readPreloadedRecoveryMethods,
  getStoredSecuritySessionContext,
  setSecuritySessionReplacementInProgress,
  syncSecuritySession,
  updatePreloadedRecoveryMethods,
} from "../../../security_alerts.bootstrap.js";

const REGION = "us-central1";
const functions = getFunctions(app, REGION);
const regenerateCodes = httpsCallable(functions, "regenerateRecoveryCodes");
const disableCodes = httpsCallable(functions, "disableRecoveryCodes");
const decideTrustedRecovery = httpsCallable(
  functions,
  "decideTrustedSessionRecovery",
);

const RecoveryMethodsPage = {
  root: null,
  user: null,
  overview: null,
  action: "",
  codes: [],
  busy: false,
  authUnsubscribe: null,
  stateUnsubscribe: null,
  stateUid: "",
  observedRevision: 0,
  loadPromise: null,
  events: null,
  toastTimer: null,
  resolver: null,
  resolverFactor: null,
  resolverVerificationId: "",
  recaptcha: null,
  sessionRefreshPromise: null,
  lastFocusedElement: null,
  loadingTimer: null,

  text(key, fallback = "") {
    const value = window.LanguageProvider?.getText?.(key);
    return typeof value === "string" && value !== key
      ? value
      : fallback || key;
  },

  focusWithoutScroll(element) {
    if (!element?.isConnected) return;

    try {
      element.focus({ preventScroll: true });
    } catch (error) {
      element.focus();
    }
  },

  rememberFocus() {
    const activeElement = document.activeElement;
    this.lastFocusedElement = activeElement instanceof HTMLElement
      ? activeElement
      : null;
  },

  restoreFocus() {
    const target = this.lastFocusedElement;
    this.lastFocusedElement = null;
    this.focusWithoutScroll(target);
  },

  cacheElements() {
    const query = (selector) => this.root.querySelector(selector);
    this.elements = {
      states: Array.from(this.root.querySelectorAll("[data-recovery-settings-state]")),
      summaryTitle: query("[data-recovery-summary-title]"),
      summaryBody: query("[data-recovery-summary-body]"),
      score: query("[data-recovery-score]"),
      emailStatus: query("[data-recovery-email-status]"),
      emailDestination: query("[data-recovery-email-destination]"),
      codesStatus: query("[data-recovery-codes-status]"),
      codesRemaining: query("[data-recovery-codes-remaining]"),
      generateLabel: query("[data-recovery-generate-label]"),
      disableButton: query("[data-recovery-settings-action='disable-codes']"),
      mfaStatus: query("[data-recovery-mfa-status]"),
      mfaBody: query("[data-recovery-mfa-body]"),
      trustedStatus: query("[data-recovery-trusted-status]"),
      trustedList: query("[data-recovery-trusted-list]"),
      providerStatus: query("[data-recovery-provider-status]"),
      contactsStatus: query("[data-recovery-contacts-status]"),
      dialog: query("[data-recovery-dialog]"),
      dialogTitle: query("[data-recovery-dialog-title]"),
      dialogBody: query("[data-recovery-dialog-body]"),
      dialogForm: query("[data-recovery-dialog-form]"),
      password: query("#recovery-methods-password"),
      dialogError: query("[data-recovery-dialog-error]"),
      dialogConfirm: query("[data-recovery-dialog-confirm]"),
      mfaForm: query("[data-recovery-mfa-form]"),
      mfaDescription: query("[data-recovery-mfa-description]"),
      mfaCode: query("#recovery-methods-mfa-code"),
      mfaError: query("[data-recovery-mfa-error]"),
      mfaConfirm: query("[data-recovery-mfa-confirm]"),
      codesDialog: query("[data-recovery-codes-dialog]"),
      codeGrid: query("[data-recovery-code-grid]"),
      toast: query("[data-recovery-settings-toast]"),
      toastMessage: query("[data-recovery-settings-toast-message]"),
    };
  },

  showState(name) {
    this.elements.states.forEach((element) => {
      const isActive = element.dataset.recoverySettingsState === name;
      element.hidden = !isActive;
    });

    this.root.setAttribute("aria-busy", String(name === "loading"));
  },

  readCache(uid, options = {}) {
    return readPreloadedRecoveryMethods(
      uid,
      options,
    );
  },

  writeCache(uid, overview) {
    updatePreloadedRecoveryMethods(
      uid,
      overview,
    );
  },

  render() {
    if (!this.overview) return;
    const emailReady = Boolean(this.overview.email?.configured);
    const codesReady = Boolean(this.overview.recoveryCodes?.configured);
    const phoneReady = Boolean(this.overview.phone?.availableForRecovery);
    const mfaReady = Boolean(this.overview.authenticator?.configured);
    const contactsReady = Boolean(this.overview.adapters?.recoveryContacts);
    const configuredCount = [emailReady, codesReady, phoneReady, contactsReady].filter(Boolean).length;
    const statusOn = this.text("recovery_methods_status_on", "Ready");
    const statusOff = this.text("recovery_methods_status_off", "Not configured");

    this.observedRevision = Math.max(
      this.observedRevision,
      Number(this.overview.revision || 0),
    );

    this.elements.score.textContent = String(configuredCount);
    this.elements.summaryTitle.textContent = this.text(
      configuredCount >= 2
        ? "recovery_methods_summary_ready_title"
        : "recovery_methods_summary_action_title",
      configuredCount >= 2
        ? "Your account has recovery protection"
        : "Add another recovery method",
    );
    this.elements.summaryBody.textContent = this.text(
      configuredCount >= 2
        ? "recovery_methods_summary_ready_body"
        : "recovery_methods_summary_action_body",
      configuredCount >= 2
        ? "You have more than one way to regain access."
        : "Recovery codes protect you when your email is unavailable.",
    );

    this.elements.emailStatus.textContent = emailReady ? statusOn : statusOff;
    this.elements.emailStatus.classList.toggle("is-off", !emailReady);
    this.elements.emailDestination.textContent = this.overview.email?.destination || "—";

    this.elements.codesStatus.textContent = codesReady ? statusOn : statusOff;
    this.elements.codesStatus.classList.toggle("is-off", !codesReady);
    this.elements.codesRemaining.textContent = String(this.overview.recoveryCodes?.remaining || 0);
    this.elements.generateLabel.textContent = this.text(
      codesReady ? "recovery_methods_regenerate_codes" : "recovery_methods_generate_codes",
      codesReady ? "Generate new codes" : "Generate codes",
    );
    this.elements.disableButton.hidden = !codesReady;

    this.elements.mfaStatus.textContent = mfaReady ? statusOn : statusOff;
    this.elements.mfaStatus.classList.toggle("is-off", !mfaReady);
    this.elements.mfaBody.textContent = this.text(
      mfaReady ? "recovery_methods_mfa_on_body" : "recovery_methods_mfa_off_body",
      mfaReady
        ? "A second verification factor protects account sign-in."
        : "Enable a second verification factor after preparing recovery codes.",
    );
    this.renderTrustedRequests();

    this.elements.contactsStatus.textContent = contactsReady ? statusOn : statusOff;
    this.elements.contactsStatus.classList.toggle("is-off", !contactsReady);

    const identityProviderReady = Boolean(
      this.overview.adapters?.videoSelfie ||
      this.overview.adapters?.identityDocument,
    );
    this.elements.providerStatus.textContent = this.text(
      identityProviderReady
        ? "recovery_methods_status_on"
        : "recovery_methods_provider_setup_required",
      identityProviderReady ? "Ready" : "Setup required",
    );
    this.elements.providerStatus.classList.toggle(
      "is-off",
      !identityProviderReady,
    );
    this.showState("content");
  },

  renderTrustedRequests() {
    const requests = Array.isArray(this.overview?.trustedSessionRequests)
      ? this.overview.trustedSessionRequests
      : [];
    this.elements.trustedStatus.textContent = requests.length
      ? String(requests.length)
      : this.text("recovery_methods_trusted_clear", "Clear");
    this.elements.trustedStatus.classList.toggle("is-off", !requests.length);
    this.elements.trustedList.replaceChildren();

    if (!requests.length) {
      const empty = document.createElement("p");
      empty.className = "recovery-methods__trusted-empty";
      empty.textContent = this.text(
        "recovery_methods_trusted_empty",
        "There are no recovery requests waiting for this account.",
      );
      this.elements.trustedList.appendChild(empty);
      return;
    }

    requests.forEach((request) => {
      const card = document.createElement("article");
      card.className = "recovery-methods__trusted-request";
      const copy = document.createElement("div");
      const title = document.createElement("strong");
      const body = document.createElement("small");
      const actions = document.createElement("div");
      const reject = document.createElement("button");
      const approve = document.createElement("button");

      title.textContent = this.text(
        "recovery_methods_trusted_request_title",
        "Account recovery requested",
      );
      body.textContent = this.text(
        "recovery_methods_trusted_request_body",
        "Approve only if you started the recovery flow on another device.",
      );
      reject.type = "button";
      reject.className = "recovery-methods__button";
      reject.dataset.recoveryTrustedDecision = "reject";
      reject.dataset.recoveryCaseId = String(request.caseId || "");
      reject.textContent = this.text("recovery_methods_trusted_reject", "Reject");
      approve.type = "button";
      approve.className = "recovery-methods__button recovery-methods__button--primary";
      approve.dataset.recoveryTrustedDecision = "approve";
      approve.dataset.recoveryCaseId = String(request.caseId || "");
      approve.textContent = this.text("recovery_methods_trusted_approve", "Approve");
      copy.append(title, body);
      actions.className = "recovery-methods__trusted-actions";
      actions.append(reject, approve);
      card.append(copy, actions);
      this.elements.trustedList.appendChild(card);
    });
  },

  async decideTrustedRequest(button) {
    if (this.busy || !this.user?.uid) return;
    const caseId = String(button.dataset.recoveryCaseId || "");
    const decision = String(button.dataset.recoveryTrustedDecision || "");
    const session = getStoredSecuritySessionContext(this.user);

    if (!caseId || !["approve", "reject"].includes(decision)) return;

    this.busy = true;
    button.disabled = true;

    try {
      await decideTrustedRecovery({
        caseId,
        decision,
        currentSessionId: session.sessionId,
        installationId: session.installationId,
      });
      this.showToast(
        decision === "approve"
          ? "recovery_methods_trusted_approved"
          : "recovery_methods_trusted_rejected",
        decision === "approve"
          ? "Recovery approved from this trusted device."
          : "Recovery request rejected.",
      );
      this.overview.trustedSessionRequests = (
        this.overview.trustedSessionRequests || []
      ).filter((request) => request.caseId !== caseId);
      this.writeCache(this.user.uid, this.overview);
      this.renderTrustedRequests();
    } catch (error) {
      console.error("Trusted recovery decision failed.", error);
      this.showToast(
        "recovery_methods_trusted_error",
        "This recovery request could not be updated.",
        true,
      );
    } finally {
      this.busy = false;
      button.disabled = false;
    }
  },

  async load({ preserve = false, force = false } = {}) {
    if (!this.user?.uid || this.busy) return;

    if (this.loadPromise) {
      return this.loadPromise;
    }

    const requestUid = this.user.uid;
    const cached = !force
      ? this.readCache(requestUid)
      : null;

    if (cached) {
      window.clearTimeout(this.loadingTimer);
      this.loadingTimer = null;
      this.overview = cached;
      this.render();
      return cached;
    }

    if (!preserve && !this.overview) {
      window.clearTimeout(this.loadingTimer);
      this.root.setAttribute("aria-busy", "true");
      this.loadingTimer = window.setTimeout(() => {
        if (this.root && !this.overview && this.loadPromise) {
          this.showState("loading");
        }
      }, 320);
    }

    const request = preloadRecoveryMethods(
      this.user,
      { force },
    )
      .then((overview) => {
        if (this.user?.uid !== requestUid || !this.root) {
          return null;
        }

        this.overview = overview || {};
        this.writeCache(requestUid, this.overview);
        this.render();
        return this.overview;
      })
      .catch((error) => {
        console.error("Recovery settings could not be loaded.", error);

        if (this.user?.uid === requestUid && !this.overview) {
          this.showState("error");
        }

        return null;
      })
      .finally(() => {
        window.clearTimeout(this.loadingTimer);
        this.loadingTimer = null;

        if (this.loadPromise === request) {
          this.loadPromise = null;
        }
      });

    this.loadPromise = request;
    return request;
  },

  translate() {
    window.LanguageProvider?.translatePage?.(this.root);
    if (this.overview) this.render();
  },

  openDialog(action) {
    if (this.busy || !this.user?.email) return;
    this.rememberFocus();
    this.action = action;
    this.resolver = null;
    this.resolverFactor = null;
    this.resolverVerificationId = "";
    this.elements.password.value = "";
    this.elements.password.type = "password";
    this.elements.dialogError.hidden = true;
    this.elements.mfaError.hidden = true;
    this.elements.dialogForm.hidden = false;
    this.elements.mfaForm.hidden = true;
    this.elements.dialogTitle.textContent = this.text(
      action === "disable"
        ? "recovery_methods_disable_dialog_title"
        : "recovery_methods_generate_dialog_title",
      action === "disable" ? "Disable recovery codes?" : "Confirm before generating codes",
    );
    this.elements.dialogBody.textContent = this.text(
      action === "disable"
        ? "recovery_methods_disable_dialog_body"
        : "recovery_methods_generate_dialog_body",
      "Enter your password to confirm this protected change.",
    );
    this.elements.dialogConfirm.textContent = this.text(
      action === "disable"
        ? "recovery_methods_disable_codes"
        : "recovery_methods_confirm_generate",
      action === "disable" ? "Disable codes" : "Continue",
    );
    this.elements.dialog.hidden = false;
    this.focusWithoutScroll(this.elements.password);
  },

  closeDialog() {
    if (this.busy) return;
    this.elements.dialog.hidden = true;
    this.action = "";
    this.resolver = null;
    this.resolverFactor = null;
    this.resolverVerificationId = "";
    this.recaptcha?.clear?.();
    this.recaptcha = null;
    setSecuritySessionReplacementInProgress(false);
    this.restoreFocus();
  },

  setDialogError(element, key, fallback) {
    element.textContent = this.text(key, fallback);
    element.hidden = false;
  },

  setActionBusy(isBusy) {
    this.busy = Boolean(isBusy);
    const isGenerating = this.action !== "disable";

    this.root.classList.toggle("is-busy", this.busy);
    this.elements.dialog.setAttribute("aria-busy", String(this.busy));
    this.elements.password.disabled = this.busy;
    this.elements.mfaCode.disabled = this.busy;
    this.elements.dialogConfirm.closest("button").disabled = this.busy;
    this.elements.mfaConfirm.disabled = this.busy;
    this.root
      .querySelectorAll("[data-recovery-dialog-close]")
      .forEach((button) => {
        button.disabled = this.busy;
      });

    if (this.busy) {
      this.elements.dialogConfirm.textContent = this.text(
        isGenerating
          ? "recovery_methods_generating_codes"
          : "recovery_methods_disabling_codes",
        isGenerating ? "Generating codes…" : "Disabling codes…",
      );
    } else {
      this.elements.dialogConfirm.textContent = this.text(
        this.action === "disable"
          ? "recovery_methods_disable_codes"
          : "recovery_methods_confirm_generate",
        this.action === "disable" ? "Disable codes" : "Generate securely",
      );
    }
  },

  refreshSecuritySessionAfterProtectedAction() {
    const user = this.user;

    if (!user?.uid) {
      setSecuritySessionReplacementInProgress(false);
      return;
    }

    const refreshPromise = syncSecuritySession(user, { force: true })
      .catch((error) => {
        console.warn("Recovery settings session refresh was deferred.", error);
      })
      .finally(() => {
        if (this.sessionRefreshPromise === refreshPromise) {
          this.sessionRefreshPromise = null;
          setSecuritySessionReplacementInProgress(false);
        }
      });

    this.sessionRefreshPromise = refreshPromise;
  },

  async continueProtectedAction() {
    let response;
    const wasDisableAction = this.action === "disable";

    if (this.action === "disable") {
      response = await disableCodes();
      this.overview.recoveryCodes = { configured: false, remaining: 0, generatedAt: null };
      this.showToast("recovery_methods_codes_disabled", "Recovery codes were disabled.");
    } else {
      response = await regenerateCodes();
      this.codes = Array.isArray(response.data?.codes) ? response.data.codes : [];
      this.overview.recoveryCodes = {
        configured: this.codes.length > 0,
        remaining: this.codes.length,
        generatedAt: response.data?.generatedAt || null,
      };
      this.elements.dialog.hidden = true;
      this.openCodesDialog();
      this.showToast("recovery_methods_codes_generated", "New recovery codes were generated.");
    }

    this.writeCache(this.user.uid, this.overview);
    this.render();
    this.elements.dialog.hidden = true;
    this.action = "";

    if (wasDisableAction) {
      this.restoreFocus();
    }
  },

  async submitPassword(event) {
    event.preventDefault();
    if (this.busy) return;
    const password = String(new FormData(event.currentTarget).get("password") || "");

    if (!password) {
      this.setDialogError(this.elements.dialogError, "recovery_methods_password_required", "Enter your current password.");
      return;
    }

    this.setActionBusy(true);
    this.elements.dialogError.hidden = true;
    setSecuritySessionReplacementInProgress(true);

    try {
      const credential = EmailAuthProvider.credential(this.user.email, password);
      await reauthenticateWithCredential(this.user, credential);
      this.user = auth.currentUser || this.user;
      await this.continueProtectedAction();
      this.refreshSecuritySessionAfterProtectedAction();
    } catch (error) {
      if (isMultiFactorRequiredError(error)) {
        try {
          await this.prepareMfa(error);
        } catch (mfaError) {
          this.resolver = null;
          console.error("Recovery settings second factor could not start.", mfaError);
          this.setDialogError(
            this.elements.dialogError,
            "recovery_methods_action_error",
            "The protected action could not be completed.",
          );
        }
      } else {
        console.error("Recovery settings confirmation failed.", error);
        this.setDialogError(
          this.elements.dialogError,
          error?.code === "auth/wrong-password" || error?.code === "auth/invalid-credential"
            ? "recovery_methods_password_incorrect"
            : "recovery_methods_action_error",
          "The protected action could not be completed.",
        );
      }
    } finally {
      this.setActionBusy(false);

      if (!this.resolver && !this.sessionRefreshPromise) {
        setSecuritySessionReplacementInProgress(false);
      }
    }
  },

  async prepareMfa(error) {
    this.resolver = createMultiFactorResolver(error);
    const factors = getResolverFactors(this.resolver);
    this.resolverFactor = factors[0] || null;

    if (!this.resolverFactor) {
      throw error;
    }

    this.elements.dialogForm.hidden = true;
    this.elements.mfaForm.hidden = false;
    this.elements.mfaCode.value = "";
    this.elements.mfaDescription.textContent = this.text(
      this.resolverFactor.type === "phone"
        ? "recovery_methods_mfa_phone_body"
        : "recovery_methods_mfa_totp_body",
      this.resolverFactor.type === "phone"
        ? `Enter the code sent to ${this.resolverFactor.phoneNumber || "your phone"}.`
        : "Enter the current code from your authenticator app.",
    );

    if (this.resolverFactor.type === "phone") {
      this.recaptcha = createInvisibleRecaptcha("recovery-methods-recaptcha");
      this.resolverVerificationId = await beginResolverPhoneChallenge(
        this.resolver,
        this.resolverFactor.hint,
        this.recaptcha,
      );
    }

    this.focusWithoutScroll(this.elements.mfaCode);
  },

  async submitMfa(event) {
    event.preventDefault();
    if (this.busy || !this.resolverFactor) return;
    const code = String(new FormData(event.currentTarget).get("code") || "").replace(/\D/g, "");

    if (code.length !== 6) {
      this.setDialogError(this.elements.mfaError, "recovery_methods_mfa_code_required", "Enter the six-digit code.");
      return;
    }

    this.setActionBusy(true);
    this.elements.mfaError.hidden = true;

    try {
      if (this.resolverFactor.type === "phone") {
        await resolvePhoneChallenge(this.resolver, this.resolverVerificationId, code);
      } else {
        await resolveTotpChallenge(this.resolver, this.resolverFactor.hint, code);
      }

      this.user = auth.currentUser;
      this.resolver = null;
      await this.continueProtectedAction();
      this.refreshSecuritySessionAfterProtectedAction();
    } catch (error) {
      console.error("Recovery settings second factor failed.", error);
      this.setDialogError(this.elements.mfaError, "recovery_methods_mfa_code_invalid", "The verification code is not correct.");
    } finally {
      this.setActionBusy(false);

      if (!this.resolver && !this.sessionRefreshPromise) {
        setSecuritySessionReplacementInProgress(false);
      }
    }
  },

  openCodesDialog() {
    this.elements.codeGrid.replaceChildren();
    this.codes.forEach((code) => {
      const element = document.createElement("code");
      element.textContent = code;
      this.elements.codeGrid.appendChild(element);
    });
    this.elements.codesDialog.hidden = false;
    this.focusWithoutScroll(
      this.elements.codesDialog.querySelector(".recovery-methods__dialog-card"),
    );
  },

  closeCodesDialog() {
    this.elements.codesDialog.hidden = true;
    this.codes = [];
    this.elements.codeGrid.replaceChildren();
    this.restoreFocus();
  },

  async copyCodes() {
    if (!this.codes.length) return;
    try {
      await navigator.clipboard.writeText(this.codes.join("\n"));
      this.showToast("recovery_methods_codes_copied", "Recovery codes copied.");
    } catch (error) {
      this.showToast("recovery_methods_copy_error", "The codes could not be copied.", true);
    }
  },

  downloadCodes() {
    if (!this.codes.length) return;
    const content = [
      "VibeLink recovery codes",
      "Each code can be used once. Keep this file private.",
      "",
      ...this.codes,
    ].join("\n");
    const url = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "vibelink-recovery-codes.txt";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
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
      doc(db, "user_security_alerts", uid),
      (snapshot) => {
        if (this.user?.uid !== uid) {
          return;
        }

        const revision = Number(snapshot.data()?.recoveryMethodsRevision || 0);

        if (!revision || revision === this.observedRevision || this.busy) {
          return;
        }

        this.observedRevision = revision;
        void this.load({
          preserve: Boolean(this.overview),
          force: true,
        });
      },
      (error) => console.warn("Recovery methods realtime state unavailable.", error),
    );
  },

  showToast(key, fallback, error = false) {
    window.clearTimeout(this.toastTimer);
    this.elements.toastMessage.textContent = this.text(key, fallback);
    this.elements.toast.querySelector("i").className = error
      ? "fa-solid fa-circle-exclamation"
      : "fa-solid fa-circle-check";
    this.elements.toast.classList.toggle("is-error", error);
    this.elements.toast.hidden = false;
    this.toastTimer = window.setTimeout(() => {
      this.elements.toast.hidden = true;
    }, 4200);
  },

  navigate(moduleName, parentName, trigger) {
    if (typeof window.openSettingsSubpage === "function") {
      void window.openSettingsSubpage(moduleName, parentName, trigger);
    }
  },

  bindEvents() {
    this.events = new AbortController();
    const { signal } = this.events;

    this.root.addEventListener("click", (event) => {
      const trustedDecision = event.target.closest(
        "[data-recovery-trusted-decision]",
      );

      if (trustedDecision) {
        void this.decideTrustedRequest(trustedDecision);
        return;
      }

      const actionButton = event.target.closest("[data-recovery-settings-action]");
      const action = actionButton?.dataset.recoverySettingsAction;

      if (action === "retry") void this.load({ force: true });
      if (action === "generate-codes") this.openDialog("generate");
      if (action === "disable-codes") this.openDialog("disable");
      if (action === "open-email") this.navigate("email_address", "contact_information", actionButton);
      if (action === "open-mfa") this.navigate("two_step_verification", "password_security", actionButton);
      if (action === "open-contacts") this.navigate("recovery_contacts", "password_security", actionButton);
      if (action === "copy-codes") void this.copyCodes();
      if (action === "download-codes") this.downloadCodes();
      if (action === "toggle-password") {
        this.elements.password.type = this.elements.password.type === "password" ? "text" : "password";
        const icon = actionButton.querySelector("i");
        icon.className = this.elements.password.type === "text" ? "fa-solid fa-eye-slash" : "fa-solid fa-eye";
        actionButton.setAttribute(
          "aria-label",
          this.text(
            this.elements.password.type === "text"
              ? "recovery_methods_hide_password"
              : "recovery_methods_show_password",
            this.elements.password.type === "text" ? "Hide password" : "Show password",
          ),
        );
      }
    }, { signal });

    this.root.querySelectorAll("[data-recovery-dialog-close]").forEach((button) => {
      button.addEventListener("click", () => this.closeDialog(), { signal });
    });
    this.root.querySelectorAll("[data-recovery-codes-close]").forEach((button) => {
      button.addEventListener("click", () => this.closeCodesDialog(), { signal });
    });
    this.elements.dialogForm.addEventListener("submit", (event) => void this.submitPassword(event), { signal });
    this.elements.mfaForm.addEventListener("submit", (event) => void this.submitMfa(event), { signal });
    this.root.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || this.busy) return;

      if (!this.elements.codesDialog.hidden) {
        event.preventDefault();
        this.closeCodesDialog();
        return;
      }

      if (!this.elements.dialog.hidden) {
        event.preventDefault();
        this.closeDialog();
      }
    }, { signal });
    window.addEventListener("vibelink:language-changed", () => this.translate(), { signal });
  },

  init(root) {
    if (!root || this.root === root) return;
    this.destroy();
    this.root = root;
    this.cacheElements();
    this.bindEvents();
    this.translate();
    this.root.setAttribute("aria-busy", "true");
    this.authUnsubscribe = onAuthStateChanged(auth, (user) => {
      this.user = user;
      if (!user || user.isAnonymous) {
        this.showState(user?.isAnonymous ? "guest" : "error");
        return;
      }
      const cached = this.readCache(user.uid);
      const immediateOverview = cached || this.readCache(
        user.uid,
        { allowStale: true },
      );

      if (immediateOverview) {
        this.overview = immediateOverview;
        this.render();
      }
      this.startRealtimeState(user.uid);
      void this.load({
        preserve: Boolean(immediateOverview),
        force: Boolean(immediateOverview && !cached),
      });
    });
  },

  destroy() {
    if (this.root) {
      this.root.classList.remove("is-busy");
      this.root.removeAttribute("aria-busy");
    }

    this.events?.abort();
    this.authUnsubscribe?.();
    this.stateUnsubscribe?.();
    this.recaptcha?.clear?.();
    window.clearTimeout(this.toastTimer);
    window.clearTimeout(this.loadingTimer);
    this.events = null;
    this.authUnsubscribe = null;
    this.stateUnsubscribe = null;
    this.stateUid = "";
    this.recaptcha = null;
    this.root = null;
    this.user = null;
    this.overview = null;
    this.codes = [];
    this.busy = false;
    this.sessionRefreshPromise = null;
    this.loadPromise = null;
    this.observedRevision = 0;
    this.lastFocusedElement = null;
    this.loadingTimer = null;
    setSecuritySessionReplacementInProgress(false);
  },
};

window.initRecoveryMethods = (rootOrContainer = "recovery-methods") => {
  const container = typeof rootOrContainer === "string"
    ? document.getElementById(rootOrContainer)
    : rootOrContainer;
  const root = container?.matches?.("#recovery-methods")
    ? container
    : container?.querySelector?.("#recovery-methods") ||
      document.getElementById("recovery-methods");

  RecoveryMethodsPage.init(root);
};

window.destroyRecoveryMethods = () => {
  RecoveryMethodsPage.destroy();
};

export { RecoveryMethodsPage };
