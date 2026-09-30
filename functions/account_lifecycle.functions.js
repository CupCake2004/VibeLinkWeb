"use strict";

const {
  HttpsError,
  onCall,
} = require("firebase-functions/v2/https");

const {
  defineBoolean,
  defineSecret,
  defineString,
} = require("firebase-functions/params");

const {
  FieldValue,
  getFirestore,
} = require("firebase-admin/firestore");

const {
  getAuth,
} = require("firebase-admin/auth");

const {
  getDatabase,
  ServerValue,
} = require("firebase-admin/database");

const {
  logger,
} = require("firebase-functions");

const {
  SECURITY_ALERT_TYPES,
  createSecurityAlert,
  normalizeLanguage,
  securityAlertUserRef,
} = require("./security_alert_engine");

const {
  ACCOUNT_LIFECYCLE_COLLECTION,
} = require("./account_state_guard");

const REGION = "us-central1";
const RECENT_AUTH_SECONDS = 5 * 60;
const LOGIN_ACTIVITY_COLLECTION = "user_login_activity";
const LOGIN_ACTIVITY_ENTRIES = "login_session_entries";
const SESSION_BATCH_LIMIT = 400;
const PUSH_ENDPOINTS_COLLECTION = "push_endpoints";
const ACCOUNT_DEACTIVATED_PUSH_REASON = "account_deactivated";
const ACCOUNT_DELETION_REQUESTS_COLLECTION =
  "account_deletion_requests";
const LIVE_FEED_COLLECTION = "live_feed";
const LIVE_FEED_COMMENTS_COLLECTION = "comments";
const CHAT_ROOMS_COLLECTION = "chat_rooms";
const { createConversationService } = require("./conversation.service");

const ALLOWED_DEACTIVATION_REASONS = new Set([
  "temporary_break",
  "privacy_concern",
  "too_busy",
  "created_another_account",
  "not_useful",
  "other",
]);

const SECURITY_ALERT_HMAC_SECRET = defineSecret(
  "SECURITY_ALERT_HMAC_SECRET",
);

const VIBELINK_IDENTITY_WEB_API_KEY = defineString(
  "VIBELINK_IDENTITY_WEB_API_KEY",
);

const ACCOUNT_LIFECYCLE_ENFORCE_APP_CHECK = defineBoolean(
  "ACCOUNT_LIFECYCLE_ENFORCE_APP_CHECK",
  { default: true },
);

const callableOptions = {
  region: REGION,
  timeoutSeconds: 30,
  memory: "256MiB",
  invoker: "public",
  enforceAppCheck: ACCOUNT_LIFECYCLE_ENFORCE_APP_CHECK,
  secrets: [SECURITY_ALERT_HMAC_SECRET],
};

function requireAuthenticatedUid(request) {
  const uid = String(request.auth?.uid || "").trim();

  if (!uid) {
    throw new HttpsError(
      "unauthenticated",
      "Authentication is required.",
    );
  }

  return uid;
}

function requireRecentAuthentication(request) {
  const authTime = Number(request.auth?.token?.auth_time || 0);
  const nowSeconds = Math.floor(Date.now() / 1000);

  if (!authTime || nowSeconds - authTime > RECENT_AUTH_SECONDS) {
    throw new HttpsError(
      "failed-precondition",
      "Recent authentication is required.",
      { reason: "recent_authentication_required" },
    );
  }
}

async function verifyPasswordWithIdentityPlatform({
  uid,
  email,
  password,
}) {
  const normalizedPassword = String(password || "");
  const apiKey = String(
    VIBELINK_IDENTITY_WEB_API_KEY.value() || "",
  ).trim();

  if (!normalizedPassword || normalizedPassword.length > 4096) {
    throw new HttpsError(
      "invalid-argument",
      "Enter your current password.",
      { reason: "password_required" },
    );
  }

  if (!apiKey) {
    throw new HttpsError(
      "failed-precondition",
      "Identity verification is not configured.",
      { reason: "identity_configuration_unavailable" },
    );
  }

  let response;

  try {
    response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          password: normalizedPassword,
          returnSecureToken: true,
        }),
      },
    );
  } catch {
    throw new HttpsError(
      "unavailable",
      "Identity verification is temporarily unavailable.",
      { reason: "identity_service_unavailable" },
    );
  }

  let data = {};

  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    const serviceCode = String(
      data?.error?.message || "",
    ).toUpperCase();

    if (
      response.status === 429 ||
      serviceCode.includes("TOO_MANY_ATTEMPTS")
    ) {
      throw new HttpsError(
        "resource-exhausted",
        "Too many attempts. Try again shortly.",
        { reason: "too_many_attempts" },
      );
    }

    throw new HttpsError(
      "permission-denied",
      "The current password is incorrect.",
      { reason: "invalid_password" },
    );
  }

  const verifiedUid = String(data.localId || "").trim();
  const hasFirstFactorProof = Boolean(
    data.idToken || data.mfaPendingCredential,
  );

  if (verifiedUid !== uid || !hasFirstFactorProof) {
    throw new HttpsError(
      "permission-denied",
      "The current password is incorrect.",
      { reason: "invalid_password" },
    );
  }
}

function normalizeReason(value) {
  const reason = String(value || "")
    .trim()
    .toLowerCase();

  if (!ALLOWED_DEACTIVATION_REASONS.has(reason)) {
    throw new HttpsError(
      "invalid-argument",
      "Choose a supported deactivation reason.",
    );
  }

  return reason;
}

function lifecycleReference(uid) {
  return getFirestore()
    .collection(ACCOUNT_LIFECYCLE_COLLECTION)
    .doc(uid);
}

function serializeTimestamp(value) {
  return typeof value?.toDate === "function"
    ? value.toDate().toISOString()
    : null;
}

function createLifecycleResponse(snapshot) {
  const data = snapshot.exists
    ? snapshot.data() || {}
    : {};
  const supportedStatuses = new Set([
    "active",
    "deactivated",
    "pending_deletion",
    "processing_deletion",
  ]);
  const status = supportedStatuses.has(data.status)
    ? data.status
    : "active";

  return {
    status,
    isDeactivated: status === "deactivated",
    isPendingDeletion: [
      "pending_deletion",
      "processing_deletion",
    ].includes(status),
    reason: status === "deactivated"
      ? String(data.reason || "other")
      : "",
    deactivatedAt: serializeTimestamp(data.deactivatedAt),
    reactivatedAt: serializeTimestamp(data.reactivatedAt),
    deletionRequestedAt: serializeTimestamp(data.deletionRequestedAt),
    deletionEligibleAt: serializeTimestamp(data.deletionEligibleAt),
  };
}

async function recordLifecycleAlert(payload, context) {
  try {
    await createSecurityAlert(payload);
  } catch (error) {
    logger.error(
      "Account lifecycle alert could not be recorded.",
      {
        context,
        uid: payload.uid,
        type: payload.type,
        errorCode: error?.code || "unknown",
      },
    );
  }
}

async function revokeActiveLoginSessions(
  uid,
  revokedReason = ACCOUNT_DEACTIVATED_PUSH_REASON,
) {
  const entries = getFirestore()
    .collection(LOGIN_ACTIVITY_COLLECTION)
    .doc(uid)
    .collection(LOGIN_ACTIVITY_ENTRIES);
  let revokedCount = 0;

  while (true) {
    const snapshot = await entries
      .where("status", "==", "active")
      .limit(SESSION_BATCH_LIMIT)
      .get();

    if (snapshot.empty) {
      break;
    }

    const batch = getFirestore().batch();

    snapshot.docs.forEach((session) => {
      batch.update(session.ref, {
        status: "revoked",
        revokedAt: FieldValue.serverTimestamp(),
        revokedReason,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    await batch.commit();
    revokedCount += snapshot.size;

    if (snapshot.size < SESSION_BATCH_LIMIT) {
      break;
    }
  }

  return revokedCount;
}

async function setRealtimeAccountDeactivation(
  uid,
  isDeactivated,
  restrictionReason = ACCOUNT_DEACTIVATED_PUSH_REASON,
) {
  const statusRef = getDatabase().ref(`status/${uid}`);

  await statusRef.update({
    accountDeactivated: Boolean(isDeactivated),
    accountRestrictionReason: isDeactivated
      ? restrictionReason
      : null,
    lastOnline: ServerValue.TIMESTAMP,
  });

  if (isDeactivated) {
    await statusRef.child("connections").remove();
  }
}

async function pauseSecurityPushEndpoints(
  uid,
  pausedReason = ACCOUNT_DEACTIVATED_PUSH_REASON,
) {
  const endpoints = securityAlertUserRef(uid)
    .collection(PUSH_ENDPOINTS_COLLECTION);
  let pausedCount = 0;

  while (true) {
    const snapshot = await endpoints
      .where("status", "==", "active")
      .limit(SESSION_BATCH_LIMIT)
      .get();

    if (snapshot.empty) {
      break;
    }

    const batch = getFirestore().batch();

    snapshot.docs.forEach((endpoint) => {
      batch.set(
        endpoint.ref,
        {
          status: "paused",
          pausedReason,
          pausedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    });

    await batch.commit();
    pausedCount += snapshot.size;

    if (snapshot.size < SESSION_BATCH_LIMIT) {
      break;
    }
  }

  return pausedCount;
}

async function restoreSecurityPushEndpoints(
  uid,
  pausedReason = ACCOUNT_DEACTIVATED_PUSH_REASON,
) {
  const endpoints = securityAlertUserRef(uid)
    .collection(PUSH_ENDPOINTS_COLLECTION);
  let restoredCount = 0;

  while (true) {
    const snapshot = await endpoints
      .where(
        "pausedReason",
        "==",
        pausedReason,
      )
      .limit(SESSION_BATCH_LIMIT)
      .get();

    if (snapshot.empty) {
      break;
    }

    const batch = getFirestore().batch();

    snapshot.docs.forEach((endpoint) => {
      batch.set(
        endpoint.ref,
        {
          status: "active",
          pausedReason: FieldValue.delete(),
          pausedAt: FieldValue.delete(),
          restoredAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    });

    await batch.commit();
    restoredCount += snapshot.size;

    if (snapshot.size < SESSION_BATCH_LIMIT) {
      break;
    }
  }

  return restoredCount;
}

async function commitDocumentUpdates(documents, data) {
  let updatedCount = 0;

  for (
    let offset = 0;
    offset < documents.length;
    offset += SESSION_BATCH_LIMIT
  ) {
    const chunk = documents.slice(offset, offset + SESSION_BATCH_LIMIT);
    const batch = getFirestore().batch();

    chunk.forEach((snapshot) => {
      batch.set(snapshot.ref, data, { merge: true });
    });

    await batch.commit();
    updatedCount += chunk.length;
  }

  return updatedCount;
}

async function setPublicContentDeactivationState(uid, isDeactivated) {
  const database = getFirestore();
  const [postsSnapshot, commentsSnapshot] = await Promise.all([
    database
      .collection(LIVE_FEED_COLLECTION)
      .where("authorId", "==", uid)
      .get(),
    database
      .collectionGroup(LIVE_FEED_COMMENTS_COLLECTION)
      .where("authorId", "==", uid)
      .get(),
  ]);
  const update = {
    authorAccountDeactivated: Boolean(isDeactivated),
    accountLifecycleUpdatedAt: FieldValue.serverTimestamp(),
  };
  const [postCount, commentCount] = await Promise.all([
    commitDocumentUpdates(postsSnapshot.docs, update),
    commitDocumentUpdates(commentsSnapshot.docs, update),
  ]);

  return {
    postCount,
    commentCount,
  };
}

async function closeTransientAccountActivity(
  uid,
  endedReason = ACCOUNT_DEACTIVATED_PUSH_REASON,
) {
  const database = getFirestore();
  const [ownedRooms, joinedRooms] = await Promise.all([
    database
      .collection(CHAT_ROOMS_COLLECTION)
      .where("user1", "==", uid)
      .get(),
    database
      .collection(CHAT_ROOMS_COLLECTION)
      .where("user2", "==", uid)
      .get(),
  ]);
  const roomDocuments = new Map();

  [...ownedRooms.docs, ...joinedRooms.docs].forEach((snapshot) => {
    if (["waiting", "active"].includes(snapshot.data()?.status)) {
      roomDocuments.set(snapshot.ref.path, snapshot);
    }
  });

  const closedChatRoomCount = await commitDocumentUpdates(
    Array.from(roomDocuments.values()),
    {
      status: "ended",
      endedReason,
      endedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
  );

  await database
    .collection("waiting_users")
    .doc(uid)
    .delete()
    .catch(() => null);

  const closedV2RoomCount = await createConversationService({ db: database }).restrictAccount(uid);
  return closedChatRoomCount + closedV2RoomCount;
}

const getAccountLifecycleState = onCall(
  callableOptions,
  async (request) => {
    const uid = requireAuthenticatedUid(request);
    const snapshot = await lifecycleReference(uid).get();

    return createLifecycleResponse(snapshot);
  },
);

const deactivateAccount = onCall(
  callableOptions,
  async (request) => {
    const uid = requireAuthenticatedUid(request);
    const reason = normalizeReason(request.data?.reason);
    const user = await getAuth().getUser(uid);

    if (user.disabled || !user.email) {
      throw new HttpsError(
        "failed-precondition",
        "This account cannot be deactivated from the current sign-in method.",
      );
    }

    await verifyPasswordWithIdentityPlatform({
      uid,
      email: user.email,
      password: request.data?.password,
    });

    const reference = lifecycleReference(uid);
    const before = await reference.get();

    if ([
      "pending_deletion",
      "processing_deletion",
    ].includes(before.data()?.status)) {
      throw new HttpsError(
        "failed-precondition",
        "Cancel the pending account deletion before deactivating it.",
        { reason: "account_deletion_pending" },
      );
    }

    if (before.data()?.status !== "deactivated") {
      const database = getFirestore();
      const batch = database.batch();

      batch.set(
        reference,
        {
          uid,
          status: "deactivated",
          reason,
          deactivatedAt: FieldValue.serverTimestamp(),
          deactivatedBy: "owner",
          schemaVersion: 1,
          updatedAt: FieldValue.serverTimestamp(),
          reactivatedAt: FieldValue.delete(),
        },
        { merge: true },
      );

      batch.set(
        database.collection("users").doc(uid),
        {
          accountStatus: "deactivated",
          accountStatusUpdatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      batch.set(
        database.collection("users_profile").doc(uid),
        {
          accountStatus: "deactivated",
          isDeactivated: true,
          accountStatusUpdatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      await batch.commit();
    }

    const [
      revokedSessionCount,
      pausedPushEndpointCount,
      ,
      hiddenContent,
      closedChatRoomCount,
    ] = await Promise.all([
      revokeActiveLoginSessions(uid),
      pauseSecurityPushEndpoints(uid),
      setRealtimeAccountDeactivation(uid, true),
      setPublicContentDeactivationState(uid, true),
      closeTransientAccountActivity(uid),
    ]);

    await getAuth().revokeRefreshTokens(uid);

    if (before.data()?.status !== "deactivated") {
      await recordLifecycleAlert(
        {
          uid,
          type: SECURITY_ALERT_TYPES.ACCOUNT_DEACTIVATION_REQUESTED,
          sourceEventId: `account-deactivated:${uid}:${Date.now()}`,
          language: normalizeLanguage(request.data?.language),
          recipientOverrides: user.email ? [user.email] : undefined,
          metadata: {
            reason,
            revokedSessionCount,
          },
        },
        "account-deactivated",
      );
    }

    return {
      success: true,
      status: "deactivated",
      revokedSessionCount,
      pausedPushEndpointCount,
      hiddenPostCount: hiddenContent.postCount,
      hiddenCommentCount: hiddenContent.commentCount,
      closedChatRoomCount,
    };
  },
);

const reactivateAccount = onCall(
  callableOptions,
  async (request) => {
    const uid = requireAuthenticatedUid(request);
    requireRecentAuthentication(request);

    const reference = lifecycleReference(uid);
    const database = getFirestore();
    const deletionReference = database
      .collection(ACCOUNT_DELETION_REQUESTS_COLLECTION)
      .doc(uid);
    const changed = await database.runTransaction(
      async (transaction) => {
        const [before, deletionSnapshot] = await Promise.all([
          transaction.get(reference),
          transaction.get(deletionReference),
        ]);
        const deletionRequest = deletionSnapshot.data() || {};

        if (
          [
            "pending_deletion",
            "processing_deletion",
          ].includes(before.data()?.status) ||
          (
            deletionRequest.status === "pending_deletion" &&
            deletionRequest.schemaVersion === 3
          )
        ) {
          throw new HttpsError(
            "failed-precondition",
            "This account is pending permanent deletion.",
            { reason: "account_deletion_pending" },
          );
        }

        if (before.data()?.status !== "deactivated") {
          return false;
        }

        transaction.set(
          reference,
          {
            uid,
            status: "active",
            reason: FieldValue.delete(),
            reactivatedAt: FieldValue.serverTimestamp(),
            reactivatedBy: "owner_sign_in",
            schemaVersion: 1,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );

        transaction.set(
          database.collection("users").doc(uid),
          {
            accountStatus: "active",
            accountStatusUpdatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );

        transaction.set(
          database.collection("users_profile").doc(uid),
          {
            accountStatus: "active",
            isDeactivated: false,
            accountStatusUpdatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );

        return true;
      },
    );

    if (!changed) {
      return {
        success: true,
        status: "active",
        changed: false,
      };
    }

    const [, restoredPushEndpointCount, restoredContent] = await Promise.all([
      setRealtimeAccountDeactivation(uid, false),
      restoreSecurityPushEndpoints(uid),
      setPublicContentDeactivationState(uid, false),
    ]);

    const user = await getAuth().getUser(uid);

    await recordLifecycleAlert(
      {
        uid,
        type: SECURITY_ALERT_TYPES.ACCOUNT_REACTIVATED,
        sourceEventId: `account-reactivated:${uid}:${Date.now()}`,
        language: normalizeLanguage(request.data?.language),
        recipientOverrides: user.email ? [user.email] : undefined,
      },
      "account-reactivated",
    );

    return {
      success: true,
      status: "active",
      changed: true,
      restoredPushEndpointCount,
      restoredPostCount: restoredContent.postCount,
      restoredCommentCount: restoredContent.commentCount,
    };
  },
);

module.exports = {
  closeTransientAccountActivity,
  deactivateAccount,
  getAccountLifecycleState,
  pauseSecurityPushEndpoints,
  reactivateAccount,
  restoreSecurityPushEndpoints,
  revokeActiveLoginSessions,
  setPublicContentDeactivationState,
  setRealtimeAccountDeactivation,
  verifyPasswordWithIdentityPlatform,
};
