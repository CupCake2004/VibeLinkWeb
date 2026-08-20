"use strict";

const {
  HttpsError,
} = require("firebase-functions/v2/https");

const {
  getFirestore,
} = require("firebase-admin/firestore");

const ACCOUNT_LIFECYCLE_COLLECTION = "user_account_lifecycle";
const ACCOUNT_DEACTIVATED_STATUS = "deactivated";

const SECURITY_ALERT_TYPES_ALLOWED_WHILE_DEACTIVATED = new Set([
  "account_deactivation_requested",
]);

function normalizeUid(value) {
  return String(value || "").trim().slice(0, 128);
}

function accountLifecycleRef(uid, database = getFirestore()) {
  return database
    .collection(ACCOUNT_LIFECYCLE_COLLECTION)
    .doc(normalizeUid(uid));
}

function lifecycleDataIsDeactivated(data) {
  return data?.status === ACCOUNT_DEACTIVATED_STATUS;
}

async function isAccountDeactivated(uid, database = getFirestore()) {
  const normalizedUid = normalizeUid(uid);

  if (!normalizedUid) {
    return false;
  }

  const snapshot = await accountLifecycleRef(
    normalizedUid,
    database,
  ).get();

  return snapshot.exists && lifecycleDataIsDeactivated(snapshot.data());
}

async function assertAccountActive(uid, database = getFirestore()) {
  if (await isAccountDeactivated(uid, database)) {
    throw new HttpsError(
      "failed-precondition",
      "This account is deactivated.",
      { reason: "account_deactivated" },
    );
  }
}

async function requireActiveAuthenticatedRequest(
  request,
  database = getFirestore(),
) {
  const uid = normalizeUid(request.auth?.uid);

  if (!uid) {
    throw new HttpsError(
      "unauthenticated",
      "Authentication is required.",
    );
  }

  await assertAccountActive(uid, database);
  return uid;
}

function securityAlertAllowedWhileDeactivated(type) {
  return SECURITY_ALERT_TYPES_ALLOWED_WHILE_DEACTIVATED.has(
    String(type || ""),
  );
}

module.exports = {
  ACCOUNT_DEACTIVATED_STATUS,
  ACCOUNT_LIFECYCLE_COLLECTION,
  accountLifecycleRef,
  assertAccountActive,
  isAccountDeactivated,
  lifecycleDataIsDeactivated,
  requireActiveAuthenticatedRequest,
  securityAlertAllowedWhileDeactivated,
};
