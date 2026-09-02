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
  preloadRecoveryContacts,
  readPreloadedRecoveryContacts,
  setSecuritySessionReplacementInProgress,
  syncSecuritySession,
  updatePreloadedRecoveryContacts,
} from "../../../security_alerts.bootstrap.js";

const REGION = "us-central1";
const functions = getFunctions(app, REGION);
const inviteContact = httpsCallable(functions, "inviteRecoveryContact");
const respondInvite = httpsCallable(functions, "respondToRecoveryContactInvite");
const removeContact = httpsCallable(functions, "removeRecoveryContact");
const decideApproval = httpsCallable(functions, "decideRecoveryContactApproval");

const RecoveryContactsPage = {
  root: null,
  user: null,
  overview: null,
  elements: {},
  events: null,
  authUnsubscribe: null,
  revisionUnsubscribe: null,
  revision: 0,
  busy: false,
  pendingProtectedAction: null,
  toastTimer: null,
  loadPromise: null,
  sessionRefreshPromise: null,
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

  format(key, replacements, fallback = "") {
    let value = this.text(key, fallback);
    Object.entries(replacements || {}).forEach(([name, replacement]) => {
      value = value.replaceAll(`{${name}}`, String(replacement));
    });
    return value;
  },

  cacheElements() {
    const query = (selector) => this.root.querySelector(selector);
    this.elements = {
      states: Array.from(this.root.querySelectorAll("[data-recovery-contacts-state]")),
      summary: query(".recovery-contacts__summary"),
      summaryTitle: query("[data-recovery-contacts-summary-title]"),
      summaryBody: query("[data-recovery-contacts-summary-body]"),
      totalCount: query("[data-recovery-contacts-total-count]"),
      requestCount: query("[data-recovery-contacts-request-count]"),
      contactsList: query("[data-recovery-contacts-list]"),
      requestList: query("[data-recovery-contacts-request-list]"),
      inviteForm: query("[data-recovery-contacts-invite-form]"),
      identifier: query("#recovery-contact-identifier"),
      infoWrapper: query(".recovery-contacts__tooltip-wrapper"),
      infoButton: query(".recovery-contacts__info"),
      dialog: query("[data-recovery-contacts-dialog]"),
      dialogCard: query(".recovery-contacts__dialog-card"),
      passwordForm: query("[data-recovery-contacts-password-form]"),
      password: query("#recovery-contacts-password"),
      dialogError: query("[data-recovery-contacts-dialog-error]"),
      mfaForm: query("[data-recovery-contacts-mfa-form]"),
      mfaDescription: query("[data-recovery-contacts-mfa-description]"),
      mfaCode: query("#recovery-contacts-mfa-code"),
      mfaError: query("[data-recovery-contacts-mfa-error]"),
      toast: query("[data-recovery-contacts-toast]"),
      toastMessage: query("[data-recovery-contacts-toast-message]"),
    };
  },

  showState(name) {
    this.elements.states.forEach((element) => {
      element.hidden = element.dataset.recoveryContactsState !== name;
    });
    this.root.setAttribute("aria-busy", String(name === "loading"));
  },

  translate() {
    window.LanguageProvider?.translatePage?.();
    this.root?.querySelectorAll("[data-i18n]").forEach((element) => {
      element.textContent = this.text(element.dataset.i18n, element.textContent);
    });
    this.root?.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
      element.setAttribute("aria-label", this.text(
        element.dataset.i18nAriaLabel,
        element.getAttribute("aria-label") || "",
      ));
    });
    this.root?.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
      element.setAttribute("placeholder", this.text(
        element.dataset.i18nPlaceholder,
        element.getAttribute("placeholder") || "",
      ));
    });
    if (this.overview) this.render();
  },

  readCache(uid, options = {}) {
    return readPreloadedRecoveryContacts(uid, options);
  },

  writeCache(uid, value) {
    updatePreloadedRecoveryContacts(uid, value);
  },

  createAvatar(profile = {}) {
    const avatar = document.createElement("span");
    avatar.className = "recovery-contacts__avatar";
    const photoUrl = String(profile.photoUrl || "");

    if (photoUrl && /^https:\/\//i.test(photoUrl)) {
      const image = document.createElement("img");
      image.src = photoUrl;
      image.alt = "";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => {
        avatar.replaceChildren();
        const icon = document.createElement("i");
        icon.className = "fa-solid fa-user";
        icon.setAttribute("aria-hidden", "true");
        avatar.appendChild(icon);
      }, { once: true });
      avatar.appendChild(image);
    } else {
      const icon = document.createElement("i");
      icon.className = "fa-solid fa-user";
      icon.setAttribute("aria-hidden", "true");
      avatar.appendChild(icon);
    }

    return avatar;
  },

  createPersonCopy(profile = {}, detail = "") {
    const copy = document.createElement("div");
    const name = document.createElement("strong");
    const username = document.createElement("small");
    name.textContent = profile.name || profile.username || "VibeLink user";
    username.textContent = [profile.username ? `@${profile.username}` : "", detail]
      .filter(Boolean)
      .join(" · ");
    copy.append(name, username);
    return copy;
  },

  createAction(label, action, options = {}) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "recovery-contacts__action";
    if (options.quiet) button.classList.add("recovery-contacts__action--quiet");
    if (options.danger) button.classList.add("recovery-contacts__action--danger");
    button.dataset.recoveryContactsAction = action;
    button.textContent = label;
    Object.entries(options.data || {}).forEach(([name, value]) => {
      button.dataset[name] = value;
    });
    return button;
  },

  renderContacts() {
    const contacts = Array.isArray(this.overview?.contacts)
      ? this.overview.contacts
      : [];
    this.elements.contactsList.replaceChildren();

    if (!contacts.length) {
      const empty = document.createElement("p");
      empty.className = "recovery-contacts__empty";
      empty.textContent = this.text(
        "recovery_contacts_empty",
        "No recovery contacts have been invited yet.",
      );
      this.elements.contactsList.appendChild(empty);
      return;
    }

    contacts.forEach((contact) => {
      const card = document.createElement("article");
      card.className = "recovery-contacts__person";
      const status = document.createElement("span");
      status.className = "recovery-contacts__status";
      const statusKey = contact.usable
        ? "recovery_contacts_status_ready"
        : contact.status === "invited"
          ? "recovery_contacts_status_invited"
          : "recovery_contacts_status_cooling";
      status.textContent = this.text(statusKey, contact.usable ? "Ready" : "Waiting");
      status.classList.toggle("is-waiting", !contact.usable);
      const copy = this.createPersonCopy(contact.profile, status.textContent);
      const actions = document.createElement("div");
      actions.className = "recovery-contacts__person-actions";
      actions.appendChild(this.createAction(
        this.text("recovery_contacts_remove", "Remove"),
        "remove-contact",
        {
          quiet: true,
          danger: true,
          data: { relationshipId: contact.id },
        },
      ));
      card.append(this.createAvatar(contact.profile), copy, actions);
      this.elements.contactsList.appendChild(card);
    });
  },

  renderRequests() {
    const invites = Array.isArray(this.overview?.incomingInvites)
      ? this.overview.incomingInvites
      : [];
    const approvals = Array.isArray(this.overview?.approvalRequests)
      ? this.overview.approvalRequests
      : [];
    const servingFor = Array.isArray(this.overview?.servingFor)
      ? this.overview.servingFor
      : [];
    const requests = [
      ...invites.map((entry) => ({ kind: "invite", ...entry })),
      ...approvals.map((entry) => ({ kind: "approval", ...entry })),
      ...servingFor.map((entry) => ({ kind: "serving", ...entry })),
    ];
    this.elements.requestCount.textContent = String(requests.length);
    this.elements.requestList.replaceChildren();

    if (!requests.length) {
      const empty = document.createElement("p");
      empty.className = "recovery-contacts__empty";
      empty.textContent = this.text(
        "recovery_contacts_requests_empty",
        "You have no invitations or recovery requests.",
      );
      this.elements.requestList.appendChild(empty);
      return;
    }

    requests.forEach((request) => {
      const card = document.createElement("article");
      card.className = "recovery-contacts__request";
      const detail = request.kind === "approval"
        ? this.text("recovery_contacts_approval_detail", "Account recovery approval")
        : request.kind === "serving"
          ? this.text("recovery_contacts_serving_detail", "You are a recovery contact")
          : this.text("recovery_contacts_invite_detail", "Recovery contact invitation");
      const actions = document.createElement("div");
      actions.className = "recovery-contacts__request-actions";

      if (request.kind === "approval") {
        actions.append(
          this.createAction(
            this.text("recovery_contacts_reject", "Reject"),
            "reject-approval",
            { quiet: true, danger: true, data: { caseId: request.caseId } },
          ),
          this.createAction(
            this.text("recovery_contacts_approve", "Approve"),
            "approve-recovery",
            { data: { caseId: request.caseId } },
          ),
        );
      } else if (request.kind === "invite") {
        actions.append(
          this.createAction(
            this.text("recovery_contacts_decline", "Decline"),
            "decline-invite",
            { quiet: true, data: { relationshipId: request.id } },
          ),
          this.createAction(
            this.text("recovery_contacts_accept", "Accept"),
            "accept-invite",
            { data: { relationshipId: request.id } },
          ),
        );
      } else {
        actions.append(this.createAction(
          this.text("recovery_contacts_stop_helping", "Stop helping"),
          "remove-contact",
          {
            quiet: true,
            danger: true,
            data: { relationshipId: request.id },
          },
        ));
      }

      card.append(this.createAvatar(request.profile), this.createPersonCopy(request.profile, detail), actions);
      this.elements.requestList.appendChild(card);
    });
  },

  render() {
    const summary = this.overview?.summary || {};
    const totalCount = Math.max(0, Number(summary.totalCount || 0));
    const ready = Boolean(summary.ready);
    this.revision = Math.max(
      this.revision,
      Number(this.overview?.revision || 0),
    );
    this.elements.summary.dataset.ready = String(ready);
    this.elements.totalCount.textContent = `${totalCount}/${Number(summary.maximum || 3)}`;
    this.elements.summaryTitle.textContent = this.text(
      ready ? "recovery_contacts_ready_title" : "recovery_contacts_setup_title",
      ready ? "Recovery contacts are ready" : "Choose your recovery contacts",
    );
    this.elements.summaryBody.textContent = this.text(
      ready ? "recovery_contacts_ready_body" : "recovery_contacts_setup_body",
      ready
        ? "Two independent contacts can help you recover this account."
        : "At least two accepted contacts must finish the safety waiting period.",
    );
    this.elements.identifier.disabled = totalCount >= Number(summary.maximum || 3);
    this.elements.inviteForm.querySelector("button[type='submit']").disabled =
      totalCount >= Number(summary.maximum || 3);
    this.renderContacts();
    this.renderRequests();
    this.showState("content");
  },

  async load({ preserve = false, force = false } = {}) {
    if (!this.user?.uid || this.loadPromise) return this.loadPromise;
    if (!preserve) this.showState("loading");

    const requestUid = this.user.uid;
    const loadPromise = preloadRecoveryContacts(this.user, { force })
      .then((overview) => {
        if (!this.user?.uid) return;
        if (this.user.uid !== requestUid) return;
        this.overview = overview || {};
        this.writeCache(requestUid, this.overview);
        this.render();
      })
      .catch((error) => {
        console.error("Recovery contacts could not be loaded.", error);
        if (!preserve) this.showState("error");
      })
      .finally(() => {
        if (this.loadPromise === loadPromise) this.loadPromise = null;
      });

    this.loadPromise = loadPromise;
    return loadPromise;
  },

  showToast(key, fallback, error = false) {
    window.clearTimeout(this.toastTimer);
    this.elements.toastMessage.textContent = this.text(key, fallback);
    this.elements.toast.classList.toggle("is-error", error);
    this.elements.toast.querySelector("i").className = error
      ? "fa-solid fa-circle-exclamation"
      : "fa-solid fa-circle-check";
    this.elements.toast.hidden = false;
    this.toastTimer = window.setTimeout(() => {
      if (this.elements.toast) this.elements.toast.hidden = true;
    }, 4400);
  },

  isRecentAuthError(error) {
    return error?.code === "functions/failed-precondition" &&
      (error?.details?.reason === "recent-auth-required" ||
        /recent authentication/i.test(String(error?.message || "")));
  },

  getActionErrorCopy(error) {
    const messages = {
      "functions/not-found": [
        "recovery_contacts_account_not_found",
        "No eligible VibeLink account matches those details.",
      ],
      "functions/resource-exhausted": [
        "recovery_contacts_rate_limited",
        "Too many attempts were made today. Try again tomorrow.",
      ],
      "functions/already-exists": [
        "recovery_contacts_already_exists",
        "This person is already configured or has a pending invitation.",
      ],
      "functions/unauthenticated": [
        "recovery_contacts_session_expired",
        "Your session expired. Sign in again and retry.",
      ],
    };
    const [key, fallback] = messages[error?.code] || [
      "recovery_contacts_action_error",
      "The recovery contact action could not be completed.",
    ];

    return { key, fallback };
  },

  setBusy(value) {
    this.busy = Boolean(value);
    this.root.classList.toggle("is-busy", this.busy);
    this.root.querySelectorAll("button, input").forEach((element) => {
      if (!element.closest("[data-recovery-contacts-dialog]") || !this.elements.dialog.hidden) {
        element.disabled = this.busy;
      }
    });

    if (!this.busy && this.overview) {
      this.render();
    }
  },

  openConfirmation(action) {
    this.pendingProtectedAction = action;
    this.resolver = null;
    this.resolverFactor = null;
    this.resolverVerificationId = "";
    this.recaptcha?.clear?.();
    this.recaptcha = null;
    this.elements.dialogError.hidden = true;
    this.elements.password.value = "";
    this.elements.passwordForm.hidden = false;
    this.elements.mfaForm.hidden = true;
    this.elements.mfaCode.value = "";
    this.elements.mfaError.hidden = true;
    this.elements.dialog.hidden = false;
    this.elements.dialogCard.focus({ preventScroll: true });
    window.setTimeout(() => this.elements.password.focus({ preventScroll: true }), 0);
  },

  closeConfirmation() {
    if (this.busy) return;
    this.elements.dialog.hidden = true;
    this.elements.password.value = "";
    this.elements.dialogError.hidden = true;
    this.elements.passwordForm.hidden = false;
    this.elements.mfaForm.hidden = true;
    this.elements.mfaCode.value = "";
    this.elements.mfaError.hidden = true;
    this.recaptcha?.clear?.();
    this.recaptcha = null;
    this.resolver = null;
    this.resolverFactor = null;
    this.resolverVerificationId = "";
    this.pendingProtectedAction = null;

    if (!this.sessionRefreshPromise) {
      setSecuritySessionReplacementInProgress(false);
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
        console.warn(
          "Recovery contacts session refresh was deferred.",
          error,
        );
      })
      .finally(() => {
        if (this.sessionRefreshPromise === refreshPromise) {
          this.sessionRefreshPromise = null;
          setSecuritySessionReplacementInProgress(false);
        }
      });

    this.sessionRefreshPromise = refreshPromise;
  },

  async completeProtectedAction() {
    const action = this.pendingProtectedAction;
    if (!action) return;
    this.elements.dialog.hidden = true;
    this.pendingProtectedAction = null;
    this.resolver = null;
    this.resolverFactor = null;
    this.resolverVerificationId = "";
    this.recaptcha?.clear?.();
    this.recaptcha = null;
    try {
      await action();
      await this.load({ preserve: true, force: true });
    } catch (error) {
      console.error("Recovery contact protected action failed.", error);
      const copy = this.getActionErrorCopy(error);
      this.showToast(
        copy.key,
        copy.fallback,
        true,
      );
    }
  },

  async prepareMfa(error) {
    this.resolver = createMultiFactorResolver(error);
    const factors = getResolverFactors(this.resolver);
    this.resolverFactor = factors[0] || null;

    if (!this.resolverFactor) throw error;

    this.elements.passwordForm.hidden = true;
    this.elements.mfaForm.hidden = false;
    this.elements.mfaCode.value = "";
    this.elements.mfaError.hidden = true;
    this.elements.mfaDescription.textContent = this.text(
      this.resolverFactor.type === "phone"
        ? "recovery_contacts_mfa_phone_body"
        : "recovery_contacts_mfa_totp_body",
      this.resolverFactor.type === "phone"
        ? `Enter the code sent to ${this.resolverFactor.phoneNumber || "your phone"}.`
        : "Enter the current code from your authenticator app.",
    );

    if (this.resolverFactor.type === "phone") {
      this.recaptcha = createInvisibleRecaptcha("recovery-contacts-recaptcha");
      this.resolverVerificationId = await beginResolverPhoneChallenge(
        this.resolver,
        this.resolverFactor.hint,
        this.recaptcha,
      );
    }

    window.setTimeout(() => this.elements.mfaCode.focus({ preventScroll: true }), 0);
  },

  async runAction(action, { protectedAction = true } = {}) {
    if (this.busy) return;
    this.setBusy(true);

    try {
      await action();
      await this.load({ preserve: true, force: true });
    } catch (error) {
      if (protectedAction && this.isRecentAuthError(error)) {
        this.setBusy(false);
        this.openConfirmation(action);
        return;
      }
      console.error("Recovery contact action failed.", error);
      const copy = this.getActionErrorCopy(error);
      this.showToast(
        copy.key,
        copy.fallback,
        true,
      );
    } finally {
      if (this.busy) this.setBusy(false);
    }
  },

  async submitInvite(event) {
    event.preventDefault();
    const identifier = String(
      new FormData(event.currentTarget).get("identifier") || "",
    ).trim();
    const emailIsValid = identifier.length <= 254 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
    const usernameIsValid = /^[A-Za-z0-9._]{3,30}$/.test(
      identifier.replace(/^@/, ""),
    );

    if (!emailIsValid && !usernameIsValid) {
      this.showToast(
        "recovery_contacts_identifier_error",
        "Enter a valid verified email or exact username.",
        true,
      );
      return;
    }

    await this.runAction(async () => {
      await inviteContact({ identifier });
      this.elements.identifier.value = "";
      this.showToast("recovery_contacts_invited_toast", "Recovery contact invitation sent.");
    });
  },

  async submitPassword(event) {
    event.preventDefault();
    if (this.busy || !this.pendingProtectedAction) return;
    const password = String(new FormData(event.currentTarget).get("password") || "");

    if (!password) {
      this.elements.dialogError.textContent = this.text(
        "recovery_contacts_password_required",
        "Enter your current password.",
      );
      this.elements.dialogError.hidden = false;
      return;
    }

    this.setBusy(true);
    this.elements.dialogError.hidden = true;
    setSecuritySessionReplacementInProgress(true);

    try {
      const credential = EmailAuthProvider.credential(this.user.email, password);
      await reauthenticateWithCredential(this.user, credential);
      this.user = auth.currentUser || this.user;
      await this.completeProtectedAction();
      this.refreshSecuritySessionAfterProtectedAction();
    } catch (error) {
      console.error("Recovery contact confirmation failed.", error);
      if (isMultiFactorRequiredError(error)) {
        try {
          await this.prepareMfa(error);
          return;
        } catch (mfaError) {
          this.resolver = null;
          console.error("Recovery contact second factor could not start.", mfaError);
        }
      }
      this.elements.dialogError.textContent = this.text(
        error?.code === "auth/wrong-password" || error?.code === "auth/invalid-credential"
          ? "recovery_contacts_password_incorrect"
          : "recovery_contacts_action_error",
        "The protected action could not be completed.",
      );
      this.elements.dialogError.hidden = false;
    } finally {
      this.setBusy(false);

      if (!this.resolver && !this.sessionRefreshPromise) {
        setSecuritySessionReplacementInProgress(false);
      }
    }
  },

  async submitMfa(event) {
    event.preventDefault();
    if (this.busy || !this.pendingProtectedAction || !this.resolverFactor) return;
    const code = String(new FormData(event.currentTarget).get("code") || "")
      .replace(/\D/g, "");

    if (code.length !== 6) {
      this.elements.mfaError.textContent = this.text(
        "recovery_contacts_mfa_code_invalid",
        "Enter a valid six-digit code.",
      );
      this.elements.mfaError.hidden = false;
      return;
    }

    this.setBusy(true);
    this.elements.mfaError.hidden = true;
    setSecuritySessionReplacementInProgress(true);

    try {
      if (this.resolverFactor.type === "phone") {
        await resolvePhoneChallenge(
          this.resolver,
          this.resolverVerificationId,
          code,
        );
      } else {
        await resolveTotpChallenge(
          this.resolver,
          this.resolverFactor.hint,
          code,
        );
      }
      this.user = auth.currentUser || this.user;
      this.resolver = null;
      await this.completeProtectedAction();
      this.refreshSecuritySessionAfterProtectedAction();
    } catch (error) {
      console.error("Recovery contact second factor failed.", error);
      this.elements.mfaError.textContent = this.text(
        "recovery_contacts_mfa_code_invalid",
        "The verification code is not correct.",
      );
      this.elements.mfaError.hidden = false;
    } finally {
      this.setBusy(false);

      if (!this.resolver && !this.sessionRefreshPromise) {
        setSecuritySessionReplacementInProgress(false);
      }
    }
  },

  handleAction(button) {
    const action = button.dataset.recoveryContactsAction;
    const relationshipId = String(button.dataset.relationshipId || "");
    const caseId = String(button.dataset.caseId || "");

    if (action === "retry") return void this.load({ force: true });
    if (action === "accept-invite" || action === "decline-invite") {
      return void this.runAction(async () => {
        const accepted = action === "accept-invite";
        await respondInvite({
          relationshipId,
          decision: accepted ? "accept" : "decline",
        });
        this.showToast(
          accepted ? "recovery_contacts_accepted_toast" : "recovery_contacts_declined_toast",
          accepted ? "Recovery contact invitation accepted." : "Recovery contact invitation declined.",
        );
      });
    }
    if (action === "remove-contact") {
      return void this.runAction(async () => {
        await removeContact({ relationshipId });
        this.showToast("recovery_contacts_removed_toast", "Recovery contact removed.");
      });
    }
    if (action === "approve-recovery" || action === "reject-approval") {
      return void this.runAction(async () => {
        const approved = action === "approve-recovery";
        await decideApproval({
          caseId,
          decision: approved ? "approve" : "reject",
        });
        this.showToast(
          approved ? "recovery_contacts_approval_recorded" : "recovery_contacts_rejection_recorded",
          approved ? "Recovery approval recorded." : "Recovery request rejected.",
        );
      });
    }
  },

  startRealtime(uid) {
    this.revisionUnsubscribe?.();
    this.revisionUnsubscribe = onSnapshot(
      doc(db, "user_security_alerts", uid),
      (snapshot) => {
        const revision = Number(snapshot.data()?.recoveryContactsRevision || 0);
        if (!revision || revision === this.revision || this.busy) return;
        this.revision = revision;
        void this.load({
          preserve: Boolean(this.overview),
          force: true,
        });
      },
      (error) => console.warn("Recovery contacts realtime refresh unavailable.", error),
    );
  },

  bindEvents() {
    this.events = new AbortController();
    const { signal } = this.events;
    this.elements.inviteForm.addEventListener("submit", (event) => {
      void this.submitInvite(event);
    }, { signal });
    this.elements.passwordForm.addEventListener("submit", (event) => {
      void this.submitPassword(event);
    }, { signal });
    this.elements.mfaForm.addEventListener("submit", (event) => {
      void this.submitMfa(event);
    }, { signal });
    this.root.addEventListener("click", (event) => {
      const actionButton = event.target.closest("[data-recovery-contacts-action]");
      if (actionButton) this.handleAction(actionButton);
      const closeButton = event.target.closest("[data-recovery-contacts-dialog-close]");
      if (closeButton) this.closeConfirmation();
      if (event.target.closest(".recovery-contacts__info")) {
        const open = !this.elements.infoWrapper.classList.contains("is-open");
        this.elements.infoWrapper.classList.toggle("is-open", open);
        this.elements.infoButton.setAttribute("aria-expanded", String(open));
      }
    }, { signal });
    this.root.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !this.elements.dialog.hidden) {
        event.preventDefault();
        this.closeConfirmation();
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
    this.showState("loading");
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
      this.startRealtime(user.uid);
      void this.load({
        preserve: Boolean(immediateOverview),
        force: Boolean(immediateOverview && !cached),
      });
    });
  },

  destroy() {
    this.events?.abort();
    this.authUnsubscribe?.();
    this.revisionUnsubscribe?.();
    this.recaptcha?.clear?.();
    window.clearTimeout(this.toastTimer);
    this.events = null;
    this.authUnsubscribe = null;
    this.revisionUnsubscribe = null;
    this.recaptcha = null;
    this.resolver = null;
    this.resolverFactor = null;
    this.resolverVerificationId = "";

    if (!this.sessionRefreshPromise) {
      setSecuritySessionReplacementInProgress(false);
    }

    this.root = null;
    this.user = null;
    this.overview = null;
    this.pendingProtectedAction = null;
    this.busy = false;
    this.loadPromise = null;
    this.revision = 0;
  },
};

window.initRecoveryContacts = (rootOrContainer = "recovery-contacts") => {
  const container = typeof rootOrContainer === "string"
    ? document.getElementById(rootOrContainer)
    : rootOrContainer;
  const root = container?.matches?.("#recovery-contacts")
    ? container
    : container?.querySelector?.("#recovery-contacts") ||
      document.getElementById("recovery-contacts");
  RecoveryContactsPage.init(root);
};

window.destroyRecoveryContacts = () => RecoveryContactsPage.destroy();

export { RecoveryContactsPage };
