"use strict";

const crypto = require("node:crypto");

const {
  HttpsError,
  onCall,
} = require("firebase-functions/v2/https");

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
  logger,
} = require("firebase-functions");

const {
  isAccountDeactivated,
  requireActiveAuthenticatedRequest,
} = require("./account_state_guard");

const {
  SECURITY_ALERT_TYPES,
  createSecurityAlert,
} = require("./security_alert_engine");

const {
  MAX_RECOVERY_CONTACTS,
  REQUIRED_RECOVERY_APPROVALS,
  RECOVERY_CONTACT_COOLDOWN_MS,
  RECOVERY_CONTACT_DECISIONS,
  RECOVERY_CONTACT_REQUEST_TTL_MS,
  RECOVERY_CONTACT_STATUSES,
  createProfileUsernameCandidates,
  createRecoveryContactId,
  isLegacyHashedProfileUsername,
  isUsableRecoveryContact,
  normalizeRecoveryContactIdentifier,
  normalizeUid,
  normalizeUsername,
  sanitizeContactProfile,
  summarizeRecoveryContactDecisions,
} = require("./recovery_contacts.logic");

const REGION = "us-central1";
const CONTACTS_COLLECTION = "account_recovery_contacts";
const APPROVALS_COLLECTION = "account_recovery_contact_approvals";
const CASES_COLLECTION = "account_recovery_cases";
const RATE_LIMITS_COLLECTION = "account_recovery_contact_rate_limits";
const SECURITY_ALERT_USERS = "user_security_alerts";
const PROFILE_COLLECTION = "users_profile";
const IDENTITY_INDEX_COLLECTION = "account_identity_index";
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RECENT_AUTH_SECONDS = 5 * 60;
const INVITE_LOOKUP_DAILY_LIMIT = 20;
const INVITE_DAILY_LIMIT = 5;
const DECISION_DAILY_LIMIT = 20;

const RECOVERY_CONTACTS_ENFORCE_APP_CHECK = defineBoolean(
  "RECOVERY_CONTACTS_ENFORCE_APP_CHECK",
  { default: false },
);

const callableOptions = {
  region: REGION,
  timeoutSeconds: 30,
  memory: "256MiB",
  enforceAppCheck: RECOVERY_CONTACTS_ENFORCE_APP_CHECK,
};

function timestampMillis(value) {
  return typeof value?.toMillis === "function" ? value.toMillis() : 0;
}

function isOpenRecoveryRelationship(data = {}, now = Date.now()) {
  if (data.status === RECOVERY_CONTACT_STATUSES.ACTIVE) {
    return true;
  }

  return data.status === RECOVERY_CONTACT_STATUSES.INVITED &&
    timestampMillis(data.inviteExpiresAt) > now;
}

function normalizeCaseId(value) {
  const caseId = String(value || "").trim();
  return /^[A-Za-z0-9_-]{20,80}$/.test(caseId) ? caseId : "";
}

function approvalDocumentId(caseId, contactUid) {
  const normalizedCaseId = normalizeCaseId(caseId);
  const normalizedContactUid = normalizeUid(contactUid);

  if (!normalizedCaseId || !normalizedContactUid) {
    return "";
  }

  return crypto
    .createHash("sha256")
    .update(`recovery-contact-approval:${normalizedCaseId}:${normalizedContactUid}`)
    .digest("hex");
}

function requireRecentAuthentication(request) {
  const authTime = Number(request.auth?.token?.auth_time || 0);
  const nowSeconds = Math.floor(Date.now() / 1000);

  if (!authTime || nowSeconds - authTime > RECENT_AUTH_SECONDS) {
    throw new HttpsError(
      "failed-precondition",
      "Recent authentication is required.",
      { reason: "recent-auth-required" },
    );
  }
}

async function claimDailyLimit(uid, action, maximum) {
  const day = new Date().toISOString().slice(0, 10);
  const documentId = crypto
    .createHash("sha256")
    .update(`recovery-contact-rate:${uid}:${action}:${day}`)
    .digest("hex");
  const ref = getFirestore().collection(RATE_LIMITS_COLLECTION).doc(documentId);
  const deleteAfter = Timestamp.fromMillis(Date.now() + 3 * 24 * 60 * 60 * 1000);

  return getFirestore().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const count = Number(snapshot.data()?.count || 0) + 1;

    if (count > maximum) {
      return false;
    }

    transaction.set(ref, {
      uid,
      action,
      day,
      count,
      updatedAt: FieldValue.serverTimestamp(),
      deleteAfter,
    }, { merge: true });

    return true;
  });
}

async function loadProfileMap(uids) {
  const normalizedUids = Array.from(new Set(
    uids.map(normalizeUid).filter(Boolean),
  ));
  const references = normalizedUids.map(
    (uid) => getFirestore().collection(PROFILE_COLLECTION).doc(uid),
  );
  const snapshots = references.length
    ? await getFirestore().getAll(...references)
    : [];
  const profiles = new Map();

  snapshots.forEach((snapshot) => {
    profiles.set(
      snapshot.id,
      sanitizeContactProfile(snapshot.id, snapshot.data() || {}),
    );
  });

  normalizedUids.forEach((uid) => {
    if (!profiles.has(uid)) {
      profiles.set(uid, sanitizeContactProfile(uid));
    }
  });

  return profiles;
}

function serializeRelationship(documentSnapshot, viewerUid, profiles, now) {
  const data = documentSnapshot.data() || {};
  const ownerUid = normalizeUid(data.ownerUid);
  const contactUid = normalizeUid(data.contactUid);
  const otherUid = viewerUid === ownerUid ? contactUid : ownerUid;
  const eligibleAt = timestampMillis(data.eligibleAt);

  return {
    id: documentSnapshot.id,
    role: viewerUid === ownerUid ? "owner" : "contact",
    status: String(data.status || RECOVERY_CONTACT_STATUSES.INVITED),
    profile: profiles.get(otherUid) || sanitizeContactProfile(otherUid),
    usable: isUsableRecoveryContact(data, now),
    eligibleAt: eligibleAt ? new Date(eligibleAt).toISOString() : null,
    inviteExpiresAt: timestampMillis(data.inviteExpiresAt)
      ? new Date(timestampMillis(data.inviteExpiresAt)).toISOString()
      : null,
    createdAt: timestampMillis(data.createdAt)
      ? new Date(timestampMillis(data.createdAt)).toISOString()
      : null,
  };
}

async function bumpRecoveryContactRevision(uids, batch = null) {
  const database = getFirestore();
  const writer = batch || database.batch();

  Array.from(new Set(uids.map(normalizeUid).filter(Boolean))).forEach((uid) => {
    writer.set(database.collection(SECURITY_ALERT_USERS).doc(uid), {
      recoveryContactsRevision: FieldValue.increment(1),
      recoveryContactsUpdatedAt: FieldValue.serverTimestamp(),
      recoveryMethodsRevision: FieldValue.increment(1),
      recoveryMethodsUpdatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  });

  if (!batch) {
    await writer.commit();
  }
}

async function recordContactAlertSafely({ uid, type, sourceEventId, metadata = {} }) {
  try {
    await createSecurityAlert({
      uid,
      type,
      sourceEventId,
      metadata,
    });
  } catch (error) {
    logger.warn("Recovery contact security alert could not be recorded.", {
      uid,
      type,
      errorCode: String(error?.code || "unknown").slice(0, 100),
    });
  }
}

async function findCandidateByIdentifier(value) {
  const identifier = normalizeRecoveryContactIdentifier(value);

  if (!identifier) {
    return null;
  }

  let profileSnapshot = null;
  let userRecord = null;

  if (identifier.type === "email") {
    userRecord = await getAuth()
      .getUserByEmail(identifier.value)
      .catch(() => null);

    if (userRecord) {
      profileSnapshot = await getFirestore()
        .collection(PROFILE_COLLECTION)
        .doc(userRecord.uid)
        .get();
    }
  } else {
    const indexSnapshot = await getFirestore()
      .collection(IDENTITY_INDEX_COLLECTION)
      .doc(identifier.value)
      .get();
    const indexedUid = normalizeUid(indexSnapshot.data()?.uid);

    if (indexedUid) {
      [userRecord, profileSnapshot] = await Promise.all([
        getAuth().getUser(indexedUid).catch(() => null),
        getFirestore().collection(PROFILE_COLLECTION).doc(indexedUid).get(),
      ]);
    } else {
      const snapshot = await getFirestore()
        .collection(PROFILE_COLLECTION)
        .where("username", "==", identifier.value)
        .limit(2)
        .get();

      if (snapshot.size !== 1) {
        return null;
      }

      profileSnapshot = snapshot.docs[0];
      userRecord = await getAuth()
        .getUser(profileSnapshot.id)
        .catch(() => null);
    }
  }

  if (
    !userRecord ||
    userRecord.disabled ||
    (!userRecord.emailVerified && !userRecord.phoneNumber) ||
    await isAccountDeactivated(userRecord.uid)
  ) {
    return null;
  }

  const canonicalIdentity = await ensureCanonicalProfileUsername(
    userRecord.uid,
    userRecord,
  );

  return {
    uid: userRecord.uid,
    profile: sanitizeContactProfile(
      userRecord.uid,
      canonicalIdentity.profile || profileSnapshot?.data() || {},
    ),
  };
}

async function ensureCanonicalProfileUsername(uid, suppliedUserRecord = null) {
  const normalizedUid = normalizeUid(uid);

  if (!normalizedUid) {
    throw new HttpsError("invalid-argument", "A valid account is required.");
  }

  const userRecord = suppliedUserRecord || await getAuth().getUser(normalizedUid);
  const database = getFirestore();
  const profileRef = database.collection(PROFILE_COLLECTION).doc(normalizedUid);

  return database.runTransaction(async (transaction) => {
    const profileSnapshot = await transaction.get(profileRef);
    const profile = profileSnapshot.data() || {};
    const previousUsername = normalizeUsername(profile.username);
    const candidates = createProfileUsernameCandidates({
      displayName: profile.name || profile.displayName || userRecord.displayName,
      email: userRecord.email,
      preferredUsername: profile.username,
      uid: normalizedUid,
    });
    const indexReferences = candidates.map((username) =>
      database.collection(IDENTITY_INDEX_COLLECTION).doc(username));
    const previousIndexRef = previousUsername &&
      isLegacyHashedProfileUsername(previousUsername) &&
      !candidates.includes(previousUsername)
      ? database.collection(IDENTITY_INDEX_COLLECTION).doc(previousUsername)
      : null;
    const indexSnapshots = [];

    for (const reference of indexReferences) {
      indexSnapshots.push(await transaction.get(reference));
    }

    const previousIndexSnapshot = previousIndexRef
      ? await transaction.get(previousIndexRef)
      : null;

    const availableIndex = indexSnapshots.findIndex((snapshot) => {
      const ownerUid = normalizeUid(snapshot.data()?.uid);
      return !snapshot.exists || ownerUid === normalizedUid;
    });

    if (availableIndex < 0) {
      throw new HttpsError(
        "resource-exhausted",
        "A unique VibeLink username could not be allocated.",
      );
    }

    const username = candidates[availableIndex];
    const indexRef = indexReferences[availableIndex];
    const indexSnapshot = indexSnapshots[availableIndex];

    transaction.set(indexRef, {
      uid: normalizedUid,
      username,
      updatedAt: FieldValue.serverTimestamp(),
      createdAt: indexSnapshot.data()?.createdAt || FieldValue.serverTimestamp(),
      schemaVersion: 1,
    }, { merge: true });
    transaction.set(profileRef, {
      username,
      usernameUpdatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    if (
      previousIndexRef &&
      previousIndexSnapshot?.exists &&
      normalizeUid(previousIndexSnapshot.data()?.uid) === normalizedUid
    ) {
      transaction.delete(previousIndexRef);
    }

    return {
      username,
      profile: {
        ...profile,
        username,
      },
    };
  });
}

const ensureProfileUsername = onCall(
  callableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    const userRecord = await getAuth().getUser(uid);
    const isRegisteredAccount = userRecord.providerData?.some(
      (provider) => provider.providerId !== "anonymous",
    );

    if (!isRegisteredAccount || (!userRecord.emailVerified && !userRecord.phoneNumber)) {
      throw new HttpsError(
        "failed-precondition",
        "A verified VibeLink account is required.",
      );
    }

    const identity = await ensureCanonicalProfileUsername(uid, userRecord);

    return {
      username: identity.username,
    };
  },
);

async function loadOwnerRelationships(ownerUid) {
  const snapshot = await getFirestore()
    .collection(CONTACTS_COLLECTION)
    .where("ownerUid", "==", ownerUid)
    .limit(20)
    .get();

  const now = Date.now();
  return snapshot.docs.filter(
    (entry) => isOpenRecoveryRelationship(entry.data() || {}, now),
  );
}

async function getRecoveryContactAvailability(uid) {
  const ownerUid = normalizeUid(uid);

  if (!ownerUid) {
    return {
      available: false,
      activeCount: 0,
      required: REQUIRED_RECOVERY_APPROVALS,
    };
  }

  const relationships = await loadOwnerRelationships(ownerUid);
  const activeCount = relationships.filter(
    (entry) => isUsableRecoveryContact(entry.data() || {}),
  ).length;

  return {
    available: activeCount >= REQUIRED_RECOVERY_APPROVALS,
    activeCount,
    required: REQUIRED_RECOVERY_APPROVALS,
  };
}

async function prepareRecoveryContactCase({ caseId, ownerUid, reason, account }) {
  const normalizedCaseId = normalizeCaseId(caseId);
  const normalizedOwnerUid = normalizeUid(ownerUid);
  const now = Date.now();
  const relationships = await loadOwnerRelationships(normalizedOwnerUid);
  const eligible = relationships
    .filter((entry) => isUsableRecoveryContact(entry.data() || {}, now))
    .slice(0, MAX_RECOVERY_CONTACTS);

  if (!normalizedCaseId || !normalizedOwnerUid || eligible.length < REQUIRED_RECOVERY_APPROVALS) {
    throw new HttpsError(
      "failed-precondition",
      "At least two active recovery contacts are required.",
    );
  }

  const expiresAt = Timestamp.fromMillis(now + RECOVERY_CONTACT_REQUEST_TTL_MS);
  const decisions = {};
  const approvalWrites = [];

  eligible.forEach((relationship) => {
    const contactUid = normalizeUid(relationship.data()?.contactUid);
    const approvalId = approvalDocumentId(normalizedCaseId, contactUid);
    decisions[contactUid] = RECOVERY_CONTACT_DECISIONS.PENDING;
    approvalWrites.push({
      id: approvalId,
      contactUid,
      data: {
        approvalId,
        caseId: normalizedCaseId,
        ownerUid: normalizedOwnerUid,
        contactUid,
        relationshipId: relationship.id,
        reason: String(reason || "forgot_password").slice(0, 80),
        account: account || null,
        status: RECOVERY_CONTACT_DECISIONS.PENDING,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        expiresAt,
        deleteAfter: Timestamp.fromMillis(now + 7 * 24 * 60 * 60 * 1000),
        schemaVersion: 1,
      },
    });
  });

  return {
    caseId: normalizedCaseId,
    ownerUid: normalizedOwnerUid,
    contactCount: eligible.length,
    decisions,
    expiresAt,
    approvalWrites,
  };
}

function writeRecoveryContactApprovals(batch, request) {
  if (!batch || !Array.isArray(request?.approvalWrites)) {
    throw new TypeError("A recovery contact batch is required.");
  }

  request.approvalWrites.forEach((approval) => {
    batch.set(
      getFirestore().collection(APPROVALS_COLLECTION).doc(approval.id),
      approval.data,
    );
  });
}

async function notifyRecoveryContactCaseStarted(request) {
  await Promise.all((request?.approvalWrites || []).map((approval) => {
    return recordContactAlertSafely({
      uid: approval.contactUid,
      type: SECURITY_ALERT_TYPES.RECOVERY_CONTACT_APPROVAL_REQUESTED,
      sourceEventId: `recovery-contact-request:${request.caseId}`,
      metadata: {
        caseId: request.caseId,
        ownerUid: request.ownerUid,
      },
    });
  }));
}

const getRecoveryContactsOverview = onCall(
  callableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    const [
      ownedSnapshot,
      incomingSnapshot,
      approvalsSnapshot,
      securitySnapshot,
    ] = await Promise.all([
      getFirestore().collection(CONTACTS_COLLECTION)
        .where("ownerUid", "==", uid)
        .limit(20)
        .get(),
      getFirestore().collection(CONTACTS_COLLECTION)
        .where("contactUid", "==", uid)
        .limit(20)
        .get(),
      getFirestore().collection(APPROVALS_COLLECTION)
        .where("contactUid", "==", uid)
        .where("status", "==", RECOVERY_CONTACT_DECISIONS.PENDING)
        .limit(20)
        .get(),
      getFirestore().collection(SECURITY_ALERT_USERS).doc(uid).get(),
    ]);
    const now = Date.now();
    const owned = ownedSnapshot.docs.filter(
      (entry) => isOpenRecoveryRelationship(entry.data() || {}, now),
    );
    const incoming = incomingSnapshot.docs.filter(
      (entry) => isOpenRecoveryRelationship(entry.data() || {}, now),
    );
    const approvals = approvalsSnapshot.docs.filter(
      (entry) => timestampMillis(entry.data()?.expiresAt) > now,
    );
    const relatedUids = [
      ...owned.map((entry) => entry.data()?.contactUid),
      ...incoming.map((entry) => entry.data()?.ownerUid),
      ...approvals.map((entry) => entry.data()?.ownerUid),
    ];
    const profiles = await loadProfileMap(relatedUids);
    const activeCount = owned.filter(
      (entry) => isUsableRecoveryContact(entry.data() || {}, now),
    ).length;

    return {
      contacts: owned.map((entry) => serializeRelationship(entry, uid, profiles, now)),
      incomingInvites: incoming
        .filter((entry) => entry.data()?.status === RECOVERY_CONTACT_STATUSES.INVITED)
        .map((entry) => serializeRelationship(entry, uid, profiles, now)),
      servingFor: incoming
        .filter((entry) => entry.data()?.status === RECOVERY_CONTACT_STATUSES.ACTIVE)
        .map((entry) => serializeRelationship(entry, uid, profiles, now)),
      approvalRequests: approvals.map((entry) => {
        const data = entry.data() || {};
        const ownerUid = normalizeUid(data.ownerUid);
        return {
          id: entry.id,
          caseId: normalizeCaseId(data.caseId),
          reason: String(data.reason || "forgot_password"),
          profile: profiles.get(ownerUid) || sanitizeContactProfile(ownerUid),
          expiresAt: new Date(timestampMillis(data.expiresAt)).toISOString(),
        };
      }),
      summary: {
        activeCount,
        totalCount: owned.length,
        maximum: MAX_RECOVERY_CONTACTS,
        required: REQUIRED_RECOVERY_APPROVALS,
        ready: activeCount >= REQUIRED_RECOVERY_APPROVALS,
        cooldownDays: Math.ceil(RECOVERY_CONTACT_COOLDOWN_MS / (24 * 60 * 60 * 1000)),
      },
      revision: Number(securitySnapshot.data()?.recoveryContactsRevision || 0),
      generatedAt: new Date().toISOString(),
    };
  },
);

const inviteRecoveryContact = onCall(
  callableOptions,
  async (request) => {
    const ownerUid = await requireActiveAuthenticatedRequest(request);
    requireRecentAuthentication(request);

    if (!await claimDailyLimit(
      ownerUid,
      "invite_lookup",
      INVITE_LOOKUP_DAILY_LIMIT,
    )) {
      throw new HttpsError(
        "resource-exhausted",
        "Too many recovery contact searches were attempted today.",
      );
    }

    const candidate = await findCandidateByIdentifier(
      request.data?.identifier ?? request.data?.username,
    );

    if (!candidate || candidate.uid === ownerUid) {
      throw new HttpsError(
        "not-found",
        "That eligible VibeLink account could not be found.",
      );
    }

    if (!await claimDailyLimit(ownerUid, "invite", INVITE_DAILY_LIMIT)) {
      throw new HttpsError(
        "resource-exhausted",
        "Too many recovery contact invitations were sent today.",
      );
    }

    const relationshipId = createRecoveryContactId(ownerUid, candidate.uid);
    const ref = getFirestore().collection(CONTACTS_COLLECTION).doc(relationshipId);
    const ownerRelationshipsQuery = getFirestore()
      .collection(CONTACTS_COLLECTION)
      .where("ownerUid", "==", ownerUid)
      .limit(20);
    const now = Date.now();

    await getFirestore().runTransaction(async (transaction) => {
      const [currentSnapshot, ownerSnapshot, relationshipsSnapshot] = await Promise.all([
        transaction.get(ref),
        transaction.get(
          getFirestore().collection(SECURITY_ALERT_USERS).doc(ownerUid),
        ),
        transaction.get(ownerRelationshipsQuery),
      ]);
      const current = currentSnapshot.data() || {};
      const activeRelationships = relationshipsSnapshot.docs.filter(
        (entry) => isOpenRecoveryRelationship(entry.data() || {}, now),
      );

      if (activeRelationships.length >= MAX_RECOVERY_CONTACTS) {
        throw new HttpsError(
          "failed-precondition",
          "You already have the maximum number of recovery contacts.",
        );
      }

      if (isOpenRecoveryRelationship(current, now)) {
        throw new HttpsError(
          "already-exists",
          "This recovery contact is already configured or invited.",
        );
      }

      transaction.set(ref, {
        relationshipId,
        ownerUid,
        contactUid: candidate.uid,
        status: RECOVERY_CONTACT_STATUSES.INVITED,
        invitedAt: FieldValue.serverTimestamp(),
        inviteExpiresAt: Timestamp.fromMillis(now + INVITE_TTL_MS),
        acceptedAt: null,
        eligibleAt: null,
        updatedAt: FieldValue.serverTimestamp(),
        createdAt: current.createdAt || FieldValue.serverTimestamp(),
        schemaVersion: 1,
      }, { merge: true });
      transaction.set(
        getFirestore().collection(SECURITY_ALERT_USERS).doc(ownerUid),
        {
          recoveryContactsRevision: Number(
            ownerSnapshot.data()?.recoveryContactsRevision || 0,
          ) + 1,
          recoveryContactsUpdatedAt: FieldValue.serverTimestamp(),
          recoveryMethodsRevision: FieldValue.increment(1),
          recoveryMethodsUpdatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      transaction.set(
        getFirestore().collection(SECURITY_ALERT_USERS).doc(candidate.uid),
        {
          recoveryContactsRevision: FieldValue.increment(1),
          recoveryContactsUpdatedAt: FieldValue.serverTimestamp(),
          recoveryMethodsRevision: FieldValue.increment(1),
          recoveryMethodsUpdatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    });

    await recordContactAlertSafely({
      uid: candidate.uid,
      type: SECURITY_ALERT_TYPES.RECOVERY_CONTACT_INVITED,
      sourceEventId: `recovery-contact-invite:${relationshipId}`,
      metadata: { relationshipId, ownerUid },
    });

    return {
      invited: true,
      relationshipId,
      contact: candidate.profile,
      expiresAt: new Date(now + INVITE_TTL_MS).toISOString(),
    };
  },
);

const respondToRecoveryContactInvite = onCall(
  callableOptions,
  async (request) => {
    const contactUid = await requireActiveAuthenticatedRequest(request);
    requireRecentAuthentication(request);
    const relationshipId = String(request.data?.relationshipId || "").trim();
    const decision = request.data?.decision === "accept"
      ? "accept"
      : request.data?.decision === "decline"
        ? "decline"
        : "";

    if (!/^[a-f0-9]{64}$/.test(relationshipId) || !decision) {
      throw new HttpsError("invalid-argument", "A valid invitation decision is required.");
    }

    const ref = getFirestore().collection(CONTACTS_COLLECTION).doc(relationshipId);
    const now = Date.now();
    const result = await getFirestore().runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      const data = snapshot.data() || {};

      if (
        !snapshot.exists ||
        data.contactUid !== contactUid ||
        data.status !== RECOVERY_CONTACT_STATUSES.INVITED ||
        timestampMillis(data.inviteExpiresAt) <= now
      ) {
        throw new HttpsError(
          "failed-precondition",
          "This recovery contact invitation is no longer active.",
        );
      }

      const accepted = decision === "accept";
      transaction.set(ref, {
        status: accepted
          ? RECOVERY_CONTACT_STATUSES.ACTIVE
          : RECOVERY_CONTACT_STATUSES.DECLINED,
        acceptedAt: accepted ? FieldValue.serverTimestamp() : null,
        eligibleAt: accepted
          ? Timestamp.fromMillis(now + RECOVERY_CONTACT_COOLDOWN_MS)
          : null,
        respondedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      await bumpRecoveryContactRevision([data.ownerUid, contactUid], transaction);

      return { accepted, ownerUid: normalizeUid(data.ownerUid) };
    });

    if (result.accepted) {
      await recordContactAlertSafely({
        uid: result.ownerUid,
        type: SECURITY_ALERT_TYPES.RECOVERY_CONTACT_ACCEPTED,
        sourceEventId: `recovery-contact-accepted:${relationshipId}`,
        metadata: { relationshipId, contactUid },
      });
    }

    return {
      accepted: result.accepted,
      eligibleAt: result.accepted
        ? new Date(now + RECOVERY_CONTACT_COOLDOWN_MS).toISOString()
        : null,
    };
  },
);

const removeRecoveryContact = onCall(
  callableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    requireRecentAuthentication(request);
    const relationshipId = String(request.data?.relationshipId || "").trim();

    if (!/^[a-f0-9]{64}$/.test(relationshipId)) {
      throw new HttpsError("invalid-argument", "A valid recovery contact is required.");
    }

    const ref = getFirestore().collection(CONTACTS_COLLECTION).doc(relationshipId);
    const result = await getFirestore().runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      const data = snapshot.data() || {};
      const ownerUid = normalizeUid(data.ownerUid);
      const contactUid = normalizeUid(data.contactUid);

      if (!snapshot.exists || (uid !== ownerUid && uid !== contactUid)) {
        throw new HttpsError("permission-denied", "This recovery contact cannot be removed.");
      }

      transaction.set(ref, {
        status: RECOVERY_CONTACT_STATUSES.REMOVED,
        removedByUid: uid,
        removedAt: FieldValue.serverTimestamp(),
        eligibleAt: null,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      await bumpRecoveryContactRevision([ownerUid, contactUid], transaction);

      return { ownerUid, contactUid };
    });

    const otherUid = uid === result.ownerUid ? result.contactUid : result.ownerUid;
    await recordContactAlertSafely({
      uid: otherUid,
      type: SECURITY_ALERT_TYPES.RECOVERY_CONTACT_REMOVED,
      sourceEventId: `recovery-contact-removed:${relationshipId}:${uid}`,
      metadata: { relationshipId },
    });

    return { removed: true };
  },
);

const decideRecoveryContactApproval = onCall(
  callableOptions,
  async (request) => {
    const contactUid = await requireActiveAuthenticatedRequest(request);
    requireRecentAuthentication(request);

    if (!await claimDailyLimit(contactUid, "decision", DECISION_DAILY_LIMIT)) {
      throw new HttpsError("resource-exhausted", "Too many recovery decisions were submitted today.");
    }

    const caseId = normalizeCaseId(request.data?.caseId);
    const decision = request.data?.decision === "approve"
      ? RECOVERY_CONTACT_DECISIONS.APPROVED
      : request.data?.decision === "reject"
        ? RECOVERY_CONTACT_DECISIONS.REJECTED
        : "";
    const approvalId = approvalDocumentId(caseId, contactUid);

    if (!caseId || !decision || !approvalId) {
      throw new HttpsError("invalid-argument", "A valid recovery decision is required.");
    }

    const database = getFirestore();
    const approvalRef = database.collection(APPROVALS_COLLECTION).doc(approvalId);
    const caseRef = database.collection(CASES_COLLECTION).doc(caseId);
    const result = await database.runTransaction(async (transaction) => {
      const [approvalSnapshot, caseSnapshot] = await Promise.all([
        transaction.get(approvalRef),
        transaction.get(caseRef),
      ]);
      const approval = approvalSnapshot.data() || {};
      const recoveryCase = caseSnapshot.data() || {};
      const relationshipRef = database
        .collection(CONTACTS_COLLECTION)
        .doc(String(approval.relationshipId || "invalid"));
      const relationshipSnapshot = await transaction.get(relationshipRef);
      const relationship = relationshipSnapshot.data() || {};
      const now = Date.now();

      if (
        !approvalSnapshot.exists ||
        !caseSnapshot.exists ||
        approval.contactUid !== contactUid ||
        approval.caseId !== caseId ||
        approval.status !== RECOVERY_CONTACT_DECISIONS.PENDING ||
        timestampMillis(approval.expiresAt) <= now ||
        recoveryCase.selectedMethod !== "recovery_contacts" ||
        recoveryCase.status !== "pending_review" ||
        !isUsableRecoveryContact(relationship, now) ||
        relationship.ownerUid !== recoveryCase.uid ||
        relationship.contactUid !== contactUid
      ) {
        throw new HttpsError(
          "failed-precondition",
          "This recovery contact request is no longer active.",
        );
      }

      const decisions = {
        ...(recoveryCase.recoveryContactDecisions || {}),
        [contactUid]: decision,
      };
      const summary = summarizeRecoveryContactDecisions(
        decisions,
        recoveryCase.recoveryContactCount,
      );
      const status = summary.completed
        ? "approved"
        : summary.impossible
          ? "rejected"
          : "pending_review";
      const state = summary.completed
        ? "recovery_approved"
        : summary.impossible
          ? "recovery_rejected_or_escalated"
          : "review_pending";

      transaction.set(approvalRef, {
        status: decision,
        decidedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      transaction.set(caseRef, {
        recoveryContactDecisions: decisions,
        recoveryContactApprovalSummary: summary,
        status,
        state,
        reviewedAt: summary.completed || summary.impossible
          ? FieldValue.serverTimestamp()
          : null,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      await bumpRecoveryContactRevision([contactUid], transaction);

      return {
        ownerUid: normalizeUid(recoveryCase.uid),
        summary,
        status,
      };
    });

    if (result.status === "approved") {
      await recordContactAlertSafely({
        uid: result.ownerUid,
        type: SECURITY_ALERT_TYPES.RECOVERY_CONTACTS_APPROVED,
        sourceEventId: `recovery-contacts-approved:${caseId}`,
        metadata: { caseId },
      });
    }

    return {
      recorded: true,
      decision,
      status: result.status,
      summary: result.summary,
    };
  },
);

module.exports = {
  APPROVALS_COLLECTION,
  CONTACTS_COLLECTION,
  decideRecoveryContactApproval,
  ensureProfileUsername,
  getRecoveryContactAvailability,
  getRecoveryContactsOverview,
  inviteRecoveryContact,
  notifyRecoveryContactCaseStarted,
  prepareRecoveryContactCase,
  removeRecoveryContact,
  respondToRecoveryContactInvite,
  writeRecoveryContactApprovals,
};
