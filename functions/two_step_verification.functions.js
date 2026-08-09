const {
  onCall,
  HttpsError,
} = require("firebase-functions/v2/https");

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
  SECURITY_ALERT_TYPES,
  createSecurityAlert,
  normalizeInstallationId,
  normalizeLanguage,
  securityAlertUserRef,
} = require("./security_alert_engine");

const {
  createStoredFactorSnapshot,
  diffFactorSnapshots,
  normalizeAdminFactors,
  snapshotsEqual,
} = require("./two_step_verification.logic");

const TWO_STEP_REGION = "us-central1";
const MAX_FACTOR_COUNT = 1;
const TWO_STEP_STATE_COLLECTION = "two_step_state";
const TWO_STEP_STATE_DOCUMENT = "current";

const callableOptions = {
  region: TWO_STEP_REGION,
  timeoutSeconds: 20,
  memory: "256MiB",
};

function requireAuthenticatedUser(request) {
  const uid = String(request.auth?.uid || "").trim();

  if (!uid) {
    throw new HttpsError(
      "unauthenticated",
      "Authentication is required.",
    );
  }

  return uid;
}

function hasPasswordProvider(userRecord) {
  return (userRecord.providerData || []).some(
    (provider) => provider.providerId === "password",
  );
}

function isAnonymousAccount(userRecord) {
  return !userRecord.email && (userRecord.providerData || []).length === 0;
}

function twoStepStateRef(uid) {
  return securityAlertUserRef(uid)
    .collection(TWO_STEP_STATE_COLLECTION)
    .doc(TWO_STEP_STATE_DOCUMENT);
}

function createOverview(userRecord, factors, revision = 0) {
  const anonymous = isAnonymousAccount(userRecord);
  const passwordProvider = hasPasswordProvider(userRecord);
  const emailVerified = Boolean(userRecord.emailVerified);
  const eligible = !anonymous && passwordProvider && emailVerified;

  let reason = "";

  if (anonymous) {
    reason = "guest";
  } else if (!passwordProvider) {
    reason = "password_provider_required";
  } else if (!emailVerified) {
    reason = "email_unverified";
  }

  return {
    eligible,
    reason,
    enabled: factors.length > 0,
    factorCount: factors.length,
    maxFactorCount: MAX_FACTOR_COUNT,
    factors,
    revision: Math.max(0, Number(revision || 0)),
  };
}

async function initializeStateIfMissing(uid, factors) {
  const rootRef = securityAlertUserRef(uid);
  const stateRef = twoStepStateRef(uid);
  const storedFactors = createStoredFactorSnapshot(factors);
  const db = getFirestore();

  return db.runTransaction(async (transaction) => {
    const [rootSnapshot, stateSnapshot] = await Promise.all([
      transaction.get(rootRef),
      transaction.get(stateRef),
    ]);
    const revision = Math.max(
      0,
      Number(rootSnapshot.data()?.twoStepRevision || 0),
    );

    if (!stateSnapshot.exists) {
      transaction.set(stateRef, {
        enabled: storedFactors.length > 0,
        factorCount: storedFactors.length,
        factors: storedFactors,
        initializedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        schemaVersion: 1,
      });

      transaction.set(rootRef, {
        twoStepEnabled: storedFactors.length > 0,
        twoStepFactorCount: storedFactors.length,
        twoStepRevision: revision,
        twoStepUpdatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    }

    return revision;
  });
}

function createSecurityEvents(previous, current, revision) {
  const diff = diffFactorSnapshots(previous, current);
  const events = [];

  if (previous.length === 0 && current.length > 0) {
    events.push({
      type: SECURITY_ALERT_TYPES.TWO_STEP_ENABLED,
      methodType: diff.added[0]?.type || "unknown",
    });
  } else if (previous.length > 0 && current.length === 0) {
    events.push({
      type: SECURITY_ALERT_TYPES.TWO_STEP_DISABLED,
      methodType: diff.removed[0]?.type || "unknown",
    });
  } else {
    diff.added.forEach((factor) => {
      events.push({
        type: SECURITY_ALERT_TYPES.TWO_STEP_METHOD_ADDED,
        methodType: factor.type,
      });
    });

    diff.removed.forEach((factor) => {
      events.push({
        type: SECURITY_ALERT_TYPES.TWO_STEP_METHOD_REMOVED,
        methodType: factor.type,
      });
    });
  }

  return events.map((event, index) => ({
    ...event,
    sourceEventId: `two-step:${revision}:${event.type}:${index + 1}`,
  }));
}

async function recordEventsSafely({
  uid,
  events,
  factorCount,
  sessionId,
  installationId,
  language,
}) {
  await Promise.allSettled(events.map(async (event) => {
    try {
      await createSecurityAlert({
        uid,
        type: event.type,
        sourceEventId: event.sourceEventId,
        sessionId,
        installationId,
        language,
        metadata: {
          methodType: event.methodType,
          factorCount,
        },
      });
    } catch (error) {
      logger.error("Two-step security alert could not be recorded.", {
        uid,
        type: event.type,
        errorCode: error?.code || "unknown",
        errorMessage: error?.message || String(error),
      });
    }
  }));
}

const getTwoStepVerificationOverview = onCall(
  callableOptions,
  async (request) => {
    const uid = requireAuthenticatedUser(request);
    const userRecord = await getAuth().getUser(uid);
    const factors = normalizeAdminFactors(userRecord);
    const revision = await initializeStateIfMissing(uid, factors);

    return createOverview(userRecord, factors, revision);
  },
);

const reconcileTwoStepVerificationState = onCall(
  callableOptions,
  async (request) => {
    const uid = requireAuthenticatedUser(request);
    const userRecord = await getAuth().getUser(uid);
    const factors = normalizeAdminFactors(userRecord);
    const currentSnapshot = createStoredFactorSnapshot(factors);
    const rootRef = securityAlertUserRef(uid);
    const stateRef = twoStepStateRef(uid);
    const db = getFirestore();

    const result = await db.runTransaction(async (transaction) => {
      const [rootSnapshot, stateSnapshot] = await Promise.all([
        transaction.get(rootRef),
        transaction.get(stateRef),
      ]);
      const previousSnapshot = stateSnapshot.exists
        ? stateSnapshot.data()?.factors || []
        : currentSnapshot;
      const currentRevision = Math.max(
        0,
        Number(rootSnapshot.data()?.twoStepRevision || 0),
      );
      const changed = !snapshotsEqual(previousSnapshot, currentSnapshot);
      const revision = changed ? currentRevision + 1 : currentRevision;
      const events = changed
        ? createSecurityEvents(previousSnapshot, currentSnapshot, revision)
        : [];

      transaction.set(stateRef, {
        enabled: currentSnapshot.length > 0,
        factorCount: currentSnapshot.length,
        factors: currentSnapshot,
        updatedAt: FieldValue.serverTimestamp(),
        schemaVersion: 1,
      }, { merge: true });

      transaction.set(rootRef, {
        twoStepEnabled: currentSnapshot.length > 0,
        twoStepFactorCount: currentSnapshot.length,
        twoStepRevision: revision,
        twoStepUpdatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      return {
        changed,
        revision,
        events,
      };
    });

    if (result.events.length > 0) {
      await recordEventsSafely({
        uid,
        events: result.events,
        factorCount: factors.length,
        sessionId: String(request.data?.sessionId || "").slice(0, 100),
        installationId: normalizeInstallationId(
          request.data?.installationId,
        ),
        language: normalizeLanguage(request.data?.language),
      });
    }

    return {
      changed: result.changed,
      revision: result.revision,
      overview: createOverview(userRecord, factors, result.revision),
    };
  },
);

module.exports = {
  getTwoStepVerificationOverview,
  reconcileTwoStepVerificationState,
};
