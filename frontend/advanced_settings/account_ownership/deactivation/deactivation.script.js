import {
  app,
  auth,
} from "../../../login/firebase-config.js";

import {
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

import {
  getFunctions,
  httpsCallable,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";

const functions = getFunctions(app, "us-central1");
const deactivateAccountRuntime = httpsCallable(
  functions,
  "deactivateAccount",
);

const LOGIN_PATH = ["localhost", "127.0.0.1"].includes(
  window.location.hostname,
)
  ? "/frontend/login/index.html"
  : "/login/index.html";

let currentUser = null;
let isSubmitting = false;
let eventController = null;
let authUnsubscribe = null;

function getRoot() {
  return document.querySelector(".account-deactivation");
}

function getElement(id) {
  return getRoot()?.querySelector(`#${id}`) || null;
}

function translate(key) {
  const value = window.LanguageProvider?.getText?.(key);
  return value && value !== key ? value : key;
}

function applyTranslations() {
  window.LanguageProvider?.translatePage?.();

  getRoot()
    ?.querySelectorAll("[data-i18n-aria-label]")
    .forEach((element) => {
      const key = element.dataset.i18nAriaLabel;

      if (key) {
        element.setAttribute("aria-label", translate(key));
      }
    });

  updateAvailabilityTooltip();
}

function updateAvailabilityTooltip() {
  const tooltip = getElement("account-deactivation-tooltip");

  if (!tooltip) {
    return;
  }

  const key = auth.currentUser?.isAnonymous
    ? "account_deactivation_guest_tooltip"
    : "account_deactivation_info_tooltip";

  tooltip.dataset.i18n = key;
  tooltip.textContent = translate(key);
}

function showError(message) {
  const error = getElement("account-deactivation-error");

  if (!error) {
    return;
  }

  error.textContent = message;
  error.hidden = !message;
}

function clearError() {
  showError("");
}

function hasCompleteForm() {
  return Boolean(
    currentUser &&
    !currentUser.isAnonymous &&
    getElement("account-deactivation-reason")?.value &&
    getElement("account-deactivation-password")?.value &&
    getElement("account-deactivation-acknowledgement")?.checked,
  );
}

function updateSubmitState() {
  const button = getElement("account-deactivation-submit");

  if (!button) {
    return;
  }

  button.disabled = isSubmitting || !hasCompleteForm();
  button.setAttribute("aria-busy", String(isSubmitting));

  const icon = button.querySelector("i");

  if (icon) {
    icon.className = isSubmitting
      ? "fa-solid fa-spinner fa-spin"
      : "fa-solid fa-user-slash";
  }
}

function getLanguage() {
  return String(
    window.LanguageProvider?.currentLang ||
    document.documentElement.lang ||
    "en",
  )
    .toLowerCase()
    .split("-")[0];
}

async function clearCurrentPresence() {
  const clearPresence =
    window.VibeLinkPresence?.clearCurrentConnection;

  if (typeof clearPresence === "function") {
    await clearPresence();
  }
}

function getErrorMessage(error) {
  const code = String(error?.code || "");
  const reason = String(error?.details?.reason || "");

  if (
    code.includes("wrong-password") ||
    code.includes("invalid-credential") ||
    code.includes("invalid-login-credentials") ||
    reason === "invalid_password"
  ) {
    return translate("account_deactivation_error_password");
  }

  if (
    code.includes("too-many-requests") ||
    code.includes("resource-exhausted") ||
    reason === "too_many_attempts"
  ) {
    return translate("account_deactivation_error_attempts");
  }

  if (
    code.includes("requires-recent-login") ||
    reason === "recent_authentication_required"
  ) {
    return translate("account_deactivation_error_recent_auth");
  }

  if (code.includes("unauthenticated")) {
    return translate("account_deactivation_error_signed_out");
  }

  return translate("account_deactivation_error_default");
}

async function handleSubmit(event) {
  event.preventDefault();
  clearError();

  if (!hasCompleteForm() || isSubmitting) {
    updateSubmitState();
    return;
  }

  const user = currentUser;
  const password = getElement("account-deactivation-password")?.value || "";
  const reason = getElement("account-deactivation-reason")?.value || "";

  if (!user?.email) {
    showError(translate("account_deactivation_error_password_account"));
    return;
  }

  isSubmitting = true;
  updateSubmitState();

  try {
    await deactivateAccountRuntime({
      reason,
      password,
      language: getLanguage(),
    });
  } catch (error) {
    console.error("Account deactivation failed:", {
      code: error?.code || "unknown",
      reason: error?.details?.reason || "",
    });

    showError(getErrorMessage(error));
    isSubmitting = false;
    updateSubmitState();
    return;
  }

  authUnsubscribe?.();
  authUnsubscribe = null;
  clearError();

  try {
    await clearCurrentPresence();
  } catch (error) {
    console.warn(
      "Local presence cleanup was deferred after deactivation.",
      error,
    );
  }

  try {
    await signOut(auth);
  } catch (error) {
    console.warn(
      "Firebase Auth sign-out was deferred after deactivation.",
      error,
    );
  }

  window.location.replace(
    LOGIN_PATH,
  );
}

function togglePasswordVisibility() {
  const input = getElement("account-deactivation-password");
  const button = getElement("account-deactivation-password-toggle");

  if (!input || !button) {
    return;
  }

  const shouldShow = input.type === "password";
  input.type = shouldShow ? "text" : "password";

  const icon = button.querySelector("i");

  if (icon) {
    icon.className = shouldShow
      ? "fa-solid fa-eye-slash"
      : "fa-solid fa-eye";
  }

  button.setAttribute(
    "aria-label",
    translate(
      shouldShow
        ? "account_deactivation_hide_password"
        : "account_deactivation_show_password",
    ),
  );
}

function handleFieldChange() {
  clearError();
  updateSubmitState();
}

function bindEvents() {
  eventController?.abort();
  eventController = new AbortController();
  const { signal } = eventController;

  getElement("account-deactivation-form")?.addEventListener(
    "submit",
    handleSubmit,
    { signal },
  );

  [
    "account-deactivation-reason",
    "account-deactivation-password",
    "account-deactivation-acknowledgement",
  ].forEach((id) => {
    const element = getElement(id);
    element?.addEventListener("input", handleFieldChange, { signal });
    element?.addEventListener("change", handleFieldChange, { signal });
  });

  getElement("account-deactivation-password-toggle")?.addEventListener(
    "click",
    togglePasswordVisibility,
    { signal },
  );

  window.addEventListener(
    "vibelink:language-changed",
    applyTranslations,
    { signal },
  );
}

function handleAuthState(user) {
  currentUser = user && !user.isAnonymous ? user : null;

  if (!currentUser && !isSubmitting) {
    clearError();
  }

  updateAvailabilityTooltip();
  updateSubmitState();
}

export function destroyAccountDeactivation() {
  eventController?.abort();
  eventController = null;

  authUnsubscribe?.();
  authUnsubscribe = null;

  currentUser = null;
  isSubmitting = false;
}

export function initAccountDeactivation() {
  if (!getRoot()) {
    return;
  }

  destroyAccountDeactivation();
  applyTranslations();
  bindEvents();
  clearError();

  authUnsubscribe = onAuthStateChanged(
    auth,
    handleAuthState,
    (error) => {
      console.error("Account deactivation auth listener failed:", error);
      showError(translate("account_deactivation_error_signed_out"));
    },
  );

  handleAuthState(auth.currentUser);
}

window.initAccountDeactivation = initAccountDeactivation;
window.destroyAccountDeactivation = destroyAccountDeactivation;
