import {
  PhoneAuthProvider,
  PhoneMultiFactorGenerator,
  RecaptchaVerifier,
  TotpMultiFactorGenerator,
  getMultiFactorResolver,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

const RESEND_DELAY_SECONDS = 30;

function normalizeCode(value) {
  return String(value || "").replace(/\D/g, "").slice(0, 6);
}

function factorType(hint) {
  if (hint?.factorId === TotpMultiFactorGenerator.FACTOR_ID) {
    return "totp";
  }

  if (hint?.factorId === PhoneMultiFactorGenerator.FACTOR_ID) {
    return "phone";
  }

  return "unknown";
}

export function createMfaChallengeController({
  auth,
  showView,
  showLoader,
  showToast,
  onResolved,
  onCancelled,
}) {
  const elements = {
    view: document.getElementById("mfa-view"),
    back: document.getElementById("mfa-back-btn"),
    title: document.getElementById("mfa-title"),
    description: document.getElementById("mfa-description"),
    methodList: document.getElementById("mfa-method-list"),
    form: document.getElementById("mfa-code-form"),
    code: document.getElementById("mfa-code"),
    error: document.getElementById("mfa-code-error"),
    resend: document.getElementById("mfa-resend-btn"),
    resendLabel: document.getElementById("mfa-resend-label"),
    inlineLoader: document.getElementById("mfa-inline-loader"),
    loaderLabel: document.getElementById("mfa-loader-label"),
  };

  let resolver = null;
  let selectedHint = null;
  let verificationId = "";
  let recaptchaVerifier = null;
  let resendTimer = null;
  let isBusy = false;

  function text(key, fallback) {
    const translated = window.LanguageProvider?.getText?.(key);
    return translated && translated !== key ? translated : fallback;
  }

  function format(key, replacements, fallback) {
    let value = text(key, fallback);

    Object.entries(replacements || {}).forEach(([name, replacement]) => {
      value = value.replaceAll(`{${name}}`, String(replacement));
    });

    return value;
  }

  function setError(message = "") {
    elements.error.textContent = message;
    elements.error.classList.toggle("hidden", !message);
  }

  function setBusy(busy, labelKey = "login_mfa_preparing") {
    isBusy = Boolean(busy);
    elements.inlineLoader.classList.toggle("hidden", !isBusy);
    elements.methodList.classList.toggle("hidden", isBusy);
    elements.form.classList.toggle("hidden", isBusy || !selectedHint);
    elements.loaderLabel.textContent = text(
      labelKey,
      "Preparing your secure verification…",
    );
  }

  function clearRuntime() {
    window.clearInterval(resendTimer);
    recaptchaVerifier?.clear();
    recaptchaVerifier = null;
    resolver = null;
    selectedHint = null;
    verificationId = "";
    isBusy = false;
    elements.code.value = "";
    elements.methodList.replaceChildren();
    elements.methodList.classList.remove("hidden");
    elements.form.classList.add("hidden");
    elements.inlineLoader.classList.add("hidden");
    elements.resend.classList.add("hidden");
    setError();
  }

  function getPresentation(hint) {
    if (factorType(hint) === "totp") {
      return {
        icon: "fa-solid fa-mobile-screen-button",
        title: hint.displayName || text(
          "login_mfa_authenticator_title",
          "Authenticator app",
        ),
        detail: text(
          "login_mfa_authenticator_body",
          "Use the current code from your app.",
        ),
      };
    }

    return {
      icon: "fa-solid fa-comment-sms",
      title: hint.displayName || text(
        "login_mfa_sms_title",
        "Text message",
      ),
      detail: hint.phoneNumber || text(
        "login_mfa_sms_body",
        "Receive a code on your mobile number.",
      ),
    };
  }

  function renderMethodList() {
    elements.methodList.replaceChildren();
    elements.methodList.classList.remove("hidden");
    elements.form.classList.add("hidden");
    selectedHint = null;

    resolver.hints.forEach((hint) => {
      if (factorType(hint) === "unknown") {
        return;
      }

      const presentation = getPresentation(hint);
      const button = document.createElement("button");

      button.type = "button";
      button.className = "mfa-method-button";
      button.dataset.factorUid = hint.uid;
      button.innerHTML = `
        <span class="mfa-method-icon"><i class="${presentation.icon}" aria-hidden="true"></i></span>
        <span><strong></strong><small></small></span>
        <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
      `;
      button.querySelector("strong").textContent = presentation.title;
      button.querySelector("small").textContent = presentation.detail;
      button.addEventListener("click", () => void selectFactor(hint));
      elements.methodList.appendChild(button);
    });
  }

  function showCodeForm(hint) {
    const type = factorType(hint);

    elements.methodList.classList.add("hidden");
    elements.form.classList.remove("hidden");
    elements.code.value = "";
    setError();

    elements.title.textContent = text(
      "login_mfa_code_title",
      "Enter your verification code",
    );
    elements.description.textContent = type === "phone"
      ? format(
        "login_mfa_phone_code_body",
        { phone: hint.phoneNumber || "" },
        `Enter the code sent to ${hint.phoneNumber || "your phone"}.`,
      )
      : text(
        "login_mfa_totp_code_body",
        "Enter the current 6-digit code from your authenticator app.",
      );

    elements.resend.classList.toggle("hidden", type !== "phone");
    window.requestAnimationFrame(() => elements.code.focus());
  }

  async function sendPhoneCode(hint) {
    recaptchaVerifier?.clear();
    recaptchaVerifier = new RecaptchaVerifier(
      auth,
      "login-mfa-recaptcha",
      { size: "invisible" },
    );

    const provider = new PhoneAuthProvider(auth);
    verificationId = await provider.verifyPhoneNumber(
      {
        multiFactorHint: hint,
        session: resolver.session,
      },
      recaptchaVerifier,
    );
  }

  async function selectFactor(hint) {
    if (isBusy) {
      return;
    }

    selectedHint = hint;

    if (factorType(hint) === "phone") {
      setBusy(true, "login_mfa_sending_code");

      try {
        await sendPhoneCode(hint);
        startResendCountdown();
      } catch (error) {
        console.error("MFA SMS challenge could not start:", error);
        showToast(
          error?.code === "auth/too-many-requests"
            ? "login_mfa_too_many"
            : "login_mfa_send_error",
          "error",
        );
        selectedHint = null;
        renderMethodList();
        return;
      } finally {
        setBusy(false);
      }
    }

    showCodeForm(hint);
  }

  function startResendCountdown() {
    window.clearInterval(resendTimer);
    let remaining = RESEND_DELAY_SECONDS;
    elements.resend.disabled = true;

    const render = () => {
      if (remaining <= 0) {
        window.clearInterval(resendTimer);
        elements.resend.disabled = false;
        elements.resendLabel.textContent = text(
          "login_mfa_resend_now",
          "Send another code",
        );
        return;
      }

      elements.resendLabel.textContent = format(
        "login_mfa_resend_countdown",
        { seconds: remaining },
        `Send another code in ${remaining}s`,
      );
      remaining -= 1;
    };

    render();
    resendTimer = window.setInterval(render, 1000);
  }

  async function resendPhoneCode() {
    if (
      isBusy ||
      elements.resend.disabled ||
      factorType(selectedHint) !== "phone"
    ) {
      return;
    }

    setBusy(true, "login_mfa_sending_code");

    try {
      await sendPhoneCode(selectedHint);
      startResendCountdown();
      showToast("login_mfa_code_sent", "success");
    } catch (error) {
      console.error("MFA SMS code could not be resent:", error);
      showToast("login_mfa_send_error", "error");
    } finally {
      setBusy(false);
      showCodeForm(selectedHint);
    }
  }

  async function submitCode(event) {
    event.preventDefault();

    if (isBusy || !resolver || !selectedHint) {
      return;
    }

    const code = normalizeCode(elements.code.value);
    elements.code.value = code;

    if (code.length !== 6) {
      setError(text("login_mfa_code_required", "Enter the 6-digit code."));
      return;
    }

    setError();
    setBusy(true, "login_mfa_verifying");

    let result;

    try {
      let assertion;

      if (factorType(selectedHint) === "totp") {
        assertion = TotpMultiFactorGenerator.assertionForSignIn(
          selectedHint.uid,
          code,
        );
      } else {
        const credential = PhoneAuthProvider.credential(
          verificationId,
          code,
        );
        assertion = PhoneMultiFactorGenerator.assertion(credential);
      }

      result = await resolver.resolveSignIn(assertion);
    } catch (error) {
      console.error("MFA verification failed:", error);
      setBusy(false);
      showCodeForm(selectedHint);
      setError(
        error?.code === "auth/invalid-verification-code"
          ? text("login_mfa_code_invalid", "That code is not correct.")
          : error?.code === "auth/code-expired"
            ? text("login_mfa_code_expired", "That code has expired.")
            : text("login_mfa_verify_error", "The code could not be verified."),
      );
      return;
    }

    clearRuntime();
    showLoader(true);
    await onResolved(result);
  }

  async function start(error) {
    clearRuntime();

    try {
      resolver = getMultiFactorResolver(auth, error);
    } catch (resolverError) {
      console.error("MFA resolver could not be created:", resolverError);
      showToast("login_mfa_unavailable", "error");
      onCancelled();
      return;
    }

    showLoader(false);
    showView("mfa");

    elements.title.textContent = text(
      "login_mfa_title",
      "Complete your second step",
    );
    elements.description.textContent = text(
      "login_mfa_description",
      "Use one of your verification methods to finish signing in.",
    );

    const supportedHints = resolver.hints.filter(
      (hint) => factorType(hint) !== "unknown",
    );

    if (supportedHints.length === 1) {
      await selectFactor(supportedHints[0]);
      return;
    }

    renderMethodList();
  }

  function cancel() {
    if (isBusy) {
      return;
    }

    if (selectedHint && resolver?.hints?.length > 1) {
      elements.title.textContent = text(
        "login_mfa_title",
        "Complete your second step",
      );
      elements.description.textContent = text(
        "login_mfa_description",
        "Use one of your verification methods to finish signing in.",
      );
      renderMethodList();
      return;
    }

    clearRuntime();
    onCancelled();
  }

  elements.form?.addEventListener("submit", submitCode);
  elements.back?.addEventListener("click", cancel);
  elements.resend?.addEventListener("click", () => void resendPhoneCode());
  elements.code?.addEventListener("input", () => {
    elements.code.value = normalizeCode(elements.code.value);
  });

  return {
    start,
    cancel,
    destroy: clearRuntime,
  };
}
