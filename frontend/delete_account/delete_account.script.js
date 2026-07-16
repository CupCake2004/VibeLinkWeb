import { auth, db } from "../login/firebase-config.js";
import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

const DELETE_CONFIRMATION = "DELETE";

let authUnsubscribe = null;
let requestUnsubscribe = null;
let currentUser = null;
let requestData = null;
let isSaving = false;

const elements = {
  pageError: document.getElementById("delete-account-error"),
  success: document.getElementById("delete-account-success"),
  activeRequest: document.getElementById("delete-account-active-request"),
  form: document.getElementById("delete-account-form"),
  acknowledgement: document.getElementById("delete-account-acknowledgement"),
  typedConfirmation: document.getElementById("delete-account-typed-confirmation"),
  formError: document.getElementById("delete-account-form-error"),
  submit: document.getElementById("delete-account-submit"),
  exportButton: document.getElementById("delete-account-export-button")
};

function showPageError(message) {
  elements.pageError.textContent = message;
  elements.pageError.hidden = false;
}

function clearPageError() {
  elements.pageError.textContent = "";
  elements.pageError.hidden = true;
}

function showSuccess(message) {
  elements.success.textContent = message;
  elements.success.hidden = false;
}

function clearSuccess() {
  elements.success.textContent = "";
  elements.success.hidden = true;
}

function showFormError(message) {
  elements.formError.textContent = message;
  elements.formError.hidden = false;
}

function clearFormError() {
  elements.formError.textContent = "";
  elements.formError.hidden = true;
}

function getFirebaseErrorMessage(error, fallback) {
  switch (error?.code) {
    case "permission-denied":
      return "Firebase blocked this action. Add the account_deletion_requests Firestore rule for the signed-in user.";
    case "unauthenticated":
      return "Your session has expired. Sign in again and retry the request.";
    case "failed-precondition":
      return "Firestore is not ready for this project. Confirm that the Firestore database has been created.";
    case "unavailable":
      return "Firebase is temporarily unavailable. Check your connection and try again.";
    default:
      return fallback;
  }
}

function isActiveDeletionRequest(request) {
  return request?.status === "pending_confirmation" || request?.status === "scheduled";
}

function getValidationError() {
  if (!elements.acknowledgement.checked) {
    return "Confirm that you understand the deletion process before continuing.";
  }

  if (elements.typedConfirmation.value.trim() !== DELETE_CONFIRMATION) {
    return `Type ${DELETE_CONFIRMATION} exactly to continue.`;
  }

  return "";
}

function updateSubmitState() {
  const isValid = !getValidationError();
  elements.submit.disabled = !currentUser || !isValid || isSaving || isActiveDeletionRequest(requestData);
}

function resetForm() {
  elements.form.reset();
  clearFormError();
  updateSubmitState();
}

function getRequestDescription(request) {
  if (request.status === "scheduled") {
    return "Your deletion is scheduled. You can still cancel it during the cancellation period.";
  }

  return "Your request was received and is waiting for the final verification step.";
}

function renderActiveRequest() {
  if (!isActiveDeletionRequest(requestData)) {
    elements.activeRequest.hidden = true;
    elements.form.hidden = false;
    return;
  }

  elements.form.hidden = true;
  elements.activeRequest.hidden = false;
  elements.activeRequest.innerHTML = `
    <span class="account-deletion__request-state-icon" aria-hidden="true">
      <i class="fa-solid fa-clock"></i>
    </span>
    <div class="account-deletion__active-request-copy">
      <strong>Deletion request in progress</strong>
      <p>${getRequestDescription(requestData)}</p>
    </div>
    <button id="delete-account-cancel-request" class="account-deletion__cancel-button" type="button">
      Cancel request
    </button>
  `;

  document
    .getElementById("delete-account-cancel-request")
    .addEventListener("click", cancelDeletionRequest);
}

function listenForRequest(userId) {
  requestUnsubscribe?.();

  requestUnsubscribe = onSnapshot(
    doc(db, "account_deletion_requests", userId),
    (snapshot) => {
      requestData = snapshot.exists() ? snapshot.data() : null;
      renderActiveRequest();
      updateSubmitState();
    },
    (error) => {
      console.error("Could not load the deletion request:", error);
      showPageError(
        getFirebaseErrorMessage(
          error,
          "We could not load your deletion request status. Please try again."
        )
      );
    }
  );
}

async function submitDeletionRequest(event) {
  event.preventDefault();
  clearFormError();

  const validationError = getValidationError();

  if (validationError) {
    showFormError(validationError);
    updateSubmitState();
    return;
  }

  if (!currentUser || isSaving) {
    return;
  }

  isSaving = true;
  elements.submit.disabled = true;
  elements.submit.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i><span>Saving...</span>';

  try {
    await setDoc(
      doc(db, "account_deletion_requests", currentUser.uid),
      {
        uid: currentUser.uid,
        status: "pending_confirmation",
        requestedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        cancellationDeadlineDays: 30,
        requiresReauthentication: true,
        schemaVersion: 1
      },
      { merge: true }
    );

    resetForm();
    showSuccess("Your deletion request was saved.");
  } catch (error) {
    console.error("Could not save the deletion request:", error);
    showFormError(
      getFirebaseErrorMessage(
        error,
        "Your request could not be saved. Please try again."
      )
    );
  } finally {
    isSaving = false;
    elements.submit.innerHTML = '<i class="fa-solid fa-trash-can" aria-hidden="true"></i><span>Request account deletion</span>';
    updateSubmitState();
  }
}

async function cancelDeletionRequest() {
  if (!currentUser || !isActiveDeletionRequest(requestData)) {
    return;
  }

  const cancelButton = document.getElementById("delete-account-cancel-request");

  if (cancelButton) {
    cancelButton.disabled = true;
    cancelButton.textContent = "Cancelling...";
  }

  try {
    await setDoc(
      doc(db, "account_deletion_requests", currentUser.uid),
      {
        status: "cancelled",
        cancelledAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );

    resetForm();
    showSuccess("Your deletion request was cancelled.");
  } catch (error) {
    console.error("Could not cancel the deletion request:", error);
    showPageError(
      getFirebaseErrorMessage(
        error,
        "We could not cancel the deletion request. Please try again."
      )
    );

    if (cancelButton) {
      cancelButton.disabled = false;
      cancelButton.textContent = "Cancel request";
    }
  }
}

function openDataExport() {
  if (typeof window.switchTab === "function") {
    window.switchTab(null, "download_data");
    return;
  }

  window.location.hash = "download_data";
}

function bindEvents() {
  elements.acknowledgement.addEventListener("change", updateSubmitState);
  elements.typedConfirmation.addEventListener("input", updateSubmitState);
  elements.form.addEventListener("submit", submitDeletionRequest);
  elements.exportButton.addEventListener("click", openDataExport);
}

function initDeleteAccount() {
  if (authUnsubscribe) {
    return;
  }

  bindEvents();
  updateSubmitState();

  authUnsubscribe = onAuthStateChanged(auth, (user) => {
    currentUser = user;
    clearPageError();
    clearSuccess();

    if (!user) {
      requestUnsubscribe?.();
      requestUnsubscribe = null;
      requestData = null;
      showPageError("Sign in to manage an account deletion request.");
      updateSubmitState();
      return;
    }

    listenForRequest(user.uid);
  });
}

window.initDeleteAccount = initDeleteAccount;

initDeleteAccount();
