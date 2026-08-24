import {
  app,
} from "./login/firebase-config.js";

import {
  getFunctions,
  httpsCallable,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";

const ACCOUNT_DELETION_REGION = "us-central1";

const functions = getFunctions(
  app,
  ACCOUNT_DELETION_REGION,
);

const requestAccountDeletionCallable = httpsCallable(
  functions,
  "requestAccountDeletion",
);

const cancelAccountDeletionCallable = httpsCallable(
  functions,
  "cancelAccountDeletion",
);

function unwrapCallableResult(result) {
  return result?.data || {};
}

export async function requestAccountDeletion(payload) {
  return unwrapCallableResult(
    await requestAccountDeletionCallable(payload),
  );
}

export async function cancelAccountDeletion(payload = {}) {
  return unwrapCallableResult(
    await cancelAccountDeletionCallable(payload),
  );
}

export function isAccountDeletionPending(status) {
  return [
    "pending_deletion",
    "processing_deletion",
  ].includes(String(status || ""));
}
