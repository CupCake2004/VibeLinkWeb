import { auth } from "../login/firebase-config.js";
import {
  deleteUser,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import {
  closeCurrentSecuritySession,
} from "../security_alerts.bootstrap.js";
let signOutController = null;

async function handleSignOut(confirmButton) {
  if (confirmButton.disabled) {
    return;
  }

  const originalText = confirmButton.textContent;
  confirmButton.disabled = true;
  confirmButton.textContent =
    window.LanguageProvider?.getText?.("logout_progress") ||
    "Logging out...";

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
    confirmButton.disabled = false;
    confirmButton.textContent = originalText;
    window.alert(`Firebase Error: ${error.message}`);
  }
}

window.initSignOut = function initSignOut() {
  signOutController?.abort();
  signOutController = new AbortController();
  const root = document.querySelector(".sign-out-wrapper");
  const confirmButton = root?.querySelector("#confirm-logout-btn");

  confirmButton?.addEventListener(
    "click",
    (event) => {
      event.preventDefault();
      void handleSignOut(confirmButton);
    },
    { signal: signOutController.signal },
  );
};

window.destroySignOut = function destroySignOut() {
  signOutController?.abort();
  signOutController = null;
};
