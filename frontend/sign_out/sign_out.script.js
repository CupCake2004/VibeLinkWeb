import { auth } from "../login/firebase-config.js";
import {
  deleteUser,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import {
  closeCurrentSecuritySession,
} from "../security_alerts.bootstrap.js";

let signOutController = null;
let signOutToastTimer = null;
let activeSignOutRoot = null;

function getTranslation(key, fallback = key) {
  const translated = window.LanguageProvider?.getText?.(key);

  return translated && translated !== key ? translated : fallback;
}

function findSignOutRoot(containerId) {
  const container = containerId
    ? document.getElementById(containerId)
    : null;

  if (container?.matches?.(".sign-out")) {
    return container;
  }

  return (
    container?.querySelector?.(".sign-out") ||
    document.querySelector(".sign-out")
  );
}

function translateSignOut(root) {
  window.LanguageProvider?.translatePage?.();

  root
    ?.querySelectorAll("[data-i18n-aria-label]")
    .forEach((element) => {
      const key = element.dataset.i18nAriaLabel;
      element.setAttribute("aria-label", getTranslation(key, key));
    });
}

function hideSignOutToast() {
  window.clearTimeout(signOutToastTimer);
  signOutToastTimer = null;

  const toast = document.getElementById("sign-out-toast");

  if (toast) {
    toast.hidden = true;
  }
}

function showSignOutError(error) {
  const toast = document.getElementById("sign-out-toast");
  const message = document.getElementById("sign-out-toast-message");

  if (!toast || !message) {
    return;
  }

  message.textContent =
    error?.message ||
    getTranslation(
      "sign_out_error_default",
      "The current session could not be closed. Please try again.",
    );

  toast.hidden = false;
  window.clearTimeout(signOutToastTimer);
  signOutToastTimer = window.setTimeout(hideSignOutToast, 5000);
}

function setSignOutBusy(root, busy) {
  root?.setAttribute("aria-busy", String(busy));

  root
    ?.querySelectorAll(
      "[data-sign-out-back], [data-sign-out-cancel], #confirm-logout-btn",
    )
    .forEach((button) => {
      button.disabled = busy;
    });

  const confirmButton = root?.querySelector("#confirm-logout-btn");

  if (!confirmButton) {
    return;
  }

  const icon = document.createElement("i");
  const text = document.createElement("span");

  icon.className = busy
    ? "fa-solid fa-spinner fa-spin"
    : "fa-solid fa-right-from-bracket";
  icon.setAttribute("aria-hidden", "true");
  text.textContent = busy
    ? getTranslation("logout_progress", "Logging out...")
    : getTranslation("btn_logout", "Log Out");

  confirmButton.replaceChildren(icon, text);
}

function goBackToSettings() {
  window.goBackToSettingsMenu?.();
}

async function handleSignOut(root) {
  const confirmButton = root?.querySelector("#confirm-logout-btn");

  if (!confirmButton || confirmButton.disabled) {
    return;
  }

  hideSignOutToast();
  setSignOutBusy(root, true);

  try {
    const currentUser = auth.currentUser;

    if (currentUser) {
      if (currentUser.isAnonymous) {
        await deleteUser(currentUser);
      } else {
        await closeCurrentSecuritySession(currentUser);
        await signOut(auth);
      }
    }

    document.documentElement.style = "";
    document.body.className = "";
    window.location.href = "../login/index.html";
  } catch (error) {
    console.error("Logout error:", error);
    setSignOutBusy(root, false);
    showSignOutError(error);
  }
}

export function initSignOut(containerId) {
  const root = findSignOutRoot(containerId);

  if (!root) {
    console.warn("Sign Out root was not found.");
    return;
  }

  signOutController?.abort();
  signOutController = new AbortController();
  activeSignOutRoot = root;

  const { signal } = signOutController;

  root.dataset.ready = "true";
  setSignOutBusy(root, false);
  translateSignOut(root);

  root.addEventListener(
    "click",
    (event) => {
      if (
        event.target.closest(
          "[data-sign-out-back], [data-sign-out-cancel]",
        )
      ) {
        goBackToSettings();
        return;
      }

      if (event.target.closest("#confirm-logout-btn")) {
        void handleSignOut(root);
      }
    },
    { signal },
  );

  window.addEventListener(
    "vibelink:language-changed",
    () => {
      translateSignOut(root);
      setSignOutBusy(root, root.getAttribute("aria-busy") === "true");
    },
    { signal },
  );
}

export function destroySignOut() {
  signOutController?.abort();
  signOutController = null;
  hideSignOutToast();
  activeSignOutRoot?.removeAttribute("data-ready");
  activeSignOutRoot = null;
}

window.initSignOut = initSignOut;
window.destroySignOut = destroySignOut;
