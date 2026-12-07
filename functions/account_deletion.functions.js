"use strict";

const crypto = require("node:crypto");

const {
  HttpsError,
  onCall,
} = require("firebase-functions/v2/https");

const {
  onSchedule,
} = require("firebase-functions/v2/scheduler");

const {
  defineBoolean,
} = require("firebase-functions/params");

const {
  FieldValue,
  Timestamp,
  getFirestore,
} = require("firebase-admin/firestore");

const {
  getAuth,
} = require("firebase-admin/auth");

const {
  getDatabase,
} = require("firebase-admin/database");

const {
  getStorage,
} = require("firebase-admin/storage");

const {
  logger,
} = require("firebase-functions");

const {
  ACCOUNT_LIFECYCLE_COLLECTION,
} = require("./account_state_guard");

const {
  closeTransientAccountActivity,
  pauseSecurityPushEndpoints,
  restoreSecurityPushEndpoints,
  revokeActiveLoginSessions,
  setPublicContentDeactivationState,
  setRealtimeAccountDeactivation,
  verifyPasswordWithIdentityPlatform,
} = require("./account_lifecycle.functions");

const REGION = "us-central1";
const DELETION_REQUESTS_COLLECTION = "account_deletion_requests";
const DELETION_TOMBSTONES_COLLECTION = "account_deletion_tombstones";
const DELETION_WINDOW_DAYS = 30;
const DELETION_WINDOW_MS =
  DELETION_WINDOW_DAYS * 24 * 60 * 60 * 1000;
const TOMBSTONE_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const PROCESSING_LEASE_MS = 20 * 60 * 1000;
const PROCESSING_BATCH_SIZE = 10;
const ACCOUNT_DELETION_RESTRICTION_REASON =
  "account_deletion_pending";

const ACCOUNT_DELETION_ENFORCE_APP_CHECK = defineBoolean(
  "ACCOUNT_DELETION_ENFORCE_APP_CHECK",
  { default: true },
);

const callableOptions = {
  secrets: [require('./billing.config').stripeSecret],
  region: REGION,
  timeoutSeconds: 60,
  memory: "256MiB",
  invoker: "public",
  enforceAppCheck: ACCOUNT_DELETION_ENFORCE_APP_CHECK,
};

const schedulerOptions = {
  secrets: [require('./billing.config').stripeSecret],
  region: REGION,
  schedule: "every 60 minutes",
  timeZone: "Etc/UTC",
  timeoutSeconds: 540,
  memory: "1GiB",
  maxInstances: 1,
  retryCount: 1,
};

const DIRECT_USER_DOCUMENT_COLLECTIONS = Object.freeze([
  "conversation_v2_pilots",
  "conversation_e2ee_pilots",
  "conversation_e2ee_accounts",
  "conversation_memberships",
  "conversation_wallets",
  "subscription_entitlements",
  "users",
  "profiles",
  "users_profile",
  "home",
  "connections",
  "waiting_users",
  "user_security",
  "user_permissions",
  "user_emotions",
  "user_time",
  "user_accessibility",
  "user_settings",
  "user_ad_preferences",
  "userSettings",
  "user_visibility",
  "user_avatars",
  "usageHistory",
  "user_journal",
  "notification_settings",
  "privacy_settings",
  "accessibility_settings",
  "account_security",
  "user_contact_sync",
  "contact_discovery_owners",
  "data_export_requests",
  "email_change_sessions",
  "public_profile_search",
  "user_login_activity",
  "user_security_alerts",
  "account_recovery_settings",
  "two_step_email_challenges",
]);

const OWNED_DOCUMENT_QUERIES = Object.freeze([
  ["conversation_reports", ["uid", "reportedUid"]],
  ["user_blocks", ["blockerId", "blockedId"]],
  ["support_reports", ["uid", "userId"]],
  ["technicalIssues", ["userId"]],
  ["contactForms", ["userId"]],
  ["notifications", ["userId", "uid"]],
  ["addFAQQuestion", ["userId"]],
  ["faqs", ["userId", "uid"]],
  ["faq_questions", ["authorId", "userId", "uid"]],
  ["live_feed", ["authorId", "userId", "uid"]],
  ["live_feed_reports", ["reporterId", "userId", "uid"]],
  ["saved_items", ["uid", "userId"]],
  ["search_history_entries", ["uid"]],
  ["posts", ["authorId", "userId", "uid"]],
  ["comments", ["authorId", "userId", "uid"]],
  ["activity_logs", ["uid", "userId"]],
  ["share_events", ["uid", "userId"]],
  ["dataExportRequests", ["userId", "uid"]],
  ["account_recovery_cases", ["uid"]],
  ["account_recovery_review_queue", ["uid"]],
  ["account_recovery_contacts", ["ownerUid", "contactUid"]],
  ["account_recovery_contact_approvals", ["ownerUid", "contactUid"]],
  ["account_recovery_contact_rate_limits", ["uid"]],
  ["account_identity_index", ["uid"]],
  ["contact_discovery_index", ["uid"]],
  ["contact_sync_rate_limits", ["uid"]],
  ["security_alert_delivery_jobs", ["uid"]],
  ["security_alert_deduplication", ["uid"]],
  ["security_alert_dead_letters", ["uid"]],
  ["client_event_rate_limits", ["uid", "userId"]],
  ["remembered_device_credentials", ["uid"]],
  ["remembered_device_challenges", ["uid"]],
  ["remembered_device_rate_limits", ["uid"]],
  ["remembered_browser_sessions", ["uid"]],
  ["remembered_browser_rate_limits", ["uid"]],
]);

const SHARED_DOCUMENT_QUERIES = Object.freeze([
  ["chat_rooms", ["user1", "user2"]],
]);

const SHARED_ARRAY_QUERIES = Object.freeze([
  ["chats", ["participants"]],
  ["conversations", ["participants", "participantIds", "members"]],
]);

const OWNED_COLLECTION_GROUP_QUERIES = Object.freeze([
  ["comments", "authorId"],
  ["comments", "userId"],
  ["comments", "uid"],
  ["messages", "senderId"],
  ["messages", "userId"],
  ["messages", "uid"],
  ["likes", "userId"],
  ["likes", "uid"],
]);

const STORAGE_PREFIX_BUILDERS = Object.freeze([
  (uid) => `support_reports/${uid}/`,
  (uid) => `user_uploads/${uid}/`,
  (uid) => `users/${uid}/`,
  (uid) => `profile_images/${uid}/`,
  (uid) => `user_avatars/${uid}/`,
  (uid) => `private_data_exports/${uid}/`,
]);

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

  if (!authTime || nowSeconds - authTime > 5 * 60) {
    throw new HttpsError(
      "failed-precondition",
      "Recent authentication is required.",
      { reason: "recent_authentication_required" },
    );
  }
}

function requireDeletionConfirmation(data) {
  if (data?.acknowledged !== true) {
    throw new HttpsError(
      "invalid-argument",
      "Confirm that you understand the deletion process.",
      { reason: "acknowledgement_required" },
    );
  }

  if (String(data?.confirmation || "").trim() !== "DELETE") {
    throw new HttpsError(
      "invalid-argument",
      "Type DELETE exactly to continue.",
      { reason: "confirmation_invalid" },
    );
  }
}

function deletionRequestRef(uid, database = getFirestore()) {
  return database
    .collection(DELETION_REQUESTS_COLLECTION)
    .doc(uid);
}

function lifecycleRef(uid, database = getFirestore()) {
  return database
    .collection(ACCOUNT_LIFECYCLE_COLLECTION)
    .doc(uid);
}

function timestampToIso(value) {
  return typeof value?.toDate === "function"
    ? value.toDate().toISOString()
    : null;
}

function createRequestId() {
  return `delete_${crypto.randomUUID().replaceAll("-", "")}`;
}

function createUidDigest(uid) {
  return crypto
    .createHash("sha256")
    .update(String(uid || ""))
    .digest("hex");
}

function isPendingDeletion(data) {
  return data?.status === "pending_deletion" && data?.schemaVersion === 3;
}

function serializeDeletionState(data = {}) {
  return {
    status: String(data.status || "none"),
    requestId: String(data.requestId || ""),
    cancellationWindowDays: Number(
      data.cancellationWindowDays || DELETION_WINDOW_DAYS,
    ),
    requestedAt: timestampToIso(data.requestedAt),
    deletionEligibleAt: timestampToIso(
      data.deletionEligibleAt || data.cancellationDeadlineAt,
    ),
    canCancel: isPendingDeletion(data) &&
      Number(data.deletionEligibleAt?.toMillis?.() || 0) > Date.now(),
  };
}

function settledValue(result, fallback) {
  return result?.status === "fulfilled"
    ? result.value
    : fallback;
}

function logSettledFailures(results, context, uid) {
  results.forEach((result, index) => {
    if (result.status !== "rejected") {
      return;
    }

    logger.warn("Account access restriction step failed.", {
      context,
      uid,
      operationIndex: index,
      errorCode: result.reason?.code || "unknown",
      errorMessage: String(result.reason?.message || result.reason || ""),
    });
  });
}

async function suspendAccountForDeletion(uid) {
  const results = await Promise.allSettled([
    revokeActiveLoginSessions(
      uid,
      ACCOUNT_DELETION_RESTRICTION_REASON,
    ),
    pauseSecurityPushEndpoints(
      uid,
      ACCOUNT_DELETION_RESTRICTION_REASON,
    ),
    setRealtimeAccountDeactivation(
      uid,
      true,
      ACCOUNT_DELETION_RESTRICTION_REASON,
    ),
    setPublicContentDeactivationState(uid, true),
    closeTransientAccountActivity(
      uid,
      ACCOUNT_DELETION_RESTRICTION_REASON,
    ),
  ]);

  logSettledFailures(results, "pending-deletion", uid);

  await getAuth().revokeRefreshTokens(uid);

  return {
    revokedSessionCount: settledValue(results[0], 0),
    pausedPushEndpointCount: settledValue(results[1], 0),
    hiddenContent: settledValue(results[3], {
      postCount: 0,
      commentCount: 0,
    }),
    closedChatRoomCount: settledValue(results[4], 0),
  };
}

async function restoreAccountAfterCancellation(uid) {
  const results = await Promise.allSettled([
    setRealtimeAccountDeactivation(
      uid,
      false,
      ACCOUNT_DELETION_RESTRICTION_REASON,
    ),
    restoreSecurityPushEndpoints(
      uid,
      ACCOUNT_DELETION_RESTRICTION_REASON,
    ),
    restoreSecurityPushEndpoints(
      uid,
      "account_deactivated",
    ),
    setPublicContentDeactivationState(uid, false),
  ]);

  logSettledFailures(results, "cancel-deletion", uid);

  return {
    restoredPushEndpointCount:
      settledValue(results[1], 0) +
      settledValue(results[2], 0),
    restoredContent: settledValue(results[3], {
      postCount: 0,
      commentCount: 0,
    }),
  };
}

const requestAccountDeletion = onCall(
  callableOptions,
  async (request) => {
    const uid = requireAuthenticatedUid(request);
    requireDeletionConfirmation(request.data);

    const user = await getAuth().getUser(uid);

    if (user.disabled || !user.email) {
      throw new HttpsError(
        "failed-precondition",
        "This account cannot be deleted from the current sign-in method.",
        { reason: "password_account_required" },
      );
    }

    await verifyPasswordWithIdentityPlatform({
      uid,
      email: user.email,
      password: request.data?.password,
    });

    const database = getFirestore();
    const requestReference = deletionRequestRef(uid, database);
    const accountReference = lifecycleRef(uid, database);
    await require('./billing.functions').stopBillingForDeletion(uid);
    const now = Date.now();
    const deletionEligibleAt = Timestamp.fromMillis(
      now + DELETION_WINDOW_MS,
    );
    const requestId = createRequestId();

    const state = await database.runTransaction(async (transaction) => {
      const [existingRequest, lifecycleSnapshot] = await Promise.all([
        transaction.get(requestReference),
        transaction.get(accountReference),
      ]);
      const existing = existingRequest.data() || {};
      const lifecycle = lifecycleSnapshot.data() || {};

      if (["pending_confirmation", "scheduled"].includes(existing.status)) {
        throw new HttpsError(
          "already-exists",
          "A legacy deletion request is already active. Cancel it first.",
          { reason: "legacy_deletion_request_active" },
        );
      }

      const pendingState = isPendingDeletion(existing)
        ? existing
        : null;

      const requestDocument = pendingState || {
        requestId,
        uid,
        email: user.email,
        status: "pending_deletion",
        source: "web",
        requestedAt: FieldValue.serverTimestamp(),
        deletionEligibleAt,
        cancellationDeadlineAt: deletionEligibleAt,
        cancellationWindowDays: DELETION_WINDOW_DAYS,
        requiresReauthentication: true,
        schemaVersion: 3,
        updatedAt: FieldValue.serverTimestamp(),
      };

      if (!pendingState) {
        transaction.set(requestReference, requestDocument);
      }

      transaction.set(
        accountReference,
        {
          uid,
          status: "pending_deletion",
          deletionRequestId: requestDocument.requestId,
          deletionRequestedAt:
            requestDocument.requestedAt ||
            FieldValue.serverTimestamp(),
          deletionEligibleAt:
            requestDocument.deletionEligibleAt ||
            requestDocument.cancellationDeadlineAt ||
            deletionEligibleAt,
          schemaVersion: 2,
          updatedAt: FieldValue.serverTimestamp(),
          reason: FieldValue.delete(),
          deactivatedAt: FieldValue.delete(),
          deactivatedBy: FieldValue.delete(),
          reactivatedAt: FieldValue.delete(),
        },
        { merge: true },
      );
      transaction.set(
        database.collection("users").doc(uid),
        {
          accountStatus: "pending_deletion",
          accountStatusUpdatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      transaction.set(
        database.collection("users_profile").doc(uid),
        {
          accountStatus: "pending_deletion",
          isDeactivated: true,
          accountStatusUpdatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      return serializeDeletionState(
        pendingState
          ? requestDocument
          : {
              ...requestDocument,
              requestedAt: Timestamp.fromMillis(now),
            },
      );
    });

    const restriction = await suspendAccountForDeletion(uid);

    await requestReference.set(
      {
        restrictionCompletedAt: FieldValue.serverTimestamp(),
        restrictionSummary: {
          revokedSessionCount: restriction.revokedSessionCount,
          pausedPushEndpointCount: restriction.pausedPushEndpointCount,
          hiddenPostCount: restriction.hiddenContent.postCount,
          hiddenCommentCount: restriction.hiddenContent.commentCount,
          closedChatRoomCount: restriction.closedChatRoomCount,
        },
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    return {
      success: true,
      ...state,
    };
  },
);

const cancelAccountDeletion = onCall(
  callableOptions,
  async (request) => {
    const uid = requireAuthenticatedUid(request);
    requireRecentAuthentication(request);

    const database = getFirestore();
    const requestReference = deletionRequestRef(uid, database);
    const accountReference = lifecycleRef(uid, database);

    const cancellation = await database.runTransaction(
      async (transaction) => {
        const snapshot = await transaction.get(requestReference);
        const data = snapshot.data() || {};
        const deadline = Number(
          (
            data.deletionEligibleAt ||
            data.cancellationDeadlineAt
          )?.toMillis?.() || 0,
        );

        if (data.status === "cancelled") {
          return { changed: false };
        }

        if (
          ![
            "pending_deletion",
            "pending_confirmation",
            "scheduled",
          ].includes(data.status)
        ) {
          throw new HttpsError(
            "failed-precondition",
            "No cancellable deletion request exists.",
            { reason: "deletion_request_not_cancellable" },
          );
        }

        if (!deadline || deadline <= Date.now()) {
          throw new HttpsError(
            "failed-precondition",
            "The cancellation period has ended.",
            { reason: "deletion_window_closed" },
          );
        }

        transaction.set(
          requestReference,
          {
            status: "cancelled",
            cancelledAt: FieldValue.serverTimestamp(),
            cancelledBy: "owner_sign_in",
            processingStartedAt: FieldValue.delete(),
            processingLeaseUntil: FieldValue.delete(),
            lastProcessingError: FieldValue.delete(),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
        transaction.set(
          accountReference,
          {
            uid,
            status: "active",
            deletionRequestId: FieldValue.delete(),
            deletionRequestedAt: FieldValue.delete(),
            deletionEligibleAt: FieldValue.delete(),
            deletionCancelledAt: FieldValue.serverTimestamp(),
            schemaVersion: 2,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
        transaction.set(database.collection('billing_accounts').doc(uid), { deletionRequested: false }, { merge: true });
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

        return { changed: true };
      },
    );

    const restored = await restoreAccountAfterCancellation(uid);

    return {
      success: true,
      status: "active",
      changed: cancellation.changed,
      restoredPushEndpointCount: restored.restoredPushEndpointCount,
      restoredPostCount: restored.restoredContent.postCount,
      restoredCommentCount: restored.restoredContent.commentCount,
    };
  },
);

async function recursiveDeleteReferences(references) {
  const database = getFirestore();
  let deletedCount = 0;

  for (const reference of references) {
    await database.recursiveDelete(reference);
    deletedCount += 1;
  }

  return deletedCount;
}

async function collectOwnedReferences(uid) {
  const database = getFirestore();
  const references = new Map();

  // V2 messages/events contain attributed identifiers. Remove the whole shared v2
  // session on deletion rather than leaving identifiers in nested event copies.
  const sessions = await database.collection("conversation_sessions")
    .where("participants", "array-contains", uid).get();
  sessions.docs.forEach(snapshot => references.set(snapshot.ref.path, snapshot.ref));
  for (const duration of require("./conversation.logic").DURATIONS) {
    const reference = database.doc(`conversation_match_pools/${duration}/members/${uid}`);
    references.set(reference.path, reference);
    const e2eeReference = database.doc(`conversation_match_pools/${duration}/e2ee_members/${uid}`);
    references.set(e2eeReference.path, e2eeReference);
    const productReference = database.doc(`conversation_match_pools/product_${duration}/e2ee_members/${uid}`);
    references.set(productReference.path, productReference);
  }

  for (const [collectionName, fields] of OWNED_DOCUMENT_QUERIES) {
    for (const field of fields) {
      const snapshot = await database
        .collection(collectionName)
        .where(field, "==", uid)
        .get();

      snapshot.docs.forEach((documentSnapshot) => {
        references.set(documentSnapshot.ref.path, documentSnapshot.ref);
      });
    }
  }

  for (const [collectionGroupName, field] of OWNED_COLLECTION_GROUP_QUERIES) {
    const snapshot = await database
      .collectionGroup(collectionGroupName)
      .where(field, "==", uid)
      .get();

    snapshot.docs.forEach((documentSnapshot) => {
      references.set(documentSnapshot.ref.path, documentSnapshot.ref);
    });
  }

  return Array.from(references.values());
}

async function scrubSharedAccountReferences(uid) {
  const database = getFirestore();
  const updates = new Map();

  function mergeUpdate(reference, update) {
    const existing = updates.get(reference.path) || {
      reference,
      data: {},
    };

    Object.assign(existing.data, update);
    updates.set(reference.path, existing);
  }

  for (const [collectionName, fields] of SHARED_DOCUMENT_QUERIES) {
    for (const field of fields) {
      const snapshot = await database
        .collection(collectionName)
        .where(field, "==", uid)
        .get();

      snapshot.docs.forEach((documentSnapshot) => {
        mergeUpdate(documentSnapshot.ref, {
          [field]: null,
          [`${field}Deleted`]: true,
          status: "ended",
          endedReason: "account_deleted",
          deletedParticipantAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      });
    }
  }

  for (const [collectionName, fields] of SHARED_ARRAY_QUERIES) {
    for (const field of fields) {
      const snapshot = await database
        .collection(collectionName)
        .where(field, "array-contains", uid)
        .get();

      snapshot.docs.forEach((documentSnapshot) => {
        mergeUpdate(documentSnapshot.ref, {
          [field]: FieldValue.arrayRemove(uid),
          deletedParticipant: true,
          status: "ended",
          endedReason: "account_deleted",
          deletedParticipantAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      });
    }
  }

  const entries = Array.from(updates.values());

  for (let offset = 0; offset < entries.length; offset += 400) {
    const batch = database.batch();

    entries.slice(offset, offset + 400).forEach(({ reference, data }) => {
      batch.set(reference, data, { merge: true });
    });

    await batch.commit();
  }

  return entries.length;
}

// Privacy cleanup for documents created while Synced Contacts was in testing.
// The user-facing feature and its callable endpoints are no longer active.
async function scrubLegacyContactDiscoveryReferences(uid) {
  const database = getFirestore();
  const snapshot = await database
    .collection("contact_discovery_index")
    .where("uids", "array-contains", uid)
    .get();

  for (let offset = 0; offset < snapshot.docs.length; offset += 400) {
    const batch = database.batch();

    snapshot.docs.slice(offset, offset + 400).forEach((documentSnapshot) => {
      const remainingUids = (Array.isArray(documentSnapshot.data()?.uids)
        ? documentSnapshot.data().uids
        : [])
        .map((value) => String(value || "").trim())
        .filter((value) => value && value !== uid);

      if (!remainingUids.length) {
        batch.delete(documentSnapshot.ref);
        return;
      }

      batch.set(documentSnapshot.ref, {
        uids: remainingUids,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    });

    await batch.commit();
  }

  return snapshot.size;
}

async function deleteDirectUserDocuments(uid) {
  const database = getFirestore();
  const references = DIRECT_USER_DOCUMENT_COLLECTIONS.map(
    (collectionName) => database.collection(collectionName).doc(uid),
  );

  return recursiveDeleteReferences(references);
}

async function deleteStorageData(uid) {
  const bucket = getStorage().bucket();
  let deletedPrefixCount = 0;

  for (const buildPrefix of STORAGE_PREFIX_BUILDERS) {
    await bucket.deleteFiles({
      prefix: buildPrefix(uid),
      force: true,
    });
    deletedPrefixCount += 1;
  }

  return deletedPrefixCount;
}

async function deleteAuthenticationUser(uid) {
  try {
    await getAuth().deleteUser(uid);
  } catch (error) {
    if (error?.code !== "auth/user-not-found") {
      throw error;
    }
  }
}

async function deleteAccountData(uid) {
  await require('./billing.functions').stopBillingForDeletion(uid, { final: true });
  const ownedReferences = await collectOwnedReferences(uid);
  const [
    ownedDocumentCount,
    directDocumentCount,
    storagePrefixCount,
    scrubbedSharedDocumentCount,
    scrubbedContactDiscoveryCount,
  ] =
    await Promise.all([
      recursiveDeleteReferences(ownedReferences),
      deleteDirectUserDocuments(uid),
      deleteStorageData(uid),
      scrubSharedAccountReferences(uid),
      scrubLegacyContactDiscoveryReferences(uid),
      getDatabase().ref(`status/${uid}`).remove(),
    ]);

  await deleteAuthenticationUser(uid);

  return {
    ownedDocumentCount,
    directDocumentCount,
    storagePrefixCount,
    scrubbedSharedDocumentCount,
    scrubbedContactDiscoveryCount,
  };
}

async function claimDeletionRequest(snapshot) {
  const database = getFirestore();
  const reference = snapshot.ref;

  return database.runTransaction(async (transaction) => {
    const currentSnapshot = await transaction.get(reference);
    const data = currentSnapshot.data() || {};
    const deadline = Number(data.deletionEligibleAt?.toMillis?.() || 0);
    const leaseUntil = Number(data.processingLeaseUntil?.toMillis?.() || 0);
    const now = Date.now();

    if (
      !isPendingDeletion(data) ||
      !deadline ||
      deadline > now ||
      leaseUntil > now
    ) {
      return null;
    }

    transaction.set(
      reference,
      {
        processingStartedAt: FieldValue.serverTimestamp(),
        processingLeaseUntil: Timestamp.fromMillis(
          now + PROCESSING_LEASE_MS,
        ),
        processingAttempts: FieldValue.increment(1),
        lastProcessingError: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    transaction.set(
      lifecycleRef(snapshot.id, database),
      {
        status: "processing_deletion",
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    return {
      uid: snapshot.id,
      requestId: String(data.requestId || snapshot.id),
      requestedAt: data.requestedAt || null,
      deletionEligibleAt: data.deletionEligibleAt,
    };
  });
}

async function releaseFailedDeletion(claim, error) {
  const database = getFirestore();
  const requestReference = deletionRequestRef(claim.uid, database);

  await Promise.all([
    requestReference.set(
      {
        processingLeaseUntil: FieldValue.delete(),
        lastProcessingError: String(error?.code || "processing_failed")
          .slice(0, 120),
        lastProcessingFailedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    ),
    lifecycleRef(claim.uid, database).set(
      {
        status: "pending_deletion",
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    ),
  ]);
}

async function completeDeletion(claim, summary) {
  const database = getFirestore();
  const tombstoneReference = database
    .collection(DELETION_TOMBSTONES_COLLECTION)
    .doc(claim.requestId);
  const batch = database.batch();

  batch.set(tombstoneReference, {
    requestId: claim.requestId,
    uidHash: createUidDigest(claim.uid),
    status: "completed",
    requestedAt: claim.requestedAt,
    deletionEligibleAt: claim.deletionEligibleAt,
    completedAt: FieldValue.serverTimestamp(),
    deleteAfter: Timestamp.fromMillis(
      Date.now() + TOMBSTONE_RETENTION_MS,
    ),
    summary,
    schemaVersion: 1,
  });
  batch.delete(deletionRequestRef(claim.uid, database));
  batch.delete(lifecycleRef(claim.uid, database));

  await batch.commit();
}

async function processDeletionSnapshot(snapshot) {
  const claim = await claimDeletionRequest(snapshot);

  if (!claim) {
    return false;
  }

  try {
    const summary = await deleteAccountData(claim.uid);
    await completeDeletion(claim, summary);

    logger.info("Account deletion completed.", {
      requestId: claim.requestId,
      uidHash: createUidDigest(claim.uid),
      ...summary,
    });

    return true;
  } catch (error) {
    logger.error("Account deletion processing failed.", {
      requestId: claim.requestId,
      uidHash: createUidDigest(claim.uid),
      errorCode: error?.code || "unknown",
      errorMessage: String(error?.message || error || ""),
    });

    await releaseFailedDeletion(claim, error);
    return false;
  }
}

const processExpiredAccountDeletions = onSchedule(
  schedulerOptions,
  async () => {
    const snapshot = await getFirestore()
      .collection(DELETION_REQUESTS_COLLECTION)
      .where("status", "==", "pending_deletion")
      .where("deletionEligibleAt", "<=", Timestamp.now())
      .limit(PROCESSING_BATCH_SIZE)
      .get();

    let completedCount = 0;

    for (const documentSnapshot of snapshot.docs) {
      if (await processDeletionSnapshot(documentSnapshot)) {
        completedCount += 1;
      }
    }

    logger.info("Expired account deletion pass completed.", {
      candidateCount: snapshot.size,
      completedCount,
    });
  },
);

module.exports = {
  ACCOUNT_DELETION_RESTRICTION_REASON,
  DELETION_WINDOW_DAYS,
  cancelAccountDeletion,
  processExpiredAccountDeletions,
  requestAccountDeletion,
};
