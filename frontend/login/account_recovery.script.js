import {
  getFunctions,
  httpsCallable,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";

import {
  app,
} from "./firebase-config.js";

const RECOVERY_REGION = "us-central1";
const FOLLOWUP_STORAGE_KEY = "vibelink_account_recovery_followup";
const FOLLOWUP_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const functions = getFunctions(app, RECOVERY_REGION);

const startRecovery = httpsCallable(functions, "startAccountRecovery");
const updateReason = httpsCallable(functions, "updateAccountRecoveryReason");
const selectMethod = httpsCallable(functions, "selectAccountRecoveryMethod");
const verifyMethod = httpsCallable(functions, "verifyAccountRecoveryMethod");
const selectIdentityMethod = httpsCallable(
  functions,
  "selectAccountRecoveryIdentityMethod",
);
const getRecoveryCaseStatus = httpsCallable(
  functions,
  "getAccountRecoveryCaseStatus",
);
const completePassword = httpsCallable(
  functions,
  "completeAccountRecoveryPassword",
);
const getFollowup = httpsCallable(functions, "getAccountRecoveryFollowup");
const completeFollowup = httpsCallable(
  functions,
  "completeAccountRecoveryFollowup",
);

const FALLBACK_TEXT = Object.freeze({
  recovery_back_login: "Back to login",
  recovery_kicker: "Account recovery",
  recovery_identify_title: "Find your account",
  recovery_identify_body: "Enter the email address, phone number, or username connected to your VibeLink account.",
  recovery_identifier_label: "Email, phone, or username",
  recovery_identifier_placeholder: "Enter your account details",
  recovery_next: "Next",
  recovery_confirm_title: "Is this your account?",
  recovery_confirm_body: "Confirm the account before choosing how to recover it.",
  recovery_this_is_mine: "This is my account",
  recovery_not_my_account: "Not your account? Search again",
  recovery_reason_title: "What happened?",
  recovery_reason_body: "Your answer helps VibeLink show only the recovery methods that are safe for this situation.",
  recovery_reason_forgot: "I forgot my password",
  recovery_reason_hacked: "Someone accessed my account",
  recovery_reason_contact: "I cannot access my email or device",
  recovery_reason_changed: "Someone changed my account information",
  recovery_reason_authenticator: "I cannot use two-step verification",
  recovery_method_title: "Choose a recovery method",
  recovery_method_body: "VibeLink only shows methods already connected securely to this account.",
  recovery_email_method: "Send a code by email",
  recovery_sms_method: "Send a code by SMS",
  recovery_whatsapp_method: "Send a code by WhatsApp",
  recovery_code_method: "Use a recovery code",
  recovery_codes_available: "{count} available codes",
  recovery_try_another: "Try another way",
  recovery_other_direct_method: "Use another recovery method",
  recovery_cant_access_methods: "Can't access these methods?",
  recovery_no_method_title: "No verified method is available",
  recovery_no_method_body: "Automatic recovery cannot continue safely. Identity verification will appear here after a verified provider is connected.",
  recovery_identity_title: "Verify your identity",
  recovery_identity_body: "This situation cannot be solved safely with a password reset alone.",
  recovery_identity_trusted_title: "Approve from a trusted session",
  recovery_identity_trusted_body: "Confirm this request from a VibeLink session that is already active on a trusted device.",
  recovery_identity_contacts_title: "Ask recovery contacts",
  recovery_identity_contacts_body: "Two of your configured contacts must independently approve the request.",
  recovery_identity_video_title: "Video selfie",
  recovery_identity_video_body: "Record a short guided video so a verified provider can compare your identity.",
  recovery_identity_document_title: "Identity document",
  recovery_identity_document_body: "Submit an accepted identity document through a provider with a defined retention policy.",
  recovery_identity_manual_title: "Manual review",
  recovery_identity_manual_body: "Send the recovery case to a protected support review queue.",
  recovery_identity_unavailable: "Not available",
  recovery_identity_available: "Available",
  recovery_identity_provider_notice: "These methods remain unavailable until their verified providers and data-retention rules are connected.",
  recovery_change_reason: "Choose a different problem",
  recovery_contact_title: "Where can we contact you?",
  recovery_contact_body: "Enter a secure email address you can access now. It is used only for this recovery case.",
  recovery_contact_label: "Secure contact email",
  recovery_contact_placeholder: "Enter an email you can access",
  recovery_submit_review: "Submit for review",
  recovery_review_pending_title: "Recovery request submitted",
  recovery_review_pending_trusted_body: "Open Recovery & Access on an active trusted device and approve this request. This request expires soon.",
  recovery_review_pending_contacts_body: "Two recovery contacts must approve this request within 24 hours. You can safely check the status here.",
  recovery_review_pending_manual_body: "The protected support queue received your request. Check {destination} for the result.",
  recovery_review_check: "Check status",
  recovery_review_rejected_title: "Recovery could not be approved",
  recovery_review_rejected_body: "This verification was declined or expired. Start again and choose another available method.",
  recovery_back_methods: "Back to recovery methods",
  recovery_code_title: "Enter the security code",
  recovery_email_code_body: "Enter the six-digit code sent to {destination}.",
  recovery_sms_code_body: "Enter the six-digit SMS code sent to {destination}.",
  recovery_whatsapp_code_body: "Enter the six-digit WhatsApp code sent to {destination}.",
  recovery_offline_code_body: "Enter one of the recovery codes you saved earlier.",
  recovery_code_label: "Security code",
  recovery_code_placeholder: "Enter your code",
  recovery_confirm_code: "Confirm code",
  recovery_resend: "Send another code",
  recovery_resend_countdown: "Send another code in {seconds}s",
  recovery_password_title: "Create a new password",
  recovery_password_body: "Use a password you have not used before. Updating it will sign the account out on every device.",
  recovery_password_label: "New password",
  recovery_password_placeholder: "Enter a strong new password",
  recovery_password_confirm_label: "Confirm new password",
  recovery_password_confirm_placeholder: "Enter the password again",
  recovery_password_rule_length: "At least 10 characters",
  recovery_password_rule_upper: "One uppercase and one lowercase letter",
  recovery_password_rule_number: "At least one number",
  recovery_save_password: "Save new password",
  recovery_signin_title: "Password updated securely",
  recovery_signin_body: "All previous sessions were revoked. Sign in with your new password to finish the required account security review.",
  recovery_signin_action: "Sign in with the new password",
  recovery_secure_title: "Secure your recovered account",
  recovery_secure_body: "Before continuing to VibeLink, review the contact information, two-step protection, and session reset.",
  recovery_contacts_title: "Contact information",
  recovery_contacts_body: "Confirm that the masked email and phone below still belong to you.",
  recovery_contacts_confirm: "I recognize this contact information",
  recovery_mfa_title: "Two-step verification",
  recovery_mfa_on: "Two-step verification is active. Review the connected method after recovery.",
  recovery_mfa_off: "Two-step verification is not active. We recommend enabling it after recovery.",
  recovery_mfa_reset: "The previous two-step method was removed after strong identity recovery. Set up a new method you control.",
  recovery_mfa_confirm: "I reviewed my two-step protection",
  recovery_sessions_title: "Previous sessions",
  recovery_sessions_body: "VibeLink revoked previous sessions so an attacker cannot remain connected.",
  recovery_sessions_updated: "{count} session records secured",
  recovery_finish_security: "Finish security review",
  recovery_complete_title: "Account recovery completed",
  recovery_complete_body: "Your password, sessions, contact information, and two-step protection have been reviewed.",
  recovery_continue_app: "Continue to VibeLink",
  recovery_error_wrong_account: "Sign in to the account you just recovered to finish its security review.",
  recovery_error_code_invalid: "That security code is not correct.",
});

function format(template, values = {}) {
  return Object.entries(values).reduce(
    (result, [key, value]) => result.replaceAll(`{${key}}`, String(value)),
    String(template || ""),
  );
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function readFollowup() {
  try {
    const value = JSON.parse(localStorage.getItem(FOLLOWUP_STORAGE_KEY) || "null");
    const createdAt = Number(value?.createdAt || 0);

    if (
      !value?.caseId ||
      !value?.caseToken ||
      !Number.isFinite(createdAt) ||
      Date.now() - createdAt > FOLLOWUP_MAX_AGE_MS
    ) {
      localStorage.removeItem(FOLLOWUP_STORAGE_KEY);
      return null;
    }

    return value;
  } catch (error) {
    localStorage.removeItem(FOLLOWUP_STORAGE_KEY);
    return null;
  }
}

function writeFollowup(value) {
  localStorage.setItem(
    FOLLOWUP_STORAGE_KEY,
    JSON.stringify({
      ...value,
      createdAt: Date.now(),
    }),
  );
}

function clearFollowup() {
  localStorage.removeItem(FOLLOWUP_STORAGE_KEY);
}

function safePhotoUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" ? url.href : "";
  } catch (error) {
    return "";
  }
}

export function createAccountRecoveryController({
  showView,
  showLoader,
  showToast,
  onReturnToLogin,
  onAccountMismatch,
  onCompleted,
}) {
  const root = document.getElementById("forgot-password-view");

  if (!root) {
    return {
      open() {},
      async resumeAfterSignIn() { return false; },
      destroy() {},
    };
  }

  const containers = new Map(
    Array.from(root.querySelectorAll("[data-recovery-container]")).map(
      (element) => [element.dataset.recoveryContainer, element],
    ),
  );
  const title = root.querySelector("[data-recovery-title]");
  const description = root.querySelector("[data-recovery-description]");
  const progress = Array.from(root.querySelectorAll("[data-recovery-progress]"));
  const eventController = new AbortController();
  let state = "identification";
  let caseId = "";
  let caseToken = "";
  let recoveryAccessToken = "";
  let account = null;
  let methods = [];
  let selectedMethod = "";
  let identifier = "";
  let resendTimer = null;
  let statusPollTimer = null;
  let codeDestination = "";
  let codeResendAfterSeconds = 0;
  let signInResult = null;
  let entryMode = "password-reset";
  let reason = "forgot_password";
  let advancedReasonSelected = false;
  let requiresIdentityVerification = false;
  let adapters = {};
  let identityMethods = [];
  let busy = false;

  function text(key, fallback = "") {
    const translated = window.LanguageProvider?.getText?.(key);

    if (typeof translated === "string" && translated.trim() && translated !== key) {
      return translated;
    }

    return FALLBACK_TEXT[key] || fallback || key;
  }

  function currentLanguage() {
    return String(
      window.LanguageProvider?.getCurrentLanguage?.() ||
      document.documentElement.lang ||
      "en",
    ).toLowerCase();
  }

  function setHeading(titleKey, bodyKey) {
    title.textContent = text(titleKey);
    description.textContent = text(bodyKey);
  }

  function showContainer(name, step) {
    const activeContainer = containers.get(name);

    containers.forEach((element, key) => {
      element.hidden = key !== name;
    });

    progress.forEach((element, index) => {
      element.classList.toggle("is-active", index + 1 === step);
      element.classList.toggle("is-complete", index + 1 < step);
    });

    root.dataset.recoveryState = state;
    activeContainer?.querySelector("input, button:not([data-recovery-back])")?.focus?.({
      preventScroll: true,
    });
  }

  function setContent(containerName, markup) {
    const container = containers.get(containerName);
    if (container) {
      container.innerHTML = markup;
    }
  }

  function methodIcon(method) {
    if (method === "email") return "fa-regular fa-envelope";
    if (method === "sms") return "fa-solid fa-comment-sms";
    if (method === "whatsapp") return "fa-brands fa-whatsapp";
    return "fa-solid fa-key";
  }

  function methodTitleKey(method) {
    if (method === "email") return "recovery_email_method";
    if (method === "sms") return "recovery_sms_method";
    if (method === "whatsapp") return "recovery_whatsapp_method";
    return "recovery_code_method";
  }

  function renderIdentification() {
    state = "identification";
    setHeading("recovery_identify_title", "recovery_identify_body");
    setContent("identification", `
      <form class="recovery__form" data-recovery-form="identification" novalidate>
        <label class="recovery__label" for="recovery-identifier">${text("recovery_identifier_label")}</label>
        <div class="recovery__input-shell">
          <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
          <input id="recovery-identifier" name="identifier" type="text" autocomplete="username" maxlength="160" placeholder="${text("recovery_identifier_placeholder")}" value="">
        </div>
        <p class="recovery__error" data-recovery-error hidden></p>
        <button class="recovery__primary" type="submit">
          <span>${text("recovery_next")}</span>
          <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
        </button>
      </form>
    `);
    const input = root.querySelector("#recovery-identifier");
    input.value = identifier;
    showContainer("identification", 1);
  }

  function renderConfirmation() {
    state = "confirmation";
    setHeading("recovery_confirm_title", "recovery_confirm_body");
    const photo = safePhotoUrl(account?.photoURL);
    const contact = [
      account?.username ? `@${account.username}` : "",
      account?.email,
      account?.phone,
    ].filter(Boolean).join(" · ");
    setContent("identification", `
      <article class="recovery__account-card">
        <span class="recovery__avatar" data-recovery-avatar>
          <i class="fa-solid fa-user" aria-hidden="true"></i>
        </span>
        <div>
          <strong data-recovery-account-name></strong>
          <span data-recovery-account-contact></span>
        </div>
        <i class="fa-solid fa-circle-check recovery__verified" aria-hidden="true"></i>
      </article>
      <div class="recovery__actions">
        <button class="recovery__primary" type="button" data-recovery-action="confirm-account">
          <span>${text("recovery_this_is_mine")}</span>
          <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
        </button>
        <button class="recovery__text-button" type="button" data-recovery-action="search-again">${text("recovery_not_my_account")}</button>
      </div>
    `);
    root.querySelector("[data-recovery-account-name]").textContent =
      account?.displayName || "VibeLink account";
    root.querySelector("[data-recovery-account-contact]").textContent = contact;

    if (photo) {
      const avatar = root.querySelector("[data-recovery-avatar]");
      const image = document.createElement("img");
      image.src = photo;
      image.alt = "";
      avatar.replaceChildren(image);
    }

    showContainer("identification", 1);
  }

  function renderReason() {
    state = "reason";
    setHeading("recovery_reason_title", "recovery_reason_body");
    const reasons = [
      ["account_hacked", "recovery_reason_hacked", "fa-solid fa-user-shield"],
      ["lost_email_or_device", "recovery_reason_contact", "fa-solid fa-laptop"],
      ["account_information_changed", "recovery_reason_changed", "fa-solid fa-pen-to-square"],
      ["lost_authenticator", "recovery_reason_authenticator", "fa-solid fa-shield-halved"],
    ];
    setContent("identification", `
      <form class="recovery__form" data-recovery-form="reason">
        <div class="recovery__choice-list">
          ${reasons.map(([value, key, icon], index) => `
            <label class="recovery__choice">
              <input type="radio" name="reason" value="${value}" ${reason === value || (!reasons.some(([candidate]) => candidate === reason) && index === 0) ? "checked" : ""}>
              <span class="recovery__choice-icon"><i class="${icon}" aria-hidden="true"></i></span>
              <strong>${text(key)}</strong>
              <span class="recovery__radio" aria-hidden="true"></span>
            </label>
          `).join("")}
        </div>
        <button class="recovery__primary" type="submit">
          <span>${text("recovery_next")}</span>
          <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
        </button>
      </form>
    `);
    showContainer("identification", 1);
  }

  function renderMethods() {
    state = "method";
    setHeading("recovery_method_title", "recovery_method_body");

    if (!methods.length) {
      renderIdentityOptions();
      return;
    }

    setContent("method", `
      <div class="recovery__method-list">
        ${methods.map((method) => {
          const detail = method.destination || format(
            text("recovery_codes_available", "{count} available codes"),
            { count: Number(method.remaining || 0) },
          );

          return `
          <button class="recovery__method" type="button" data-recovery-method="${method.id}">
            <span class="recovery__method-icon"><i class="${methodIcon(method.id)}" aria-hidden="true"></i></span>
            <span>
              <strong>${text(methodTitleKey(method.id))}</strong>
              <small>${escapeHtml(detail)}</small>
            </span>
            <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
          </button>
        `;
        }).join("")}
      </div>
      <button class="recovery__text-button" type="button" data-recovery-action="advanced-recovery">${text("recovery_cant_access_methods")}</button>
    `);
    showContainer("method", 2);
  }

  function renderIdentityOptions() {
    state = "identity";
    setHeading("recovery_identity_title", "recovery_identity_body");
    const definitions = [
      [
        "trusted_session",
        "fa-solid fa-laptop-shield",
        "recovery_identity_trusted_title",
        "recovery_identity_trusted_body",
      ],
      [
        "recovery_contacts",
        "fa-solid fa-user-group",
        "recovery_identity_contacts_title",
        "recovery_identity_contacts_body",
      ],
      [
        "video_selfie",
        "fa-solid fa-camera",
        "recovery_identity_video_title",
        "recovery_identity_video_body",
      ],
      [
        "identity_document",
        "fa-solid fa-id-card",
        "recovery_identity_document_title",
        "recovery_identity_document_body",
      ],
      [
        "manual_review",
        "fa-solid fa-user-shield",
        "recovery_identity_manual_title",
        "recovery_identity_manual_body",
      ],
    ];
    const availability = new Map(
      identityMethods.map((method) => [method.id, Boolean(method.available)]),
    );
    const availableDefinitions = definitions.filter(
      ([id]) => availability.get(id) === true,
    );

    setContent("identity", `
      <div class="recovery__identity-list" aria-label="${text("recovery_identity_title")}">
        ${availableDefinitions.map(([id, icon, titleKey, bodyKey]) => {
          return `
          <button class="recovery__identity-method is-available" type="button" data-recovery-identity-method="${id}">
            <span class="recovery__method-icon"><i class="${icon}" aria-hidden="true"></i></span>
            <span>
              <strong>${text(titleKey)}</strong>
              <small>${text(bodyKey)}</small>
            </span>
            <em>${text("recovery_identity_available")}</em>
          </button>
        `;
        }).join("")}
      </div>
      <p class="recovery__provider-notice" ${identityMethods.some((method) => method.available) ? "hidden" : ""}>
        <i class="fa-solid fa-lock" aria-hidden="true"></i>
        <span>${text("recovery_identity_provider_notice")}</span>
      </p>
      <div class="recovery__identity-actions">
        ${methods.length ? `<button class="recovery__secondary" type="button" data-recovery-action="back-methods">${text("recovery_back_methods")}</button>` : ""}
        <button class="recovery__text-button" type="button" data-recovery-action="change-reason">${text("recovery_change_reason")}</button>
      </div>
    `);
    showContainer("identity", 3);
  }

  function renderIdentityContact(method) {
    selectedMethod = method;
    state = "identity-contact";
    setHeading("recovery_contact_title", "recovery_contact_body");
    setContent("identity", `
      <form class="recovery__form" data-recovery-form="identity-contact" novalidate>
        <label class="recovery__label" for="recovery-contact-email">${text("recovery_contact_label")}</label>
        <div class="recovery__input-shell">
          <i class="fa-regular fa-envelope" aria-hidden="true"></i>
          <input id="recovery-contact-email" name="contactEmail" type="email" autocomplete="email" maxlength="160" placeholder="${text("recovery_contact_placeholder")}">
        </div>
        <p class="recovery__error" data-recovery-error hidden></p>
        <button class="recovery__primary" type="submit">
          <span>${text("recovery_submit_review")}</span>
          <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
        </button>
        <button class="recovery__text-button" type="button" data-recovery-action="back-identity">${text("recovery_change_reason")}</button>
      </form>
    `);
    showContainer("identity", 3);
  }

  function stopStatusPolling() {
    window.clearTimeout(statusPollTimer);
    statusPollTimer = null;
  }

  function renderReviewPending(result = {}) {
    state = "review-pending";
    const trusted = selectedMethod === "trusted_session";
    const recoveryContacts = selectedMethod === "recovery_contacts";
    const destination = String(result.secureContactEmail || "");
    const bodyKey = trusted
      ? "recovery_review_pending_trusted_body"
      : recoveryContacts
        ? "recovery_review_pending_contacts_body"
        : "recovery_review_pending_manual_body";
    setHeading("recovery_review_pending_title", bodyKey);
    description.textContent = trusted
      ? text("recovery_review_pending_trusted_body")
      : recoveryContacts
        ? text("recovery_review_pending_contacts_body")
        : format(text("recovery_review_pending_manual_body"), {
            destination: destination || text("recovery_contact_title"),
          });
    setContent("identity", `
      <article class="recovery__result-card recovery__result-card--pending">
        <span><i class="fa-solid fa-hourglass-half" aria-hidden="true"></i></span>
        <div>
          <strong>${text("recovery_review_pending_title")}</strong>
          <p>${escapeHtml(description.textContent)}</p>
        </div>
      </article>
      <button class="recovery__primary" type="button" data-recovery-action="check-review">
        <span>${text("recovery_review_check")}</span>
        <i class="fa-solid fa-rotate" aria-hidden="true"></i>
      </button>
      <button class="recovery__text-button" type="button" data-recovery-action="change-reason">${text("recovery_change_reason")}</button>
    `);
    showContainer("identity", 3);
    stopStatusPolling();
    statusPollTimer = window.setTimeout(() => void checkReviewStatus(), 10_000);
  }

  function renderReviewRejected() {
    state = "review-rejected";
    setHeading("recovery_review_rejected_title", "recovery_review_rejected_body");
    setContent("identity", `
      <article class="recovery__result-card recovery__result-card--error">
        <span><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i></span>
        <div>
          <strong>${text("recovery_review_rejected_title")}</strong>
          <p>${text("recovery_review_rejected_body")}</p>
        </div>
      </article>
      <button class="recovery__primary" type="button" data-recovery-action="change-reason">
        <span>${text("recovery_change_reason")}</span>
        <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
      </button>
    `);
    showContainer("identity", 3);
  }

  function startCountdown(seconds) {
    window.clearInterval(resendTimer);
    let remaining = Math.max(0, Number(seconds || 0));

    const update = () => {
      const button = root.querySelector("[data-recovery-action='resend']");
      if (!button) return;
      button.disabled = remaining > 0;
      button.textContent = remaining > 0
        ? format(text("recovery_resend_countdown"), { seconds: remaining })
        : text("recovery_resend");
      codeResendAfterSeconds = remaining;
    };

    update();
    if (remaining <= 0) return;
    resendTimer = window.setInterval(() => {
      remaining -= 1;
      update();
      if (remaining <= 0) window.clearInterval(resendTimer);
    }, 1000);
  }

  function renderCode(destination = "", resendAfterSeconds = 0) {
    state = "code";
    codeDestination = destination;
    codeResendAfterSeconds = resendAfterSeconds;
    const bodyKey = selectedMethod === "email"
      ? "recovery_email_code_body"
      : selectedMethod === "sms"
        ? "recovery_sms_code_body"
        : selectedMethod === "whatsapp"
          ? "recovery_whatsapp_code_body"
          : "recovery_offline_code_body";
    setHeading("recovery_code_title", bodyKey);
    description.textContent = selectedMethod === "recovery_code"
      ? text(bodyKey)
      : format(text(bodyKey), { destination });
    setContent("method", `
      <form class="recovery__form" data-recovery-form="code" novalidate>
        <label class="recovery__label" for="recovery-code">${text("recovery_code_label")}</label>
        <div class="recovery__input-shell recovery__input-shell--code">
          <i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
          <input id="recovery-code" name="code" type="text" autocomplete="one-time-code" maxlength="19" placeholder="${text("recovery_code_placeholder")}">
        </div>
        <p class="recovery__error" data-recovery-error hidden></p>
        <button class="recovery__primary" type="submit">
          <span>${text("recovery_confirm_code")}</span>
          <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
        </button>
      </form>
      ${selectedMethod !== "recovery_code" ? `<button class="recovery__text-button" type="button" data-recovery-action="resend">${text("recovery_resend")}</button>` : ""}
      ${methods.length > 1 ? `<button class="recovery__text-button" type="button" data-recovery-action="other-method">${text("recovery_other_direct_method")}</button>` : ""}
      <button class="recovery__text-button" type="button" data-recovery-action="advanced-recovery">${text("recovery_cant_access_methods")}</button>
    `);
    showContainer("method", 2);
    startCountdown(resendAfterSeconds);
  }

  function renderPassword() {
    state = "password";
    setHeading("recovery_password_title", "recovery_password_body");
    setContent("secure", `
      <form class="recovery__form" data-recovery-form="password" novalidate>
        <label class="recovery__label" for="recovery-password">${text("recovery_password_label")}</label>
        <div class="recovery__input-shell">
          <i class="fa-solid fa-lock" aria-hidden="true"></i>
          <input id="recovery-password" name="password" type="password" autocomplete="new-password" maxlength="128" placeholder="${text("recovery_password_placeholder")}">
          <button class="recovery__reveal" type="button" data-recovery-action="toggle-password" aria-label="Show password"><i class="fa-solid fa-eye" aria-hidden="true"></i></button>
        </div>
        <label class="recovery__label" for="recovery-password-confirm">${text("recovery_password_confirm_label")}</label>
        <div class="recovery__input-shell">
          <i class="fa-solid fa-lock" aria-hidden="true"></i>
          <input id="recovery-password-confirm" name="confirmPassword" type="password" autocomplete="new-password" maxlength="128" placeholder="${text("recovery_password_confirm_placeholder")}">
        </div>
        <ul class="recovery__password-rules">
          <li>${text("recovery_password_rule_length")}</li>
          <li>${text("recovery_password_rule_upper")}</li>
          <li>${text("recovery_password_rule_number")}</li>
        </ul>
        <p class="recovery__error" data-recovery-error hidden></p>
        <button class="recovery__primary" type="submit">
          <span>${text("recovery_save_password")}</span>
          <i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
        </button>
      </form>
    `);
    showContainer("secure", 4);
  }

  function renderSignInRequired(result) {
    state = "signin-required";
    signInResult = result || signInResult || {};
    setHeading("recovery_signin_title", "recovery_signin_body");
    setContent("result", `
      <article class="recovery__result-card recovery__result-card--success">
        <span><i class="fa-solid fa-check" aria-hidden="true"></i></span>
        <div>
          <strong>${text("recovery_sessions_title")}</strong>
          <p>${text("recovery_sessions_body")}</p>
          <small>${format(text("recovery_sessions_updated"), {
            count: Number(signInResult?.revokedSessionCount || 0),
          })}</small>
        </div>
      </article>
      <button class="recovery__primary" type="button" data-recovery-action="sign-in">
        <span>${text("recovery_signin_action")}</span>
        <i class="fa-solid fa-arrow-right-to-bracket" aria-hidden="true"></i>
      </button>
    `);
    showContainer("result", 5);
  }

  function renderSecureFollowup(result) {
    state = "followup";
    account = result.account || account;
    setHeading("recovery_secure_title", "recovery_secure_body");
    setContent("secure", `
      <form class="recovery__form" data-recovery-form="followup">
        <article class="recovery__review-card">
          <span><i class="fa-solid fa-address-card" aria-hidden="true"></i></span>
          <div>
            <strong>${text("recovery_contacts_title")}</strong>
            <p>${text("recovery_contacts_body")}</p>
            <small data-recovery-contact-summary></small>
            <label class="recovery__check recovery__check--inline">
              <input type="checkbox" name="contactsReviewed">
              <span aria-hidden="true"></span>
              <em>${text("recovery_contacts_confirm")}</em>
            </label>
          </div>
        </article>
        <article class="recovery__review-card">
          <span><i class="fa-solid fa-shield-halved" aria-hidden="true"></i></span>
          <div>
            <strong>${text("recovery_mfa_title")}</strong>
            <p>${text(
              account?.mfaReset
                ? "recovery_mfa_reset"
                : account?.hasMfa
                  ? "recovery_mfa_on"
                  : "recovery_mfa_off",
            )}</p>
            <label class="recovery__check recovery__check--inline">
              <input type="checkbox" name="mfaReviewed">
              <span aria-hidden="true"></span>
              <em>${text("recovery_mfa_confirm")}</em>
            </label>
          </div>
        </article>
        <article class="recovery__review-card recovery__review-card--complete">
          <span><i class="fa-solid fa-laptop-file" aria-hidden="true"></i></span>
          <div>
            <strong>${text("recovery_sessions_title")}</strong>
            <p>${text("recovery_sessions_body")}</p>
          </div>
          <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
        </article>
        <p class="recovery__error" data-recovery-error hidden></p>
        <button class="recovery__primary" type="submit">
          <span>${text("recovery_finish_security")}</span>
          <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
        </button>
      </form>
    `);
    root.querySelector("[data-recovery-contact-summary]").textContent =
      [account?.email, account?.phone].filter(Boolean).join(" · ") || "—";
    showContainer("secure", 4);
  }

  function renderCompleted() {
    state = "completed";
    setHeading("recovery_complete_title", "recovery_complete_body");
    setContent("result", `
      <article class="recovery__completion-mark">
        <span><i class="fa-solid fa-circle-check" aria-hidden="true"></i></span>
        <div><strong>VibeLink</strong><small>${text("recovery_complete_body")}</small></div>
      </article>
      <button class="recovery__primary" type="button" data-recovery-action="continue-app">
        <span>${text("recovery_continue_app")}</span>
        <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
      </button>
    `);
    showContainer("result", 5);
  }

  function showError(message) {
    const element = root.querySelector("[data-recovery-error]");
    if (!element) return;
    element.textContent = message;
    element.hidden = !message;
  }

  function errorMessage(error) {
    if (error?.code === "functions/invalid-argument") {
      if (state === "code") {
        return text("recovery_error_code_invalid", "That security code is not correct.");
      }

      if (state === "identification") {
        return text("recovery_error_identifier", "Enter valid account details.");
      }

      if (state === "password") {
        return text("recovery_error_password", "Choose a stronger password.");
      }
    }

    const messages = {
      "functions/not-found": "recovery_error_not_found",
      "functions/resource-exhausted": "recovery_error_limited",
      "functions/deadline-exceeded": "recovery_error_expired",
      "functions/permission-denied": "recovery_error_expired",
      "functions/unavailable": "recovery_error_delivery",
      "functions/failed-precondition": "recovery_error_unavailable",
    };
    const key = messages[error?.code] || "recovery_error_generic";
    return text(key, error?.message || "The recovery step could not be completed.");
  }

  async function run(action) {
    if (busy) return;
    busy = true;
    showError("");
    showLoader(true);

    try {
      await action();
    } catch (error) {
      console.error("Account recovery step failed:", error);
      showError(errorMessage(error));
    } finally {
      busy = false;
      showLoader(false);
    }
  }

  async function submitIdentification(form) {
    identifier = String(new FormData(form).get("identifier") || "").trim();
    if (!identifier) {
      showError(text("recovery_error_identifier", "Enter your account details."));
      return;
    }

    await run(async () => {
      const response = await startRecovery({
        identifier,
        language: currentLanguage(),
      });
      const result = response.data || {};
      caseId = String(result.caseId || "");
      caseToken = String(result.caseToken || "");
      account = result.account || null;
      methods = Array.isArray(result.availableMethods)
        ? result.availableMethods
        : [];
      adapters = result.adapters || {};
      identityMethods = Array.isArray(result.identityMethods)
        ? result.identityMethods
        : [];
      renderConfirmation();
    });
  }

  async function submitReason(form) {
    reason = String(new FormData(form).get("reason") || "account_hacked");
    await run(async () => {
      const response = await updateReason({ caseId, caseToken, reason });
      advancedReasonSelected = true;
      methods = Array.isArray(response.data?.availableMethods)
        ? response.data.availableMethods
        : methods;
      adapters = response.data?.adapters || adapters;
      identityMethods = Array.isArray(response.data?.identityMethods)
        ? response.data.identityMethods
        : identityMethods;
      requiresIdentityVerification = Boolean(
        response.data?.requiresIdentityVerification,
      );

      if (requiresIdentityVerification || methods.length === 0) {
        renderIdentityOptions();
        return;
      }

      renderMethods();
    });
  }

  async function chooseMethod(method) {
    selectedMethod = method;
    await run(async () => {
      const response = await selectMethod({
        caseId,
        caseToken,
        method,
        language: currentLanguage(),
      });
      renderCode(
        String(response.data?.destination || ""),
        Number(response.data?.resendAfterSeconds || 0),
      );
    });
  }

  async function startIdentityRecovery(method, contactEmail = "") {
    selectedMethod = method;
    await run(async () => {
      const response = await selectIdentityMethod({
        caseId,
        caseToken,
        method,
        contactEmail,
        language: currentLanguage(),
      });
      renderReviewPending(response.data || {});
    });
  }

  async function submitIdentityContact(form) {
    const contactEmail = String(
      new FormData(form).get("contactEmail") || "",
    ).trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      showError(text(
        "recovery_error_contact_email",
        "Enter a secure email address you can access.",
      ));
      return;
    }

    await startIdentityRecovery(selectedMethod, contactEmail);
  }

  async function checkReviewStatus() {
    stopStatusPolling();

    await run(async () => {
      const response = await getRecoveryCaseStatus({ caseId, caseToken });
      const result = response.data || {};

      if (result.approved && result.recoveryAccessToken) {
        recoveryAccessToken = String(result.recoveryAccessToken);
        renderPassword();
        return;
      }

      if (["rejected", "expired"].includes(String(result.status || ""))) {
        renderReviewRejected();
        return;
      }

      renderReviewPending(result);
    });
  }

  async function submitCode(form) {
    const code = String(new FormData(form).get("code") || "").trim();
    if (!code) {
      showError(text("recovery_error_code", "Enter the recovery code."));
      return;
    }

    await run(async () => {
      const response = await verifyMethod({ caseId, caseToken, code });
      recoveryAccessToken = String(response.data?.recoveryAccessToken || "");
      renderPassword();
    });
  }

  async function submitPassword(form) {
    const data = new FormData(form);
    const password = String(data.get("password") || "");
    const confirmation = String(data.get("confirmPassword") || "");

    if (
      password.length < 10 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/\d/.test(password)
    ) {
      showError(text("recovery_error_password", "Use at least 10 characters with uppercase, lowercase, and a number."));
      return;
    }

    if (password !== confirmation) {
      showError(text("recovery_error_password_match", "The passwords do not match."));
      return;
    }

    await run(async () => {
      const response = await completePassword({
        caseId,
        caseToken,
        recoveryAccessToken,
        password,
      });
      writeFollowup({
        caseId,
        caseToken,
        accountUid: String(response.data?.accountUid || ""),
      });
      renderSignInRequired(response.data || {});
    });
  }

  async function submitFollowup(form) {
    const data = new FormData(form);
    const contactsReviewed = data.get("contactsReviewed") === "on";
    const mfaReviewed = data.get("mfaReviewed") === "on";

    if (!contactsReviewed || !mfaReviewed) {
      showError(text("recovery_error_review", "Review and confirm both security items."));
      return;
    }

    await run(async () => {
      await completeFollowup({
        caseId,
        caseToken,
        contactsReviewed,
        mfaReviewed,
      });
      clearFollowup();
      renderCompleted();
    });
  }

  root.addEventListener("submit", (event) => {
    const form = event.target.closest("[data-recovery-form]");
    if (!form) return;
    event.preventDefault();
    const name = form.dataset.recoveryForm;
    if (name === "identification") void submitIdentification(form);
    if (name === "reason") void submitReason(form);
    if (name === "code") void submitCode(form);
    if (name === "identity-contact") void submitIdentityContact(form);
    if (name === "password") void submitPassword(form);
    if (name === "followup") void submitFollowup(form);
  }, { signal: eventController.signal });

  root.addEventListener("click", (event) => {
    const methodButton = event.target.closest("[data-recovery-method]");
    if (methodButton) {
      void chooseMethod(methodButton.dataset.recoveryMethod);
      return;
    }

    const identityButton = event.target.closest(
      "[data-recovery-identity-method]",
    );
    if (identityButton) {
      const method = String(identityButton.dataset.recoveryIdentityMethod || "");

      if (method === "trusted_session" || method === "recovery_contacts") {
        void startIdentityRecovery(method);
      } else {
        renderIdentityContact(method);
      }
      return;
    }

    const action = event.target.closest("[data-recovery-action]")
      ?.dataset.recoveryAction;
    if (!action) return;
    if (action === "confirm-account") {
      if (entryMode === "account-access") {
        renderReason();
      } else {
        renderMethods();
      }
    }
    if (action === "search-again") {
      caseId = "";
      caseToken = "";
      account = null;
      methods = [];
      adapters = {};
      identityMethods = [];
      stopStatusPolling();
      renderIdentification();
    }
    if (action === "other-method") renderMethods();
    if (action === "advanced-recovery") {
      if (advancedReasonSelected) {
        renderIdentityOptions();
      } else {
        renderReason();
      }
    }
    if (action === "change-reason") renderReason();
    if (action === "back-methods") renderMethods();
    if (action === "back-identity") renderIdentityOptions();
    if (action === "check-review") void checkReviewStatus();
    if (action === "resend") void chooseMethod(selectedMethod);
    if (action === "toggle-password") {
      const input = root.querySelector("#recovery-password");
      const icon = event.target.closest("button")?.querySelector("i");
      if (input) {
        input.type = input.type === "password" ? "text" : "password";
        if (icon) icon.className = input.type === "text"
          ? "fa-solid fa-eye-slash"
          : "fa-solid fa-eye";
      }
    }
    if (action === "sign-in") {
      onReturnToLogin?.(identifier.includes("@") ? identifier : "");
    }
    if (action === "continue-app") onCompleted?.();
  }, { signal: eventController.signal });

  root.querySelector("[data-recovery-back]")?.addEventListener("click", () => {
    if (["identification", "signin-required", "completed"].includes(state)) {
      onReturnToLogin?.(identifier.includes("@") ? identifier : "");
      return;
    }
    if (state === "confirmation") renderIdentification();
    else if (state === "reason") renderConfirmation();
    else if (state === "method") renderConfirmation();
    else if (state === "identity") renderReason();
    else if (state === "identity-contact") renderIdentityOptions();
    else if (state === "review-pending") renderIdentityOptions();
    else if (state === "review-rejected") renderReason();
    else if (state === "code") renderMethods();
    else if (state === "password") renderMethods();
  }, { signal: eventController.signal });

  window.addEventListener("vibelink:language-changed", () => {
    if (state === "identification") renderIdentification();
    else if (state === "confirmation") renderConfirmation();
    else if (state === "reason") renderReason();
    else if (state === "method") renderMethods();
    else if (state === "identity") renderIdentityOptions();
    else if (state === "identity-contact") renderIdentityContact(selectedMethod);
    else if (state === "review-pending") renderReviewPending();
    else if (state === "review-rejected") renderReviewRejected();
    else if (state === "code") renderCode(codeDestination, codeResendAfterSeconds);
    else if (state === "password") renderPassword();
    else if (state === "signin-required") renderSignInRequired(signInResult);
    else if (state === "followup") renderSecureFollowup({ account });
    else if (state === "completed") renderCompleted();
  }, { signal: eventController.signal });

  return {
    open(prefill = "", options = {}) {
      identifier = String(prefill || "").trim();
      caseId = "";
      caseToken = "";
      recoveryAccessToken = "";
      account = null;
      methods = [];
      selectedMethod = "";
      codeDestination = "";
      codeResendAfterSeconds = 0;
      signInResult = null;
      entryMode = options.mode === "account-access"
        ? "account-access"
        : "password-reset";
      reason = entryMode === "account-access"
        ? "account_hacked"
        : "forgot_password";
      advancedReasonSelected = false;
      requiresIdentityVerification = false;
      stopStatusPolling();
      showView("forgot");
      renderIdentification();
    },

    async resumeAfterSignIn(user) {
      const followup = readFollowup();
      if (!followup) return false;

      if (followup.accountUid && user?.uid !== followup.accountUid) {
        showToast?.("recovery_error_wrong_account", "error");
        await onAccountMismatch?.();
        return true;
      }

      try {
        const response = await getFollowup({
          caseId: followup.caseId,
          caseToken: followup.caseToken,
        });

        if (!response.data?.required) {
          clearFollowup();
          return false;
        }

        caseId = followup.caseId;
        caseToken = followup.caseToken;
        account = response.data.account || null;
        showView("forgot");
        renderSecureFollowup(response.data);
        return true;
      } catch (error) {
        console.warn("Recovery follow-up could not be resumed.", error);

        if (error?.code === "functions/permission-denied") {
          showToast?.("recovery_error_wrong_account", "error");
          await onAccountMismatch?.();
          return true;
        }

        clearFollowup();
        return false;
      }
    },

    destroy() {
      eventController.abort();
      window.clearInterval(resendTimer);
      stopStatusPolling();
    },
  };
}
