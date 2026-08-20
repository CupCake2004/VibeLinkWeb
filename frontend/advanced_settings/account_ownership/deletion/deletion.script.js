import { auth, db } from '../../../login/firebase-config.js';

import {
  deleteField,
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  Timestamp
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

import {
  EmailAuthProvider,
  getIdToken,
  onAuthStateChanged,
  reauthenticateWithCredential
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';


const DELETE_CONFIRMATION = 'DELETE';
const DEFAULT_CANCELLATION_WINDOW_DAYS = 30;

const AUTH_FALLBACK_DELAY = 5000;
const TOAST_DURATION = 4500;

const CANCELLABLE_STATUSES = new Set([
  'pending_confirmation',
  'scheduled'
]);

const VISIBLE_REQUEST_STATUSES = new Set([
  'pending_confirmation',
  'scheduled',
  'processing',
  'completed'
]);


let currentUser = null;
let requestData = null;
let isSaving = false;

let deleteAccountInitToken = 0;

let deleteAccountEventController = null;
let deleteAccountAuthUnsubscribe = null;
let deleteAccountRequestUnsubscribe = null;

let deleteAccountAuthFallbackTimer = null;
let deleteAccountToastTimer = null;


function getRoot() {
  return document.querySelector(
    '.account-deletion'
  );
}


function getElement(id) {
  return document.getElementById(id);
}


function translate(
  key,
  replacements = {}
) {
  const translated =
    window.LanguageProvider?.getText?.(
      key
    );

  let value =
    translated &&
    translated !== key
      ? translated
      : key;

  Object.entries(replacements)
    .forEach(
      ([name, replacement]) => {
        value = String(value)
          .replace(
            `{${name}}`,
            String(replacement)
          );
      }
    );

  return String(value);
}


function applyTranslations() {
  window.LanguageProvider
    ?.translatePage?.();

  document
    .querySelectorAll(
      '[data-i18n-aria-label]'
    )
    .forEach((element) => {
      const key =
        element.dataset
          .i18nAriaLabel;

      if (!key) {
        return;
      }

      element.setAttribute(
        'aria-label',
        translate(key)
      );
    });
}


function getCurrentLanguage() {
  const language =
    window.LanguageProvider
      ?.currentLang ||
    window.LanguageProvider
      ?.currentLanguage ||
    localStorage.getItem(
      'appLang'
    ) ||
    localStorage.getItem(
      'language'
    ) ||
    document.documentElement.lang ||
    'en';

  return String(language)
    .toLowerCase()
    .split('-')[0];
}


function getLocale() {
  return getCurrentLanguage() === 'ro'
    ? 'ro-RO'
    : 'en-US';
}


function parseDate(value) {
  if (!value) {
    return null;
  }

  if (
    typeof value?.toDate ===
    'function'
  ) {
    return value.toDate();
  }

  if (
    typeof value?.toMillis ===
    'function'
  ) {
    return new Date(
      value.toMillis()
    );
  }

  const date =
    value instanceof Date
      ? value
      : new Date(value);

  return Number.isNaN(
    date.getTime()
  )
    ? null
    : date;
}


function formatDate(value) {
  const date = parseDate(value);

  if (!date) {
    return '—';
  }

  return date.toLocaleString(
    getLocale(),
    {
      dateStyle: 'medium',
      timeStyle: 'short'
    }
  );
}


function getCancellationWindowDays(
  request = requestData
) {
  const value = Number(
    request?.cancellationWindowDays
  );

  if (
    Number.isInteger(value) &&
    value > 0 &&
    value <= 365
  ) {
    return value;
  }

  return DEFAULT_CANCELLATION_WINDOW_DAYS;
}


function createCancellationDeadline(
  days
) {
  const milliseconds =
    days *
    24 *
    60 *
    60 *
    1000;

  return new Date(
    Date.now() +
    milliseconds
  );
}


function getCancellationDeadline(
  request
) {
  const storedDeadline =
    parseDate(
      request
        ?.cancellationDeadlineAt
    );

  if (storedDeadline) {
    return storedDeadline;
  }

  const requestedAt =
    parseDate(
      request?.requestedAt
    ) ||
    parseDate(
      request?.requestedAtClient
    );

  if (!requestedAt) {
    return null;
  }

  const deadline =
    new Date(requestedAt);

  deadline.setDate(
    deadline.getDate() +
    getCancellationWindowDays(
      request
    )
  );

  return deadline;
}


function isCancellationWindowOpen(
  request
) {
  if (
    !CANCELLABLE_STATUSES.has(
      request?.status
    )
  ) {
    return false;
  }

  const deadline =
    getCancellationDeadline(
      request
    );

  if (!deadline) {
    return true;
  }

  return deadline.getTime() >
    Date.now();
}


function isRequestVisible(request) {
  return VISIBLE_REQUEST_STATUSES
    .has(request?.status);
}


function generateRequestId() {
  if (
    typeof crypto !==
      'undefined' &&
    typeof crypto.randomUUID ===
      'function'
  ) {
    return crypto.randomUUID();
  }

  return [
    'delete',
    Date.now(),
    Math.random()
      .toString(36)
      .slice(2, 10)
  ].join('-');
}


/* =========================================================
   PAGE FEEDBACK
   ========================================================= */

function createFeedbackContent(
  iconClass,
  message
) {
  const fragment =
    document
      .createDocumentFragment();

  const icon =
    document.createElement('i');

  icon.className = iconClass;

  icon.setAttribute(
    'aria-hidden',
    'true'
  );

  const text =
    document.createElement('span');

  text.textContent = message;

  fragment.append(
    icon,
    text
  );

  return fragment;
}


function showPageError(message) {
  const element =
    getElement(
      'delete-account-error'
    );

  if (!element) {
    return;
  }

  element.replaceChildren(
    createFeedbackContent(
      'fa-solid fa-triangle-exclamation',
      message
    )
  );

  element.hidden = false;
}


function clearPageError() {
  const element =
    getElement(
      'delete-account-error'
    );

  if (!element) {
    return;
  }

  element.replaceChildren();
  element.hidden = true;
}


function clearLegacySuccess() {
  const element =
    getElement(
      'delete-account-success'
    );

  if (!element) {
    return;
  }

  element.replaceChildren();
  element.hidden = true;
}


function showFormError(message) {
  const element =
    getElement(
      'delete-account-form-error'
    );

  if (!element) {
    return;
  }

  element.textContent = message;
  element.hidden = false;
}


function clearFormError() {
  const element =
    getElement(
      'delete-account-form-error'
    );

  if (!element) {
    return;
  }

  element.textContent = '';
  element.hidden = true;
}


/* =========================================================
   TOAST
   ========================================================= */

function ensureToast() {
  let toast =
    document.getElementById(
      'account-deletion-toast'
    );

  if (toast) {
    return toast;
  }

  toast =
    document.createElement('div');

  toast.id =
    'account-deletion-toast';

  toast.className =
    'account-deletion-toast';

  toast.setAttribute(
    'role',
    'status'
  );

  toast.setAttribute(
    'aria-live',
    'polite'
  );

  toast.setAttribute(
    'aria-atomic',
    'true'
  );

  toast.innerHTML = `
    <span
      class="account-deletion-toast__icon"
      aria-hidden="true"
    >
      <i class="fa-solid fa-circle-check"></i>
    </span>

    <span class="account-deletion-toast__copy">
      <strong></strong>
      <span></span>
    </span>

    <button
      class="account-deletion-toast__close"
      type="button"
    >
      <i
        class="fa-solid fa-xmark"
        aria-hidden="true"
      ></i>
    </button>
  `;

  toast
    .querySelector(
      '.account-deletion-toast__close'
    )
    ?.addEventListener(
      'click',
      hideToast
    );

  document.body.appendChild(toast);

  return toast;
}


function hideToast() {
  clearTimeout(
    deleteAccountToastTimer
  );

  deleteAccountToastTimer =
    null;

  document
    .getElementById(
      'account-deletion-toast'
    )
    ?.classList.remove(
      'is-visible'
    );
}


function showToast(
  type,
  titleKey,
  messageKey
) {
  const toast =
    ensureToast();

  const icon =
    toast.querySelector(
      '.account-deletion-toast__icon i'
    );

  const title =
    toast.querySelector(
      '.account-deletion-toast__copy strong'
    );

  const message =
    toast.querySelector(
      '.account-deletion-toast__copy span'
    );

  const closeButton =
    toast.querySelector(
      '.account-deletion-toast__close'
    );

  toast.dataset.type = type;

  if (icon) {
    icon.className =
      type === 'error'
        ? 'fa-solid fa-circle-exclamation'
        : 'fa-solid fa-circle-check';
  }

  if (title) {
    title.textContent =
      translate(titleKey);
  }

  if (message) {
    message.textContent =
      translate(messageKey);
  }

  closeButton?.setAttribute(
    'aria-label',
    translate('common_close')
  );

  clearTimeout(
    deleteAccountToastTimer
  );

  toast.classList.remove(
    'is-visible'
  );

  window.requestAnimationFrame(
    () => {
      window.requestAnimationFrame(
        () => {
          toast.classList.add(
            'is-visible'
          );
        }
      );
    }
  );

  deleteAccountToastTimer =
    window.setTimeout(
      hideToast,
      TOAST_DURATION
    );
}


/* =========================================================
   ERROR MESSAGES
   ========================================================= */

function getFirebaseErrorMessage(
  error,
  fallbackKey
) {
  const translationKeys = {
    'permission-denied':
      'delete_account_error_permission',

    unauthenticated:
      'delete_account_error_session',

    'failed-precondition':
      'delete_account_error_firestore',

    unavailable:
      'delete_account_error_unavailable',

    'delete/active-request':
      'delete_account_error_already_active',

    'delete/no-active-request':
      'delete_account_error_not_active',

    'delete/window-closed':
      'delete_account_error_window_closed',

    'auth/wrong-password':
      'delete_account_error_password_invalid',

    'auth/invalid-credential':
      'delete_account_error_password_invalid',

    'auth/invalid-login-credentials':
      'delete_account_error_password_invalid',

    'auth/too-many-requests':
      'delete_account_error_too_many_attempts'
  };

  return translate(
    translationKeys[error?.code] ||
    fallbackKey
  );
}


/* =========================================================
   VALIDATION
   ========================================================= */

function getValidationError() {
  const acknowledgement =
    getElement(
      'delete-account-acknowledgement'
    );

  const typedConfirmation =
    getElement(
      'delete-account-typed-confirmation'
    );

  const currentPassword =
    getElement(
      'delete-account-current-password'
    );

  if (
    !acknowledgement?.checked
  ) {
    return translate(
      'delete_account_error_acknowledgement'
    );
  }

  if (
    !currentPassword
      ?.value
      .trim()
  ) {
    return translate(
      'delete_account_error_password_required'
    );
  }

  if (
    typedConfirmation
      ?.value
      .trim()
      .toUpperCase() !==
    DELETE_CONFIRMATION
  ) {
    return translate(
      'delete_account_error_confirmation',
      {
        confirmation:
          DELETE_CONFIRMATION
      }
    );
  }

  return '';
}


function updateSubmitState() {
  const submit =
    getElement(
      'delete-account-submit'
    );

  if (!submit) {
    return;
  }

  const formIsValid =
    !getValidationError();

  submit.disabled =
    !currentUser ||
    currentUser.isAnonymous ||
    !formIsValid ||
    isSaving ||
    isRequestVisible(requestData);
}


function setFormDisabled(disabled) {
  const acknowledgement =
    getElement(
      'delete-account-acknowledgement'
    );

  const typedConfirmation =
    getElement(
      'delete-account-typed-confirmation'
    );

  const currentPassword =
    getElement(
      'delete-account-current-password'
    );

  if (acknowledgement) {
    acknowledgement.disabled =
      disabled;
  }

  if (typedConfirmation) {
    typedConfirmation.disabled =
      disabled;
  }

  if (currentPassword) {
    currentPassword.disabled =
      disabled;
  }

  updateSubmitState();
}


function resetForm() {
  getElement(
    'delete-account-form'
  )?.reset();

  clearFormError();
  updateSubmitState();
}


function setSubmitLoading(loading) {
  const submit =
    getElement(
      'delete-account-submit'
    );

  if (!submit) {
    return;
  }

  submit.replaceChildren();

  const icon =
    document.createElement('i');

  icon.setAttribute(
    'aria-hidden',
    'true'
  );

  const text =
    document.createElement('span');

  if (loading) {
    icon.className =
      'fa-solid fa-spinner fa-spin';

    text.textContent =
      translate(
        'delete_account_saving'
      );
  } else {
    icon.className =
      'fa-solid fa-trash-can';

    text.textContent =
      translate(
        'delete_account_submit'
      );
  }

  submit.append(
    icon,
    text
  );
}


/* =========================================================
   JOURNEY AND WINDOW
   ========================================================= */

function renderWindowCopy() {
  const days =
    getCancellationWindowDays();

  const windowContainer =
    document.querySelector(
      '.account-deletion__window'
    );

  const windowText =
    windowContainer
      ?.querySelector('span');

  const stepDescription =
    document.querySelector(
      '[data-delete-step="window"] div span'
    );

  if (windowText) {
    windowText.textContent =
      translate(
        'delete_account_window_dynamic',
        {
          days
        }
      );
  }

  if (windowContainer) {
    windowContainer.setAttribute(
      'aria-label',
      translate(
        'delete_account_window_aria_dynamic',
        {
          days
        }
      )
    );
  }

  if (stepDescription) {
    stepDescription.textContent =
      translate(
        'delete_account_step_window_description_dynamic',
        {
          days
        }
      );
  }
}


function getCurrentJourneyStep() {
  if (!requestData) {
    return 'request';
  }

  if (
    requestData.status ===
      'processing' ||
    requestData.status ===
      'completed'
  ) {
    return 'removal';
  }

  if (
    CANCELLABLE_STATUSES.has(
      requestData.status
    )
  ) {
    return isCancellationWindowOpen(
      requestData
    )
      ? 'window'
      : 'removal';
  }

  return 'request';
}


function updateJourneyState() {
  document
    .querySelectorAll(
      '[data-delete-step]'
    )
    .forEach((step) => {
      step.classList.remove(
        'account-deletion__step--current'
      );
    });

  const activeStep =
    getCurrentJourneyStep();

  document
    .querySelector(
      `[data-delete-step="${activeStep}"]`
    )
    ?.classList.add(
      'account-deletion__step--current'
    );

  renderWindowCopy();
}


/* =========================================================
   ACTIVE REQUEST
   ========================================================= */

function getRequestTitleKey(
  request
) {
  if (
    request?.status ===
    'processing'
  ) {
    return 'delete_account_request_processing_title';
  }

  if (
    request?.status ===
    'completed'
  ) {
    return 'delete_account_request_completed_title';
  }

  return 'delete_account_request_active_title';
}


function getRequestIconClass(
  request
) {
  if (
    request?.status ===
    'processing'
  ) {
    return 'fa-solid fa-gears';
  }

  if (
    request?.status ===
    'completed'
  ) {
    return 'fa-solid fa-circle-check';
  }

  if (
    request?.status ===
    'scheduled'
  ) {
    return 'fa-solid fa-calendar-check';
  }

  return 'fa-solid fa-clock';
}


function getRequestDescription(
  request
) {
  if (
    request?.status ===
    'processing'
  ) {
    return translate(
      'delete_account_request_processing'
    );
  }

  if (
    request?.status ===
    'completed'
  ) {
    return translate(
      'delete_account_request_completed'
    );
  }

  if (
    !isCancellationWindowOpen(
      request
    )
  ) {
    return translate(
      'delete_account_request_window_closed'
    );
  }

  const deadline =
    getCancellationDeadline(
      request
    );

  const statusKey =
    request?.status ===
      'scheduled'
      ? 'delete_account_request_scheduled'
      : 'delete_account_request_pending';

  const description =
    translate(statusKey);

  if (!deadline) {
    return description;
  }

  return [
    description,

    translate(
      'delete_account_request_deadline',
      {
        date:
          formatDate(deadline)
      }
    )
  ].join(' ');
}


function renderActiveRequest() {
  const container =
    getElement(
      'delete-account-active-request'
    );

  const form =
    getElement(
      'delete-account-form'
    );

  if (
    !container ||
    !form
  ) {
    return;
  }

  updateJourneyState();

  if (
    !isRequestVisible(
      requestData
    )
  ) {
    container.hidden = true;
    container.replaceChildren();

    form.hidden = false;

    updateSubmitState();
    return;
  }

  form.hidden = true;
  container.hidden = false;

  container.replaceChildren();

  const iconWrapper =
    document.createElement('span');

  iconWrapper.className =
    'account-deletion__request-state-icon';

  iconWrapper.setAttribute(
    'aria-hidden',
    'true'
  );

  const icon =
    document.createElement('i');

  icon.className =
    getRequestIconClass(
      requestData
    );

  iconWrapper.appendChild(icon);

  const copyWrapper =
    document.createElement('div');

  copyWrapper.className =
    'account-deletion__active-request-copy';

  const title =
    document.createElement('strong');

  title.textContent =
    translate(
      getRequestTitleKey(
        requestData
      )
    );

  const description =
    document.createElement('p');

  description.textContent =
    getRequestDescription(
      requestData
    );

  copyWrapper.append(
    title,
    description
  );

  container.append(
    iconWrapper,
    copyWrapper
  );

  if (
    isCancellationWindowOpen(
      requestData
    )
  ) {
    const cancelButton =
      document.createElement(
        'button'
      );

    cancelButton.id =
      'delete-account-cancel-request';

    cancelButton.className =
      'account-deletion__cancel-button';

    cancelButton.type =
      'button';

    const cancelIcon =
      document.createElement('i');

    cancelIcon.className =
      'fa-solid fa-arrow-rotate-left';

    cancelIcon.setAttribute(
      'aria-hidden',
      'true'
    );

    const cancelText =
      document.createElement('span');

    cancelText.textContent =
      translate(
        'delete_account_cancel_button'
      );

    cancelButton.append(
      cancelIcon,
      cancelText
    );

    cancelButton.addEventListener(
      'click',
      () => {
        void cancelDeletionRequest();
      },
      {
        signal:
          deleteAccountEventController
            ?.signal
      }
    );

    container.appendChild(
      cancelButton
    );
  }

  updateSubmitState();
}


/* =========================================================
   FIRESTORE LISTENER
   ========================================================= */

function listenForRequest(
  userId,
  token
) {
  deleteAccountRequestUnsubscribe
    ?.();

  deleteAccountRequestUnsubscribe =
    onSnapshot(
      doc(
        db,
        'account_deletion_requests',
        userId
      ),

      (snapshot) => {
        if (
          token !==
            deleteAccountInitToken ||
          currentUser?.uid !==
            userId
        ) {
          return;
        }

        requestData =
          snapshot.exists()
            ? snapshot.data()
            : null;

        clearPageError();

        renderActiveRequest();
        updateSubmitState();
      },

      (error) => {
        if (
          token !==
          deleteAccountInitToken
        ) {
          return;
        }

        console.error(
          'Could not load deletion request:',
          error
        );

        showPageError(
          getFirebaseErrorMessage(
            error,
            'delete_account_error_load'
          )
        );
      }
    );
}


/* =========================================================
   SUBMIT REQUEST
   ========================================================= */

async function submitDeletionRequest(
  event
) {
  event.preventDefault();

  clearFormError();
  clearLegacySuccess();

  const validationError =
    getValidationError();

  if (validationError) {
    showFormError(
      validationError
    );

    updateSubmitState();
    return;
  }

  if (
    !currentUser ||
    currentUser.isAnonymous ||
    isSaving
  ) {
    return;
  }

  const userAtStart =
    currentUser;

  const cancellationWindowDays =
    DEFAULT_CANCELLATION_WINDOW_DAYS;

  const requestedAtClient =
    new Date();

  const cancellationDeadline =
    createCancellationDeadline(
      cancellationWindowDays
    );

  const requestReference =
    doc(
      db,
      'account_deletion_requests',
      userAtStart.uid
    );

  isSaving = true;

  setSubmitLoading(true);
  updateSubmitState();

  try {
    const currentPassword =
      getElement(
        'delete-account-current-password'
      )
        ?.value || '';

    if (!userAtStart.email) {
      const error = new Error(
        'A password-based account is required.'
      );

      error.code =
        'auth/invalid-credential';

      throw error;
    }

    const credential =
      EmailAuthProvider.credential(
        userAtStart.email,
        currentPassword
      );

    await reauthenticateWithCredential(
      userAtStart,
      credential
    );

    await getIdToken(
      userAtStart,
      true
    );

    await runTransaction(
      db,
      async (transaction) => {
        const snapshot =
          await transaction.get(
            requestReference
          );

        const existingRequest =
          snapshot.exists()
            ? snapshot.data()
            : null;

        if (
          isRequestVisible(
            existingRequest
          )
        ) {
          const error =
            new Error(
              'An active deletion request already exists.'
            );

          error.code =
            'delete/active-request';

          throw error;
        }

        transaction.set(
          requestReference,
          {
            requestId:
              generateRequestId(),

            uid:
              userAtStart.uid,

            email:
              userAtStart.email ||
              null,

            status:
              'pending_confirmation',

            source:
              'web',

            requestedAt:
              serverTimestamp(),

            requestedAtClient:
              requestedAtClient
                .toISOString(),

            cancellationDeadlineAt:
              Timestamp.fromDate(
                cancellationDeadline
              ),

            cancellationWindowDays,

            requiresReauthentication:
              true,

            schemaVersion:
              2,

            updatedAt:
              serverTimestamp(),

            updatedAtClient:
              requestedAtClient
                .toISOString(),

            cancelledAt:
              deleteField(),

            cancelledAtClient:
              deleteField(),

            scheduledAt:
              deleteField(),

            processingAt:
              deleteField(),

            completedAt:
              deleteField(),

            failureReason:
              deleteField()
          },
          {
            merge: true
          }
        );
      }
    );

    resetForm();

    showToast(
      'success',
      'delete_account_toast_saved_title',
      'delete_account_request_saved'
    );
  } catch (error) {
    console.error(
      'Could not save deletion request:',
      error
    );

    const message =
      getFirebaseErrorMessage(
        error,
        'delete_account_error_save'
      );

    showFormError(message);

    showToast(
      'error',
      'delete_account_toast_error_title',
      'delete_account_error_save'
    );
  } finally {
    isSaving = false;

    setSubmitLoading(false);
    updateSubmitState();
  }
}


/* =========================================================
   CANCEL REQUEST
   ========================================================= */

async function cancelDeletionRequest() {
  if (
    !currentUser ||
    currentUser.isAnonymous ||
    isSaving ||
    !CANCELLABLE_STATUSES.has(
      requestData?.status
    )
  ) {
    return;
  }

  if (
    !isCancellationWindowOpen(
      requestData
    )
  ) {
    showToast(
      'error',
      'delete_account_toast_error_title',
      'delete_account_error_window_closed'
    );

    renderActiveRequest();
    return;
  }

  const cancelButton =
    getElement(
      'delete-account-cancel-request'
    );

  const userAtStart =
    currentUser;

  isSaving = true;

  if (cancelButton) {
    cancelButton.disabled = true;

    cancelButton.replaceChildren();

    const icon =
      document.createElement('i');

    icon.className =
      'fa-solid fa-spinner fa-spin';

    icon.setAttribute(
      'aria-hidden',
      'true'
    );

    const text =
      document.createElement('span');

    text.textContent =
      translate(
        'delete_account_cancelling'
      );

    cancelButton.append(
      icon,
      text
    );
  }

  try {
    const requestReference =
      doc(
        db,
        'account_deletion_requests',
        userAtStart.uid
      );

    await runTransaction(
      db,
      async (transaction) => {
        const snapshot =
          await transaction.get(
            requestReference
          );

        const existingRequest =
          snapshot.exists()
            ? snapshot.data()
            : null;

        if (
          !CANCELLABLE_STATUSES.has(
            existingRequest?.status
          )
        ) {
          const error =
            new Error(
              'No active cancellable request exists.'
            );

          error.code =
            'delete/no-active-request';

          throw error;
        }

        if (
          !isCancellationWindowOpen(
            existingRequest
          )
        ) {
          const error =
            new Error(
              'The cancellation window is closed.'
            );

          error.code =
            'delete/window-closed';

          throw error;
        }

        const cancelledAtClient =
          new Date().toISOString();

        transaction.set(
          requestReference,
          {
            status:
              'cancelled',

            cancelledAt:
              serverTimestamp(),

            cancelledAtClient,

            updatedAt:
              serverTimestamp(),

            updatedAtClient:
              cancelledAtClient
          },
          {
            merge: true
          }
        );
      }
    );

    resetForm();

    showToast(
      'success',
      'delete_account_toast_cancelled_title',
      'delete_account_request_cancelled'
    );
  } catch (error) {
    console.error(
      'Could not cancel deletion request:',
      error
    );

    const message =
      getFirebaseErrorMessage(
        error,
        'delete_account_error_cancel'
      );

    showPageError(message);

    showToast(
      'error',
      'delete_account_toast_error_title',
      error?.code ===
        'delete/window-closed'
        ? 'delete_account_error_window_closed'
        : 'delete_account_error_cancel'
    );

    renderActiveRequest();
  } finally {
    isSaving = false;

    updateSubmitState();
  }
}


/* =========================================================
   DATA EXPORT
   ========================================================= */

function openDataExport() {
  if (
    typeof window.switchTab ===
      'function'
  ) {
    window.switchTab(
      null,
      'download_data'
    );

    void window.loadContent?.(
      'download_data'
    );

    return;
  }

  if (
    typeof window
      .loadSettingsModule ===
    'function'
  ) {
    window.loadSettingsModule(
      'download_data'
    );

    return;
  }

  window.location.hash =
    'download_data';
}


/* =========================================================
   LANGUAGE
   ========================================================= */

function refreshLanguage() {
  applyTranslations();

  renderWindowCopy();
  renderActiveRequest();

  setSubmitLoading(
    isSaving
  );
}


/* =========================================================
   EVENTS
   ========================================================= */

function bindEvents() {
  deleteAccountEventController
    ?.abort();

  deleteAccountEventController =
    new AbortController();

  const { signal } =
    deleteAccountEventController;

  getElement(
    'delete-account-acknowledgement'
  )?.addEventListener(
    'change',
    () => {
      clearFormError();
      updateSubmitState();
    },
    {
      signal
    }
  );

  getElement(
    'delete-account-current-password'
  )?.addEventListener(
    'input',
    () => {
      clearFormError();
      updateSubmitState();
    },
    {
      signal
    }
  );

  getElement(
    'delete-account-typed-confirmation'
  )?.addEventListener(
    'input',
    (event) => {
      event.target.value =
        event.target.value
          .toUpperCase()
          .replace(
            /[^A-Z]/g,
            ''
          )
          .slice(
            0,
            DELETE_CONFIRMATION.length
          );

      clearFormError();
      updateSubmitState();
    },
    {
      signal
    }
  );

  getElement(
    'delete-account-form'
  )?.addEventListener(
    'submit',
    submitDeletionRequest,
    {
      signal
    }
  );

  getElement(
    'delete-account-export-button'
  )?.addEventListener(
    'click',
    openDataExport,
    {
      signal
    }
  );

  window.addEventListener(
    'languageChanged',
    refreshLanguage,
    {
      signal
    }
  );

  window.addEventListener(
    'appLanguageChanged',
    refreshLanguage,
    {
      signal
    }
  );
}


/* =========================================================
   AUTHENTICATION
   ========================================================= */

function showSignedOutState() {
  deleteAccountRequestUnsubscribe
    ?.();

  deleteAccountRequestUnsubscribe =
    null;

  currentUser = null;
  requestData = null;

  setFormDisabled(true);
  renderActiveRequest();

  showPageError(
    translate(
      'delete_account_error_signin'
    )
  );
}


function handleAuthenticatedUser(
  user,
  token
) {
  if (
    token !==
      deleteAccountInitToken ||
    !getRoot()
  ) {
    return;
  }

  clearTimeout(
    deleteAccountAuthFallbackTimer
  );

  deleteAccountAuthFallbackTimer =
    null;

  clearPageError();

  if (
    !user ||
    user.isAnonymous
  ) {
    showSignedOutState();
    return;
  }

  const userChanged =
    currentUser?.uid !==
    user.uid;

  currentUser = user;

  setFormDisabled(false);

  if (userChanged) {
    requestData = null;
    renderActiveRequest();
  }

  listenForRequest(
    user.uid,
    token
  );
}


/* =========================================================
   CLEANUP
   ========================================================= */

function cleanupDeleteAccount() {
  deleteAccountInitToken += 1;

  deleteAccountEventController
    ?.abort();

  deleteAccountEventController =
    null;

  deleteAccountAuthUnsubscribe?.();

  deleteAccountAuthUnsubscribe =
    null;

  deleteAccountRequestUnsubscribe
    ?.();

  deleteAccountRequestUnsubscribe =
    null;

  clearTimeout(
    deleteAccountAuthFallbackTimer
  );

  deleteAccountAuthFallbackTimer =
    null;

  clearTimeout(
    deleteAccountToastTimer
  );

  deleteAccountToastTimer =
    null;

  document
    .getElementById(
      'account-deletion-toast'
    )
    ?.remove();

  currentUser = null;
  requestData = null;
  isSaving = false;
}


/* =========================================================
   PUBLIC INITIALIZATION
   ========================================================= */

export function destroyDeleteAccount() {
  cleanupDeleteAccount();
}


export function initDeleteAccount() {
  const root = getRoot();

  if (!root) {
    return;
  }

  cleanupDeleteAccount();

  const token =
    deleteAccountInitToken;

  applyTranslations();
  bindEvents();

  clearPageError();
  clearLegacySuccess();
  clearFormError();

  requestData = null;
  isSaving = false;

  resetForm();
  setFormDisabled(true);

  updateJourneyState();
  renderWindowCopy();

  deleteAccountAuthFallbackTimer =
    window.setTimeout(
      () => {
        handleAuthenticatedUser(
          auth.currentUser,
          token
        );
      },
      AUTH_FALLBACK_DELAY
    );

  try {
    deleteAccountAuthUnsubscribe =
      onAuthStateChanged(
        auth,

        (user) => {
          handleAuthenticatedUser(
            user,
            token
          );
        },

        (error) => {
          console.error(
            'Delete-account authentication listener failed:',
            error
          );

          if (
            token !==
            deleteAccountInitToken
          ) {
            return;
          }

          showPageError(
            translate(
              'delete_account_error_session'
            )
          );

          handleAuthenticatedUser(
            auth.currentUser,
            token
          );
        }
      );
  } catch (error) {
    console.error(
      'Delete-account screen initialization failed:',
      error
    );

    showPageError(
      translate(
        'delete_account_error_load'
      )
    );

    handleAuthenticatedUser(
      auth.currentUser,
      token
    );
  }
}


window.initDeleteAccount =
  initDeleteAccount;

window.destroyDeleteAccount =
  destroyDeleteAccount;
