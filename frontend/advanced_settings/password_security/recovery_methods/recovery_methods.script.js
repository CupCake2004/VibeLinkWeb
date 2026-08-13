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
  setSecuritySessionReplacementInProgress,
  syncSecuritySession,
} from "../../../security_alerts.bootstrap.js";

const REGION = "us-central1";
const CACHE_KEY = "vibelink_recovery_methods_overview";
const CACHE_TTL_MS = 5 * 60 * 1000;
const functions = getFunctions(app, REGION);
const getOverview = httpsCallable(functions, "getRecoveryMethodsOverview");
const regenerateCodes = httpsCallable(functions, "regenerateRecoveryCodes");
const disableCodes = httpsCallable(functions, "disableRecoveryCodes");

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

  text(key, fallback = "") {
    const value = window.LanguageProvider?.getText?.(key);
    return typeof value === "string" && value !== key
      ? value
      : fallback || key;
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
      codesDialog: query("[data-recovery-codes-dialog]"),
      codeGrid: query("[data-recovery-code-grid]"),
      toast: query("[data-recovery-settings-toast]"),
      toastMessage: query("[data-recovery-settings-toast-message]"),
    };
  },

  showState(name) {
    this.elements.states.forEach((element) => {
      element.hidden = element.dataset.recoverySettingsState !== name;
    });
  },

  readCache(uid) {
    try {
      const value = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");
      return value?.uid === uid && Date.now() - Number(value.cachedAt || 0) < CACHE_TTL_MS
        ? value.overview
        : null;
    } catch (error) {
      return null;
    }
  },

  writeCache(uid, overview) {
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ uid, overview, cachedAt: Date.now() }));
    } catch (error) {
      console.warn("Recovery settings cache could not be written.", error);
    }
  },

  render() {
    if (!this.overview) return;
    const emailReady = Boolean(this.overview.email?.configured);
    const codesReady = Boolean(this.overview.recoveryCodes?.configured);
    const mfaReady = Boolean(this.overview.authenticator?.configured);
    const configuredCount = [emailReady, codesReady].filter(Boolean).length;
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
    this.showState("content");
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
      this.overview = cached;
      this.render();
      return cached;
    }

    if (!preserve && !this.overview) this.showState("loading");

    const request = getOverview()
      .then((response) => {
        if (this.user?.uid !== requestUid || !this.root) {
          return null;
        }

        this.overview = response.data || {};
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
    this.elements.password.focus();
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
  },

  setDialogError(element, key, fallback) {
    element.textContent = this.text(key, fallback);
    element.hidden = false;
  },

  async continueProtectedAction() {
    await this.user.getIdToken(true);
    let response;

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
      this.openCodesDialog();
      this.showToast("recovery_methods_codes_generated", "New recovery codes were generated.");
    }

    this.writeCache(this.user.uid, this.overview);
    this.render();
    this.elements.dialog.hidden = true;
    this.action = "";
  },

  async submitPassword(event) {
    event.preventDefault();
    if (this.busy) return;
    const password = String(new FormData(event.currentTarget).get("password") || "");

    if (!password) {
      this.setDialogError(this.elements.dialogError, "recovery_methods_password_required", "Enter your current password.");
      return;
    }

    this.busy = true;
    this.elements.dialogError.hidden = true;
    setSecuritySessionReplacementInProgress(true);

    try {
      const credential = EmailAuthProvider.credential(this.user.email, password);
      await reauthenticateWithCredential(this.user, credential);
      this.user = auth.currentUser || this.user;
      await syncSecuritySession(this.user, { force: true });
      await this.continueProtectedAction();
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
      this.busy = false;

      if (!this.resolver) {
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

    this.elements.mfaCode.focus();
  },

  async submitMfa(event) {
    event.preventDefault();
    if (this.busy || !this.resolverFactor) return;
    const code = String(new FormData(event.currentTarget).get("code") || "").replace(/\D/g, "");

    if (code.length !== 6) {
      this.setDialogError(this.elements.mfaError, "recovery_methods_mfa_code_required", "Enter the six-digit code.");
      return;
    }

    this.busy = true;
    this.elements.mfaError.hidden = true;

    try {
      if (this.resolverFactor.type === "phone") {
        await resolvePhoneChallenge(this.resolver, this.resolverVerificationId, code);
      } else {
        await resolveTotpChallenge(this.resolver, this.resolverFactor.hint, code);
      }

      this.user = auth.currentUser;
      await syncSecuritySession(this.user, { force: true });
      this.resolver = null;
      await this.continueProtectedAction();
    } catch (error) {
      console.error("Recovery settings second factor failed.", error);
      this.setDialogError(this.elements.mfaError, "recovery_methods_mfa_code_invalid", "The verification code is not correct.");
    } finally {
      this.busy = false;

      if (!this.resolver) {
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
  },

  closeCodesDialog() {
    this.elements.codesDialog.hidden = true;
    this.codes = [];
    this.elements.codeGrid.replaceChildren();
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
      const actionButton = event.target.closest("[data-recovery-settings-action]");
      const action = actionButton?.dataset.recoverySettingsAction;

      if (action === "retry") void this.load({ force: true });
      if (action === "generate-codes") this.openDialog("generate");
      if (action === "disable-codes") this.openDialog("disable");
      if (action === "open-email") this.navigate("email_address", "contact_information", actionButton);
      if (action === "open-mfa") this.navigate("two_step_verification", "password_security", actionButton);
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
    window.addEventListener("vibelink:language-changed", () => this.translate(), { signal });
  },

  init(root) {
    if (!root || this.root === root) return;
    this.destroy();
    this.root = root;
    this.cacheElements();
    this.bindEvents();
    this.translate();
    this.authUnsubscribe = onAuthStateChanged(auth, (user) => {
      this.user = user;
      if (!user || user.isAnonymous) {
        this.showState("error");
        return;
      }
      const cached = this.readCache(user.uid);
      if (cached) {
        this.overview = cached;
        this.render();
      }
      this.startRealtimeState(user.uid);
      void this.load({ preserve: Boolean(cached) });
    });
  },

  destroy() {
    this.events?.abort();
    this.authUnsubscribe?.();
    this.stateUnsubscribe?.();
    this.recaptcha?.clear?.();
    window.clearTimeout(this.toastTimer);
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
    this.loadPromise = null;
    this.observedRevision = 0;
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
