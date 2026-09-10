"use strict";

const {
  HttpsError,
  onCall,
} = require("firebase-functions/v2/https");
const {
  defineBoolean,
  defineSecret,
} = require("firebase-functions/params");
const {
  getAuth,
} = require("firebase-admin/auth");
const {
  FieldValue,
  getFirestore,
} = require("firebase-admin/firestore");
const {
  logger,
} = require("firebase-functions");
const {
  requireActiveAuthenticatedRequest,
} = require("./account_state_guard");
const {
  createContactIdentifierHash,
  extractContactIdentifiers,
  maskEmail,
  maskPhone,
  normalizeContactEmail,
  normalizeContactPhone,
} = require("./synced_contacts.logic");

const REGION = "us-central1";
const STATE_COLLECTION = "user_contact_sync";
const OWNER_INDEX_COLLECTION = "contact_discovery_owners";
const DISCOVERY_INDEX_COLLECTION = "contact_discovery_index";
const RATE_LIMIT_COLLECTION = "contact_sync_rate_limits";
const MAX_MATCHES = 100;
const MAX_SYNC_ATTEMPTS = 20;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;

const SECURITY_ALERT_HMAC_SECRET = defineSecret(
  "SECURITY_ALERT_HMAC_SECRET",
);
const CONTACT_SYNC_ENFORCE_APP_CHECK = defineBoolean(
  "CONTACT_SYNC_ENFORCE_APP_CHECK",
  { default: false },
);

const callableOptions = {
  region: REGION,
  timeoutSeconds: 45,
  memory: "256MiB",
  enforceAppCheck: CONTACT_SYNC_ENFORCE_APP_CHECK,
  secrets: [SECURITY_ALERT_HMAC_SECRET],
};

function safeText(value, maximum = 240) {
  return String(value ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maximum);
}

function serializeTimestamp(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function accountIsAvailable(lifecycle = {}) {
  const status = safeText(lifecycle.status || "active", 40).toLowerCase();
  return ![
    "deactivated",
    "pending_deletion",
    "processing_deletion",
    "deleted",
  ].includes(status);
}

function verifiedIdentifiers(userRecord, defaultCountry = undefined) {
  const emails = new Set();
  const phones = new Set();

  if (userRecord.emailVerified) {
    const email = normalizeContactEmail(userRecord.email);
    if (email) emails.add(email);
  }

  const primaryPhone = normalizeContactPhone(userRecord.phoneNumber, defaultCountry);
  if (primaryPhone) phones.add(primaryPhone);

  (userRecord.multiFactor?.enrolledFactors || []).forEach((factor) => {
    if (factor.factorId !== "phone") return;
    const phone = normalizeContactPhone(factor.phoneNumber, defaultCountry);
    if (phone) phones.add(phone);
  });

  return { emails: Array.from(emails), phones: Array.from(phones) };
}

function identifierEntries(identifiers, secret) {
  return [
    ...identifiers.emails.map((value) => ({
      type: "email",
      hash: createContactIdentifierHash(secret, "email", value),
    })),
    ...identifiers.phones.map((value) => ({
      type: "phone",
      hash: createContactIdentifierHash(secret, "phone", value),
    })),
  ].filter((entry) => entry.hash);
}

async function loadCountryCode(uid) {
  const snapshot = await getFirestore()
    .collection("user_settings")
    .doc(uid)
    .get();
  return safeText(snapshot.data()?.country_code, 2).toUpperCase();
}

async function synchronizeOwnerDiscoveryIndex(uid, enabled, userRecord = null) {
  const database = getFirestore();
  const ownerRef = database.collection(OWNER_INDEX_COLLECTION).doc(uid);
  const stateRef = database.collection(STATE_COLLECTION).doc(uid);
  const [countryCode, resolvedUser] = await Promise.all([
    loadCountryCode(uid),
    userRecord ? Promise.resolve(userRecord) : getAuth().getUser(uid),
  ]);
  const identifiers = verifiedIdentifiers(resolvedUser, countryCode);
  const entries = enabled
    ? identifierEntries(identifiers, SECURITY_ALERT_HMAC_SECRET.value())
    : [];
  const nextHashes = entries.map((entry) => entry.hash);

  await database.runTransaction(async (transaction) => {
    const ownerSnapshot = await transaction.get(ownerRef);
    const previousHashes = Array.isArray(ownerSnapshot.data()?.hashes)
      ? ownerSnapshot.data().hashes.map((value) => safeText(value, 64)).filter(Boolean)
      : [];
    const allHashes = Array.from(new Set([...previousHashes, ...nextHashes]));
    const indexRefs = allHashes.map((hash) => (
      database.collection(DISCOVERY_INDEX_COLLECTION).doc(hash)
    ));
    const indexSnapshots = indexRefs.length
      ? await transaction.getAll(...indexRefs)
      : [];
    const entryByHash = new Map(entries.map((entry) => [entry.hash, entry]));

    indexSnapshots.forEach((snapshot, index) => {
      const hash = allHashes[index];
      const current = snapshot.data() || {};
      const indexedUids = new Set(
        (Array.isArray(current.uids) ? current.uids : [])
          .map((value) => safeText(value, 128))
          .filter(Boolean),
      );
      const legacyUid = safeText(current.uid, 128);
      if (legacyUid) indexedUids.add(legacyUid);

      if (entryByHash.has(hash)) indexedUids.add(uid);
      else indexedUids.delete(uid);

      const reference = indexRefs[index];
      if (!indexedUids.size) {
        transaction.delete(reference);
        return;
      }

      transaction.set(reference, {
        uid: FieldValue.delete(),
        uids: Array.from(indexedUids),
        type: entryByHash.get(hash)?.type || safeText(current.type, 20),
        updatedAt: FieldValue.serverTimestamp(),
        schemaVersion: 2,
      }, { merge: true });
    });

    transaction.set(ownerRef, {
      uid,
      hashes: nextHashes,
      updatedAt: FieldValue.serverTimestamp(),
      schemaVersion: 2,
    }, { merge: true });
    transaction.set(stateRef, {
      uid,
      discoveryEnabled: Boolean(enabled),
      verifiedEmailAvailable: identifiers.emails.length > 0,
      verifiedPhoneAvailable: identifiers.phones.length > 0,
      updatedAt: FieldValue.serverTimestamp(),
      schemaVersion: 2,
    }, { merge: true });
  });

  return { identifiers, discoveryEnabled: Boolean(enabled) };
}

async function consumeSyncAttempt(uid) {
  const database = getFirestore();
  const reference = database.collection(RATE_LIMIT_COLLECTION).doc(uid);
  const now = Date.now();

  await database.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(reference);
    const current = snapshot.data() || {};
    const windowStartedAt = Number(current.windowStartedAtMs || 0);
    const inWindow = windowStartedAt > 0 && now - windowStartedAt < RATE_LIMIT_WINDOW_MS;
    const attempts = inWindow ? Number(current.attempts || 0) : 0;

    if (attempts >= MAX_SYNC_ATTEMPTS) {
      throw new HttpsError(
        "resource-exhausted",
        "Contact matching is temporarily limited. Try again later.",
      );
    }

    transaction.set(reference, {
      uid,
      attempts: attempts + 1,
      windowStartedAtMs: inWindow ? windowStartedAt : now,
      updatedAt: FieldValue.serverTimestamp(),
      schemaVersion: 1,
    }, { merge: true });
  });
}

async function loadBlockedUids(uid) {
  const database = getFirestore();
  const [outgoing, incoming] = await Promise.all([
    database.collection("user_blocks").where("blockerId", "==", uid).limit(500).get(),
    database.collection("user_blocks").where("blockedId", "==", uid).limit(500).get(),
  ]);
  const blocked = new Set();
  outgoing.docs.forEach((entry) => blocked.add(safeText(entry.data()?.blockedId, 128)));
  incoming.docs.forEach((entry) => blocked.add(safeText(entry.data()?.blockerId, 128)));
  blocked.delete("");
  return blocked;
}

async function loadSanitizedMatches(ownerUid, rawUids) {
  const uids = Array.from(new Set(
    (Array.isArray(rawUids) ? rawUids : [])
      .map((value) => safeText(value, 128))
      .filter((value) => value && value !== ownerUid),
  )).slice(0, MAX_MATCHES);
  if (!uids.length) return [];

  const database = getFirestore();
  const blocked = await loadBlockedUids(ownerUid);
  const allowedUids = uids.filter((uid) => !blocked.has(uid));
  if (!allowedUids.length) return [];

  const [authResult, snapshots] = await Promise.all([
    getAuth().getUsers(allowedUids.map((uid) => ({ uid }))),
    database.getAll(...allowedUids.flatMap((uid) => [
      database.collection("users_profile").doc(uid),
      database.collection("user_account_lifecycle").doc(uid),
      database.collection(STATE_COLLECTION).doc(uid),
    ])),
  ]);
  const authByUid = new Map(authResult.users.map((entry) => [entry.uid, entry]));
  const results = [];

  allowedUids.forEach((uid, index) => {
    const profile = snapshots[index * 3]?.data() || {};
    const lifecycle = snapshots[index * 3 + 1]?.data() || {};
    const discovery = snapshots[index * 3 + 2]?.data() || {};
    const userRecord = authByUid.get(uid);
    if (!userRecord || userRecord.disabled || !accountIsAvailable(lifecycle)) return;
    if (discovery.discoveryEnabled !== true) return;

    const displayName = safeText(
      profile.name || profile.displayName || userRecord.displayName || "VibeLink member",
      100,
    );
    const username = safeText(profile.username, 80).replace(/^@/, "");
    results.push({
      uid,
      displayName,
      username,
      photoUrl: safeText(profile.photoUrl || profile.avatarUrl || userRecord.photoURL, 1024),
    });
  });

  return results;
}

async function buildState(uid, options = {}) {
  const database = getFirestore();
  const [stateSnapshot, userRecord] = await Promise.all([
    database.collection(STATE_COLLECTION).doc(uid).get(),
    getAuth().getUser(uid),
  ]);
  const state = stateSnapshot.data() || {};
  const discoveryEnabled = state.discoveryEnabled === true;
  const refreshed = await synchronizeOwnerDiscoveryIndex(
    uid,
    discoveryEnabled,
    userRecord,
  );
  const matches = options.matches || await loadSanitizedMatches(uid, state.matchUids);

  return {
    discoveryEnabled,
    availableIdentifiers: {
      email: refreshed.identifiers.emails.length > 0,
      phone: refreshed.identifiers.phones.length > 0,
      emailHint: maskEmail(refreshed.identifiers.emails[0]),
      phoneHint: maskPhone(refreshed.identifiers.phones[0]),
    },
    lastSyncAt: serializeTimestamp(state.lastSyncAt),
    source: safeText(state.source, 30) || "none",
    selectedCount: Math.max(0, Number(state.selectedCount || 0)),
    identifierCount: Math.max(0, Number(state.identifierCount || 0)),
    matchedCount: matches.length,
    matches,
    contactPickerSupported: null,
    schemaVersion: 1,
  };
}

const getSyncedContactsState = onCall(callableOptions, async (request) => {
  const uid = await requireActiveAuthenticatedRequest(request);
  return buildState(uid);
});

const setContactDiscoveryPreference = onCall(callableOptions, async (request) => {
  const uid = await requireActiveAuthenticatedRequest(request);
  if (typeof request.data?.enabled !== "boolean") {
    throw new HttpsError("invalid-argument", "A valid preference is required.");
  }
  await synchronizeOwnerDiscoveryIndex(uid, request.data.enabled);
  return buildState(uid);
});

const syncSelectedContacts = onCall(callableOptions, async (request) => {
  const uid = await requireActiveAuthenticatedRequest(request);
  await consumeSyncAttempt(uid);

  const source = ["device", "file", "google"].includes(request.data?.source)
    ? request.data.source
    : "device";
  const countryCode = await loadCountryCode(uid);
  const identifiers = extractContactIdentifiers(request.data?.contacts, countryCode);
  const identifierCount = identifiers.emails.length + identifiers.phones.length;
  if (!identifierCount) {
    throw new HttpsError(
      "invalid-argument",
      "No valid email address or phone number was selected.",
    );
  }

  const database = getFirestore();
  const entries = identifierEntries(identifiers, SECURITY_ALERT_HMAC_SECRET.value());
  const indexSnapshots = await database.getAll(...entries.map((entry) => (
    database.collection(DISCOVERY_INDEX_COLLECTION).doc(entry.hash)
  )));
  const candidateUids = indexSnapshots.flatMap((snapshot) => {
    const data = snapshot.data() || {};
    return [
      ...(Array.isArray(data.uids) ? data.uids : []),
      data.uid,
    ].map((value) => safeText(value, 128)).filter(Boolean);
  });
  const matches = await loadSanitizedMatches(uid, candidateUids);
  const matchUids = matches.map((entry) => entry.uid);

  await database.collection(STATE_COLLECTION).doc(uid).set({
    uid,
    source,
    selectedCount: identifiers.selectedCount,
    identifierCount,
    matchedCount: matches.length,
    matchUids,
    lastSyncAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    schemaVersion: 1,
  }, { merge: true });

  logger.info("Contacts matched without retaining the submitted address book.", {
    uid,
    source,
    selectedCount: identifiers.selectedCount,
    identifierCount,
    matchedCount: matches.length,
  });

  return buildState(uid, { matches });
});

const removeSyncedContacts = onCall(callableOptions, async (request) => {
  const uid = await requireActiveAuthenticatedRequest(request);
  await getFirestore().collection(STATE_COLLECTION).doc(uid).set({
    uid,
    source: "none",
    selectedCount: 0,
    identifierCount: 0,
    matchedCount: 0,
    matchUids: [],
    lastSyncAt: null,
    clearedAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    schemaVersion: 1,
  }, { merge: true });
  return buildState(uid, { matches: [] });
});

module.exports = {
  getSyncedContactsState,
  removeSyncedContacts,
  setContactDiscoveryPreference,
  syncSelectedContacts,
};
