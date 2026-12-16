"use strict";

const crypto = require("node:crypto");

const { defineBoolean } = require("firebase-functions/params");
const { onDocumentWritten } = require("firebase-functions/v2/firestore");
const { HttpsError, onCall } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { FieldValue, Timestamp, getFirestore } = require("firebase-admin/firestore");
const { logger } = require("firebase-functions");

const { requireActiveAuthenticatedRequest } = require("./account_state_guard");
const {
  MAX_QUERY_LENGTH,
  createSearchPrefixes,
  isProfileSearchable,
  normalizeSearchText,
  sanitizePublicProfile,
  scorePublicProfile,
} = require("./people_search.logic");

const REGION = "us-central1";
const PROFILE_COLLECTION = "users_profile";
const SEARCH_INDEX_COLLECTION = "public_profile_search";
const RATE_LIMIT_COLLECTION = "people_search_rate_limits";
const MAINTENANCE_COLLECTION = "system_maintenance";
const MAX_RESULTS = 20;
const MAX_REQUESTS_PER_MINUTE = 45;
const BACKFILL_PAGE_SIZE = 400;
const BACKFILL_LEASE_MS = 2 * 60 * 1000;

const PEOPLE_SEARCH_ENFORCE_APP_CHECK = defineBoolean(
  "PEOPLE_SEARCH_ENFORCE_APP_CHECK",
  { default: false },
);

const callableOptions = {
  region: REGION,
  timeoutSeconds: 20,
  memory: "256MiB",
  enforceAppCheck: PEOPLE_SEARCH_ENFORCE_APP_CHECK,
};

function indexDocument(profileSnapshot) {
  const profile = profileSnapshot.data() || {};
  const publicProfile = sanitizePublicProfile(profileSnapshot.id, profile);
  const searchPrefixes = createSearchPrefixes(profile);

  if (!isProfileSearchable(profile) || !publicProfile.uid || !searchPrefixes.length) {
    return null;
  }

  return {
    ...publicProfile,
    searchPrefixes,
    schemaVersion: 1,
    updatedAt: FieldValue.serverTimestamp(),
  };
}

async function claimSearchRequest(uid) {
  const minuteBucket = Math.floor(Date.now() / 60000);
  const documentId = crypto
    .createHash("sha256")
    .update(`people-search:${uid}:${minuteBucket}`)
    .digest("hex");
  const reference = getFirestore()
    .collection(RATE_LIMIT_COLLECTION)
    .doc(documentId);
  const deleteAfter = Timestamp.fromMillis(Date.now() + 10 * 60 * 1000);

  return getFirestore().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(reference);
    const count = Number(snapshot.data()?.count || 0) + 1;

    if (count > MAX_REQUESTS_PER_MINUTE) return false;

    transaction.set(reference, {
      uid,
      minuteBucket,
      count,
      deleteAfter,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return true;
  });
}

async function writeIndexSnapshot(profileSnapshot, database = getFirestore()) {
  const reference = database.collection(SEARCH_INDEX_COLLECTION).doc(profileSnapshot.id);
  const payload = indexDocument(profileSnapshot);

  if (!payload) {
    await reference.delete().catch((error) => {
      if (error?.code !== 5) throw error;
    });
    return false;
  }

  await reference.set(payload, { merge: false });
  return true;
}

async function claimBackfillLease(database) {
  const stateReference = database
    .collection(MAINTENANCE_COLLECTION)
    .doc("public_profile_search_backfill");
  const now = Date.now();

  return database.runTransaction(async (transaction) => {
    const state = await transaction.get(stateReference);
    const data = state.data() || {};
    const leaseExpiresAt = data.leaseExpiresAt?.toMillis?.() || 0;

    if (data.completed === true || leaseExpiresAt > now) return null;

    transaction.set(stateReference, {
      leaseExpiresAt: Timestamp.fromMillis(now + BACKFILL_LEASE_MS),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    return {
      cursor: String(data.cursor || ""),
      stateReference,
    };
  });
}

async function processBackfillPage(database = getFirestore()) {
  const lease = await claimBackfillLease(database);
  if (!lease) return { claimed: false, completed: false, processed: 0 };

  try {
    let profilesQuery = database
      .collection(PROFILE_COLLECTION)
      .orderBy("__name__")
      .limit(BACKFILL_PAGE_SIZE);

    if (lease.cursor) profilesQuery = profilesQuery.startAfter(lease.cursor);

    const profiles = await profilesQuery.get();
    const batch = database.batch();
    let indexed = 0;

    profiles.docs.forEach((profileSnapshot) => {
      const reference = database.collection(SEARCH_INDEX_COLLECTION).doc(profileSnapshot.id);
      const payload = indexDocument(profileSnapshot);
      if (payload) {
        batch.set(reference, payload, { merge: false });
        indexed += 1;
      } else {
        batch.delete(reference);
      }
    });

    if (!profiles.empty) await batch.commit();

    const completed = profiles.size < BACKFILL_PAGE_SIZE;
    await lease.stateReference.set({
      cursor: completed ? "" : profiles.docs.at(-1).id,
      completed,
      indexed,
      processed: profiles.size,
      leaseExpiresAt: FieldValue.delete(),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    return { claimed: true, completed, indexed, processed: profiles.size };
  } catch (error) {
    await lease.stateReference.set({
      leaseExpiresAt: FieldValue.delete(),
      lastErrorAt: FieldValue.serverTimestamp(),
    }, { merge: true }).catch(() => {});
    throw error;
  }
}

async function findIndexedProfiles(database, lookupToken) {
  return database
    .collection(SEARCH_INDEX_COLLECTION)
    .where("searchPrefixes", "array-contains", lookupToken)
    .limit(50)
    .get();
}

const syncPublicProfileSearchIndex = onDocumentWritten(
  {
    region: REGION,
    document: `${PROFILE_COLLECTION}/{uid}`,
    timeoutSeconds: 30,
    memory: "256MiB",
  },
  async (event) => {
    const database = getFirestore();
    const after = event.data?.after;
    const uid = event.params.uid;

    if (!after?.exists) {
      await database.collection(SEARCH_INDEX_COLLECTION).doc(uid).delete();
      return;
    }

    await writeIndexSnapshot(after, database);
  },
);

const searchPublicProfiles = onCall(callableOptions, async (request) => {
  const uid = await requireActiveAuthenticatedRequest(request);

  if (request.auth?.token?.firebase?.sign_in_provider === "anonymous") {
    throw new HttpsError(
      "permission-denied",
      "Save or sign in to your account before searching for people.",
    );
  }

  const normalizedQuery = normalizeSearchText(request.data?.query);

  if (normalizedQuery.length < 2 || normalizedQuery.length > MAX_QUERY_LENGTH) {
    throw new HttpsError(
      "invalid-argument",
      "Enter at least two characters to search for a person.",
    );
  }

  if (!(await claimSearchRequest(uid))) {
    throw new HttpsError(
      "resource-exhausted",
      "Too many searches. Wait a moment and try again.",
    );
  }

  const database = getFirestore();
  const lookupToken = normalizedQuery
    .split(" ")
    .find((token) => token.length >= 2) || normalizedQuery;
  let snapshot = await findIndexedProfiles(database, lookupToken);

  if (snapshot.empty) {
    try {
      const backfill = await processBackfillPage(database);
      if (backfill.claimed && backfill.processed > 0) {
        snapshot = await findIndexedProfiles(database, lookupToken);
      }
    } catch (error) {
      logger.warn("Lazy public-profile search backfill failed.", {
        uid,
        errorCode: error?.code || null,
        errorMessage: error?.message || String(error),
      });
    }
  }

  const results = snapshot.docs
    .map((documentSnapshot) => sanitizePublicProfile(
      documentSnapshot.id,
      documentSnapshot.data(),
    ))
    .map((profile) => ({
      profile,
      score: scorePublicProfile(profile, normalizedQuery),
    }))
    .filter((entry) => Number.isFinite(entry.score) && entry.profile.uid !== uid)
    .sort((left, right) => (
      left.score - right.score ||
      left.profile.name.localeCompare(right.profile.name, "en", { sensitivity: "base" })
    ))
    .slice(0, MAX_RESULTS)
    .map((entry) => entry.profile);

  // Settings > Visibility: private profiles keep name and username in search
  // (so people can still be found) but never show their photo.
  const visibility = results.length
    ? await database.getAll(...results.map((profile) => database.collection("user_visibility").doc(profile.uid)))
    : [];
  const privateIds = new Set(visibility
    .filter((snapshot) => snapshot.exists && snapshot.data()?.isPrivate === true)
    .map((snapshot) => snapshot.id));
  const visibleResults = results.map((profile) => privateIds.has(profile.uid)
    ? { ...profile, photoUrl: "", private: true }
    : profile);

  return { results: visibleResults, query: normalizedQuery };
});

const backfillPublicProfileSearchIndex = onSchedule(
  {
    region: REGION,
    schedule: "every 6 hours",
    timeZone: "Etc/UTC",
    timeoutSeconds: 300,
    memory: "512MiB",
    maxInstances: 1,
    retryCount: 1,
  },
  async () => {
    const result = await processBackfillPage();

    logger.info("Public profile search backfill completed a page.", {
      ...result,
    });
  },
);

module.exports = {
  backfillPublicProfileSearchIndex,
  searchPublicProfiles,
  syncPublicProfileSearchIndex,
  processBackfillPage,
  writeIndexSnapshot,
};
