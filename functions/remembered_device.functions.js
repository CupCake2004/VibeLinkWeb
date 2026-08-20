"use strict";

const crypto = require("node:crypto");

const {
  onCall,
  HttpsError,
} = require("firebase-functions/v2/https");

const {
  onSchedule,
} = require("firebase-functions/v2/scheduler");

const {
  defineBoolean,
  defineSecret,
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
  assertAccountActive,
} = require("./account_state_guard");

const {
  SECURITY_ALERT_TYPES,
  createSecurityAlert,
  hashNetworkAddress,
  normalizeInstallationId,
  normalizeLanguage,
  sanitizeDevice,
  securityAlertInstallationsRef,
  securityAlertUserRef,
} = require("./security_alert_engine");

const {
  isExactInstallationSession,
} = require("./login_activity_logic");

const {
  REMEMBERED_DEVICE_CHALLENGE_TTL_MS,
  REMEMBERED_DEVICE_CREDENTIAL_TTL_MS,
  REMEMBERED_DEVICE_RATE_LIMIT_MAX_ATTEMPTS,
  REMEMBERED_DEVICE_RATE_LIMIT_WINDOW_MS,
  buildRateLimitDocumentId,
  createOpaqueId,
  hashCredentialId,
  hasRealSecondFactor,
  isChallengeUsable,
  isCredentialUsable,
  normalizeChallengeId,
  normalizeCredentialId,
  normalizeSessionId,
  normalizeTransports,
  resolveWebAuthnConfiguration,
} = require("./remembered_device.logic");

const REGION = "us-central1";
const CHALLENGES_COLLECTION = "remembered_device_challenges";
const CREDENTIALS_COLLECTION = "remembered_device_credentials";
const RATE_LIMITS_COLLECTION = "remembered_device_rate_limits";
const LOGIN_ACTIVITY_COLLECTION = "user_login_activity";
const LOGIN_ACTIVITY_ENTRIES = "login_session_entries";
const RECENT_AUTH_SECONDS = 5 * 60;
const MAX_CREDENTIALS_PER_ACCOUNT = 100;
const CLEANUP_BATCH_SIZE = 250;
const REVOKE_BATCH_SIZE = 200;

const SECURITY_ALERT_HMAC_SECRET = defineSecret(
  "SECURITY_ALERT_HMAC_SECRET",
);

const REMEMBERED_DEVICE_ENFORCE_APP_CHECK = defineBoolean(
  "REMEMBERED_DEVICE_ENFORCE_APP_CHECK",
  { default: true },
);

const callableOptions = {
  region: REGION,
  timeoutSeconds: 30,
  memory: "256MiB",
  enforceAppCheck: REMEMBERED_DEVICE_ENFORCE_APP_CHECK,
  secrets: [SECURITY_ALERT_HMAC_SECRET],
};

let simpleWebAuthnPromise = null;

function loadSimpleWebAuthn() {
  if (!simpleWebAuthnPromise) {
    simpleWebAuthnPromise = import("@simplewebauthn/server");
  }

  return simpleWebAuthnPromise;
}

async function requireAuthenticatedUid(request) {
  const uid = String(request.auth?.uid || "").trim();

  if (!uid) {
    throw new HttpsError(
      "unauthenticated",
      "Authentication is required.",
    );
  }

  await assertAccountActive(uid);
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

function requireRealMfa(request, userRecord) {
  const enrolledFactors = Array.isArray(
    userRecord?.multiFactor?.enrolledFactors,
  )
    ? userRecord.multiFactor.enrolledFactors
    : [];

  if (!enrolledFactors.length || !hasRealSecondFactor(request.auth?.token)) {
    throw new HttpsError(
      "failed-precondition",
      "Complete two-step verification before remembering this device.",
      { reason: "multi_factor_authentication_required" },
    );
  }
}

function getRequestOrigin(request) {
  return String(request.rawRequest?.headers?.origin || "")
    .trim()
    .slice(0, 300);
}

function requireWebAuthnConfiguration(request) {
  const configuration = resolveWebAuthnConfiguration(
    getRequestOrigin(request),
  );

  if (!configuration) {
    throw new HttpsError(
      "permission-denied",
      "Remembered-device sign-in is unavailable on this site origin.",
      { reason: "unsupported_origin" },
    );
  }

  return configuration;
}

function getRequestIpAddress(request) {
  const forwarded = String(
    request.rawRequest?.headers?.["x-forwarded-for"] || "",
  ).split(",")[0].trim();

  return (
    forwarded || String(request.rawRequest?.ip || "").trim()
  ).slice(0, 100);
}

function getNetworkHash(request) {
  const secret = String(SECURITY_ALERT_HMAC_SECRET.value() || "").trim();

  if (!secret) {
    throw new HttpsError(
      "failed-precondition",
      "The remembered-device security secret is not configured.",
    );
  }

  const networkHash = hashNetworkAddress(
    getRequestIpAddress(request),
    secret,
  );

  if (!networkHash) {
    throw new HttpsError(
      "failed-precondition",
      "The current network could not be verified.",
      { reason: "network_unavailable" },
    );
  }

  return networkHash;
}

function loginSessionRef(uid, sessionId) {
  return getFirestore()
    .collection(LOGIN_ACTIVITY_COLLECTION)
    .doc(uid)
    .collection(LOGIN_ACTIVITY_ENTRIES)
    .doc(sessionId);
}

function challengeRef(challengeId) {
  return getFirestore()
    .collection(CHALLENGES_COLLECTION)
    .doc(challengeId);
}

function credentialRef(credentialHash) {
  return getFirestore()
    .collection(CREDENTIALS_COLLECTION)
    .doc(credentialHash);
}

async function loadCurrentSessionContext({
  uid,
  sessionId,
  installationId,
}) {
  if (!sessionId || !installationId) {
    throw new HttpsError(
      "invalid-argument",
      "A valid session and installation are required.",
    );
  }

  const snapshot = await loginSessionRef(uid, sessionId).get();
  const session = snapshot.data() || {};

  if (!snapshot.exists || session.status === "revoked") {
    throw new HttpsError(
      "failed-precondition",
      "The current login session is no longer active.",
    );
  }

  if (!isExactInstallationSession(
    normalizeInstallationId(session.installationId),
    installationId,
  )) {
    throw new HttpsError(
      "failed-precondition",
      "The current session belongs to another installation.",
    );
  }

  return {
    session,
    sessionId,
    installationId,
    device: sanitizeDevice(session),
  };
}

async function listCredentialsForUid(uid) {
  const snapshot = await getFirestore()
    .collection(CREDENTIALS_COLLECTION)
    .where("uid", "==", uid)
    .limit(MAX_CREDENTIALS_PER_ACCOUNT)
    .get();

  return snapshot.docs;
}

async function enforcePublicRateLimit(networkHash) {
  const now = Date.now();
  const documentId = buildRateLimitDocumentId(networkHash, now);

  if (!documentId) {
    throw new HttpsError("failed-precondition", "Rate limiting is unavailable.");
  }

  const ref = getFirestore().collection(RATE_LIMITS_COLLECTION).doc(documentId);
  const result = await getFirestore().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const count = Math.max(0, Number(snapshot.data()?.count || 0));

    if (count >= REMEMBERED_DEVICE_RATE_LIMIT_MAX_ATTEMPTS) {
      return false;
    }

    transaction.set(ref, {
      count: count + 1,
      expiresAt: Timestamp.fromMillis(
        now + REMEMBERED_DEVICE_RATE_LIMIT_WINDOW_MS * 2,
      ),
      deleteAfter: Timestamp.fromMillis(
        now + REMEMBERED_DEVICE_RATE_LIMIT_WINDOW_MS * 2,
      ),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    return true;
  });

  if (!result) {
    throw new HttpsError(
      "resource-exhausted",
      "Too many remembered-device attempts. Try again shortly.",
    );
  }
}

async function createTrustedDeviceAlertSafely({
  uid,
  type,
  context,
  language,
  metadata,
}) {
  try {
    await createSecurityAlert({
      uid,
      type,
      sourceEventId: `remembered-device:${type}:${crypto.randomUUID()}`,
      sessionId: context.sessionId,
      installationId: context.installationId,
      device: context.device,
      metadata,
      language: normalizeLanguage(language),
    });
  } catch (error) {
    logger.warn("Remembered-device alert could not be recorded.", {
      uid,
      type,
      errorCode: String(error?.code || "unknown").slice(0, 100),
    });
  }
}

function serializeTimestamp(value) {
  if (!value) {
    return null;
  }

  if (typeof value.toDate === "function") {
    return value.toDate().toISOString();
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function serializeTrustedInstallation(installationId, data = {}) {
  return {
    installationId,
    ...sanitizeDevice(data),
    trusted: Boolean(data.trusted) && !data.reported,
    isCurrent: true,
    recognized: Boolean(data.recognized),
    reported: Boolean(data.reported),
    firstSeenAt: serializeTimestamp(data.firstSeenAt),
    lastSeenAt: serializeTimestamp(data.lastSeenAt),
    trustedAt: serializeTimestamp(data.trustedAt),
    rememberedSignInEnabled: Boolean(data.rememberedSignInEnabled),
    rememberedCredentialCount: Math.max(
      0,
      Number(data.rememberedCredentialCount || 0),
    ),
    rememberedCredentialExpiresAt: serializeTimestamp(
      data.rememberedCredentialExpiresAt,
    ),
  };
}

async function revokeRememberedCredentialsForInstallation({
  uid,
  installationId,
  reason = "trust_removed",
  updateInstallation = true,
}) {
  const documents = (await listCredentialsForUid(uid)).filter((entry) => {
    const data = entry.data() || {};
    return data.installationId === installationId && data.status === "active";
  });
  const now = FieldValue.serverTimestamp();
  const db = getFirestore();

  for (let offset = 0; offset < documents.length; offset += REVOKE_BATCH_SIZE) {
    const batch = db.batch();
    documents.slice(offset, offset + REVOKE_BATCH_SIZE).forEach((entry) => {
      batch.set(entry.ref, {
        status: "revoked",
        revokedAt: now,
        revokedReason: String(reason || "revoked").slice(0, 80),
        updatedAt: now,
      }, { merge: true });
    });
    await batch.commit();
  }

  if (updateInstallation) {
    await securityAlertInstallationsRef(uid).doc(installationId).set({
      trusted: false,
      rememberedSignInEnabled: false,
      rememberedCredentialCount: 0,
      rememberedCredentialExpiresAt: FieldValue.delete(),
      rememberedCredentialUpdatedAt: now,
      trustedBySessionId: FieldValue.delete(),
      trustMethod: FieldValue.delete(),
      trustedRemovedAt: now,
      updatedAt: now,
    }, { merge: true });
  }

  return documents.length;
}

async function revokeAllRememberedDeviceCredentialsForUser(
  uid,
  reason = "all_trust_removed",
) {
  const documents = (await listCredentialsForUid(uid)).filter(
    (entry) => entry.data()?.status === "active",
  );
  const installationIds = Array.from(new Set(
    documents
      .map((entry) => normalizeInstallationId(entry.data()?.installationId))
      .filter(Boolean),
  ));
  const now = FieldValue.serverTimestamp();
  const db = getFirestore();

  for (let offset = 0; offset < documents.length; offset += REVOKE_BATCH_SIZE) {
    const batch = db.batch();
    documents.slice(offset, offset + REVOKE_BATCH_SIZE).forEach((entry) => {
      batch.set(entry.ref, {
        status: "revoked",
        revokedAt: now,
        revokedReason: String(reason || "revoked").slice(0, 80),
        updatedAt: now,
      }, { merge: true });
    });
    await batch.commit();
  }

  for (let offset = 0; offset < installationIds.length; offset += REVOKE_BATCH_SIZE) {
    const batch = db.batch();
    installationIds.slice(offset, offset + REVOKE_BATCH_SIZE)
      .forEach((installationId) => {
        batch.set(securityAlertInstallationsRef(uid).doc(installationId), {
          trusted: false,
          rememberedSignInEnabled: false,
          rememberedCredentialCount: 0,
          rememberedCredentialExpiresAt: FieldValue.delete(),
          rememberedCredentialUpdatedAt: now,
          trustedBySessionId: FieldValue.delete(),
          trustMethod: FieldValue.delete(),
          trustedRemovedAt: now,
          updatedAt: now,
        }, { merge: true });
      });
    await batch.commit();
  }

  return documents.length;
}

const beginRememberedDeviceRegistration = onCall(
  callableOptions,
  async (request) => {
    const uid = await requireAuthenticatedUid(request);
    const configuration = requireWebAuthnConfiguration(request);
    requireRecentAuthentication(request);

    const userRecord = await getAuth().getUser(uid);
    requireRealMfa(request, userRecord);

    const sessionId = normalizeSessionId(request.data?.currentSessionId);
    const installationId = normalizeInstallationId(request.data?.installationId);
    const context = await loadCurrentSessionContext({ uid, sessionId, installationId });
    const installationRef = securityAlertInstallationsRef(uid).doc(installationId);
    const installationSnapshot = await installationRef.get();
    const installation = installationSnapshot.data() || {};

    if (installation.reported) {
      throw new HttpsError(
        "failed-precondition",
        "A reported device cannot be remembered.",
        { reason: "reported_device" },
      );
    }

    const credentialDocuments = await listCredentialsForUid(uid);
    const activeCredentials = credentialDocuments
      .map((entry) => entry.data() || {})
      .filter((credential) => isCredentialUsable(credential));
    const { generateRegistrationOptions } = await loadSimpleWebAuthn();
    const options = await generateRegistrationOptions({
      rpName: "VibeLink",
      rpID: configuration.rpId,
      userName: userRecord.email || uid,
      userDisplayName: userRecord.displayName || userRecord.email || "VibeLink account",
      userID: crypto
        .createHash("sha256")
        .update(uid)
        .digest(),
      timeout: 60_000,
      attestationType: "none",
      excludeCredentials: activeCredentials.map((credential) => ({
        id: credential.credentialId,
        transports: normalizeTransports(credential.transports),
      })),
      authenticatorSelection: {
        residentKey: "required",
        requireResidentKey: true,
        userVerification: "required",
        authenticatorAttachment: "platform",
      },
      preferredAuthenticatorType: "localDevice",
    });
    const challengeId = createOpaqueId();
    const now = Date.now();

    await challengeRef(challengeId).set({
      type: "registration",
      uid,
      sessionId,
      installationId,
      challenge: options.challenge,
      origin: configuration.origin,
      rpId: configuration.rpId,
      networkHash: getNetworkHash(request),
      attempts: 0,
      createdAt: FieldValue.serverTimestamp(),
      expiresAt: Timestamp.fromMillis(now + REMEMBERED_DEVICE_CHALLENGE_TTL_MS),
      deleteAfter: Timestamp.fromMillis(now + REMEMBERED_DEVICE_CHALLENGE_TTL_MS),
    });

    return {
      challengeId,
      options,
      expiresInSeconds: REMEMBERED_DEVICE_CHALLENGE_TTL_MS / 1000,
      device: context.device,
    };
  },
);

const completeRememberedDeviceRegistration = onCall(
  callableOptions,
  async (request) => {
    const uid = await requireAuthenticatedUid(request);
    const configuration = requireWebAuthnConfiguration(request);
    requireRecentAuthentication(request);
    const userRecord = await getAuth().getUser(uid);
    requireRealMfa(request, userRecord);

    const challengeId = normalizeChallengeId(request.data?.challengeId);
    const sessionId = normalizeSessionId(request.data?.currentSessionId);
    const installationId = normalizeInstallationId(request.data?.installationId);
    const response = request.data?.response;

    if (!challengeId || !response || typeof response !== "object") {
      throw new HttpsError("invalid-argument", "A valid registration response is required.");
    }

    const context = await loadCurrentSessionContext({ uid, sessionId, installationId });
    const ref = challengeRef(challengeId);
    const snapshot = await ref.get();
    const challenge = snapshot.data() || {};

    if (!snapshot.exists || !isChallengeUsable(challenge, {
      expectedType: "registration",
      uid,
      installationId,
    }) || challenge.sessionId !== sessionId || challenge.origin !== configuration.origin) {
      throw new HttpsError(
        "failed-precondition",
        "The remembered-device registration expired or was already used.",
      );
    }

    if (challenge.networkHash !== getNetworkHash(request)) {
      throw new HttpsError(
        "failed-precondition",
        "The network changed during device verification.",
        { reason: "network_changed", requiresMfa: true },
      );
    }

    const installationRef = securityAlertInstallationsRef(uid).doc(installationId);
    const installationSnapshot = await installationRef.get();

    if (installationSnapshot.data()?.reported) {
      throw new HttpsError("failed-precondition", "A reported device cannot be remembered.");
    }

    let verification;
    try {
      const { verifyRegistrationResponse } = await loadSimpleWebAuthn();
      verification = await verifyRegistrationResponse({
        response,
        expectedChallenge: challenge.challenge,
        expectedOrigin: challenge.origin,
        expectedRPID: challenge.rpId,
        requireUserPresence: true,
        requireUserVerification: true,
      });
    } catch (error) {
      await ref.set({
        attempts: FieldValue.increment(1),
        lastFailureAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      throw new HttpsError(
        "permission-denied",
        "The device proof could not be verified.",
        { reason: "invalid_webauthn_registration" },
      );
    }

    if (!verification.verified || !verification.registrationInfo?.credential) {
      throw new HttpsError("permission-denied", "The device proof was not verified.");
    }

    const info = verification.registrationInfo;
    const credentialId = normalizeCredentialId(info.credential.id);
    const credentialHash = hashCredentialId(credentialId);

    if (!credentialId || !credentialHash) {
      throw new HttpsError("invalid-argument", "The device credential is invalid.");
    }

    const expiresAt = Timestamp.fromMillis(
      Date.now() + REMEMBERED_DEVICE_CREDENTIAL_TTL_MS,
    );
    const db = getFirestore();
    let alreadyRegistered = false;

    await db.runTransaction(async (transaction) => {
      const [latestChallenge, existingCredential, latestInstallation] =
        await Promise.all([
          transaction.get(ref),
          transaction.get(credentialRef(credentialHash)),
          transaction.get(installationRef),
        ]);
      const latestChallengeData = latestChallenge.data() || {};
      const existing = existingCredential.data() || {};
      const installation = latestInstallation.data() || {};

      if (!isChallengeUsable(latestChallengeData, {
        expectedType: "registration",
        uid,
        installationId,
      }) || latestChallengeData.sessionId !== sessionId) {
        throw new HttpsError("aborted", "This registration was already completed.");
      }

      if (installation.reported) {
        throw new HttpsError("failed-precondition", "A reported device cannot be remembered.");
      }

      if (existingCredential.exists && existing.uid !== uid) {
        throw new HttpsError("already-exists", "This device credential is already registered.");
      }

      alreadyRegistered = existingCredential.exists && isCredentialUsable(existing);

      transaction.set(credentialRef(credentialHash), {
        uid,
        credentialId,
        publicKey: Buffer.from(info.credential.publicKey).toString("base64url"),
        counter: Math.max(0, Number(info.credential.counter || 0)),
        transports: normalizeTransports(
          info.credential.transports || response.response?.transports,
        ),
        installationId,
        registrationSessionId: sessionId,
        webAuthnUserId: crypto
          .createHash("sha256")
          .update(uid)
          .digest("base64url"),
        rpId: challenge.rpId,
        origin: challenge.origin,
        deviceType: info.credentialDeviceType,
        backedUp: Boolean(info.credentialBackedUp),
        status: "active",
        networkHash: challenge.networkHash,
        expiresAt,
        createdAt: existingCredential.exists
          ? existing.createdAt || FieldValue.serverTimestamp()
          : FieldValue.serverTimestamp(),
        registeredAt: FieldValue.serverTimestamp(),
        lastUsedAt: FieldValue.serverTimestamp(),
        revokedAt: FieldValue.delete(),
        revokedReason: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      transaction.set(installationRef, {
        installationId,
        ...context.device,
        recognized: true,
        recognizedAt: FieldValue.serverTimestamp(),
        trusted: true,
        trustedAt: FieldValue.serverTimestamp(),
        trustedBySessionId: sessionId,
        trustMethod: "webauthn",
        trustSchemaVersion: 2,
        rememberedSignInEnabled: true,
        rememberedCredentialCount: 1,
        rememberedCredentialExpiresAt: expiresAt,
        rememberedCredentialUpdatedAt: FieldValue.serverTimestamp(),
        lastSeenAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      transaction.set(securityAlertUserRef(uid), {
        trustedDevicesRevision: FieldValue.increment(1),
        trustedDevicesUpdatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      transaction.set(ref, {
        usedAt: FieldValue.serverTimestamp(),
        verifiedAt: FieldValue.serverTimestamp(),
        credentialHash,
        attempts: FieldValue.increment(1),
        deleteAfter: Timestamp.fromMillis(Date.now() + 60_000),
      }, { merge: true });
    });

    if (!alreadyRegistered) {
      await createTrustedDeviceAlertSafely({
        uid,
        type: SECURITY_ALERT_TYPES.TRUSTED_DEVICE_ADDED,
        context,
        language: request.data?.language,
        metadata: {
          targetInstallationId: installationId,
          scope: "current",
          trustMethod: "webauthn",
        },
      });
    }

    const updatedInstallation = await installationRef.get();

    return {
      success: true,
      alreadyRegistered,
      expiresAt: expiresAt.toDate().toISOString(),
      device: serializeTrustedInstallation(
        installationId,
        updatedInstallation.data() || {},
      ),
    };
  },
);

const refreshRememberedDeviceSecurityContext = onCall(
  callableOptions,
  async (request) => {
    const uid = await requireAuthenticatedUid(request);
    requireWebAuthnConfiguration(request);
    requireRecentAuthentication(request);
    const userRecord = await getAuth().getUser(uid);
    requireRealMfa(request, userRecord);

    const sessionId = normalizeSessionId(request.data?.currentSessionId);
    const installationId = normalizeInstallationId(request.data?.installationId);
    await loadCurrentSessionContext({ uid, sessionId, installationId });

    const installationRef = securityAlertInstallationsRef(uid).doc(installationId);
    const installationSnapshot = await installationRef.get();
    const installation = installationSnapshot.data() || {};

    if (installation.reported) {
      throw new HttpsError(
        "failed-precondition",
        "A reported device cannot refresh remembered sign-in.",
      );
    }

    const documents = (await listCredentialsForUid(uid)).filter((entry) => {
      const credential = entry.data() || {};
      return credential.installationId === installationId &&
        isCredentialUsable(credential);
    });

    if (!documents.length) {
      return {
        remembered: false,
        refreshed: false,
      };
    }

    const networkHash = getNetworkHash(request);
    const expiresAt = Timestamp.fromMillis(
      Date.now() + REMEMBERED_DEVICE_CREDENTIAL_TTL_MS,
    );
    const batch = getFirestore().batch();

    documents.forEach((entry) => {
      batch.set(entry.ref, {
        networkHash,
        expiresAt,
        lastMfaConfirmedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    });
    batch.set(installationRef, {
      trusted: true,
      rememberedSignInEnabled: true,
      rememberedCredentialCount: documents.length,
      rememberedCredentialExpiresAt: expiresAt,
      rememberedCredentialUpdatedAt: FieldValue.serverTimestamp(),
      lastSeenAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    await batch.commit();

    return {
      remembered: true,
      refreshed: true,
      credentialCount: documents.length,
      expiresAt: expiresAt.toDate().toISOString(),
    };
  },
);

const beginRememberedDeviceSignIn = onCall(
  callableOptions,
  async (request) => {
    const configuration = requireWebAuthnConfiguration(request);
    const installationId = normalizeInstallationId(request.data?.installationId);

    if (!installationId) {
      throw new HttpsError("invalid-argument", "A valid installation is required.");
    }

    const networkHash = getNetworkHash(request);
    await enforcePublicRateLimit(networkHash);
    const { generateAuthenticationOptions } = await loadSimpleWebAuthn();
    const options = await generateAuthenticationOptions({
      rpID: configuration.rpId,
      timeout: 60_000,
      userVerification: "required",
    });
    const challengeId = createOpaqueId();
    const now = Date.now();

    await challengeRef(challengeId).set({
      type: "authentication",
      installationId,
      challenge: options.challenge,
      origin: configuration.origin,
      rpId: configuration.rpId,
      networkHash,
      attempts: 0,
      createdAt: FieldValue.serverTimestamp(),
      expiresAt: Timestamp.fromMillis(now + REMEMBERED_DEVICE_CHALLENGE_TTL_MS),
      deleteAfter: Timestamp.fromMillis(now + REMEMBERED_DEVICE_CHALLENGE_TTL_MS),
    });

    return {
      challengeId,
      options,
      expiresInSeconds: REMEMBERED_DEVICE_CHALLENGE_TTL_MS / 1000,
    };
  },
);

const completeRememberedDeviceSignIn = onCall(
  callableOptions,
  async (request) => {
    const configuration = requireWebAuthnConfiguration(request);
    const challengeId = normalizeChallengeId(request.data?.challengeId);
    const installationId = normalizeInstallationId(request.data?.installationId);
    const response = request.data?.response;
    const credentialId = normalizeCredentialId(response?.id);
    const credentialHash = hashCredentialId(credentialId);

    if (!challengeId || !installationId || !credentialHash || !response) {
      throw new HttpsError("invalid-argument", "A valid remembered-device proof is required.");
    }

    const networkHash = getNetworkHash(request);
    await enforcePublicRateLimit(networkHash);
    const challengeDocument = challengeRef(challengeId);
    const credentialDocument = credentialRef(credentialHash);
    const [challengeSnapshot, credentialSnapshot] = await Promise.all([
      challengeDocument.get(),
      credentialDocument.get(),
    ]);
    const challenge = challengeSnapshot.data() || {};
    const credential = credentialSnapshot.data() || {};

    if (!challengeSnapshot.exists || !isChallengeUsable(challenge, {
      expectedType: "authentication",
      installationId,
    }) || challenge.origin !== configuration.origin) {
      throw new HttpsError("failed-precondition", "The sign-in request expired or was already used.");
    }

    if (!credentialSnapshot.exists || !isCredentialUsable(credential)) {
      throw new HttpsError(
        "failed-precondition",
        "This device is not remembered anymore.",
        { reason: "credential_unavailable", requiresPassword: true },
      );
    }

    if (credential.installationId !== installationId) {
      throw new HttpsError(
        "permission-denied",
        "This credential belongs to another installation.",
        { reason: "installation_mismatch", requiresMfa: true },
      );
    }

    const installationRef = securityAlertInstallationsRef(
      credential.uid,
    ).doc(installationId);
    const installationSnapshot = await installationRef.get();
    const installation = installationSnapshot.data() || {};

    if (
      installation.reported ||
      !installation.trusted ||
      !installation.rememberedSignInEnabled
    ) {
      throw new HttpsError(
        "failed-precondition",
        "This device must complete password and two-step verification again.",
        { reason: "device_not_trusted", requiresMfa: true },
      );
    }

    if (
      credential.networkHash !== networkHash ||
      challenge.networkHash !== networkHash
    ) {
      throw new HttpsError(
        "failed-precondition",
        "The current network requires password and two-step verification.",
        { reason: "network_changed", requiresMfa: true },
      );
    }

    let verification;
    try {
      const { verifyAuthenticationResponse } = await loadSimpleWebAuthn();
      verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge: challenge.challenge,
        expectedOrigin: challenge.origin,
        expectedRPID: challenge.rpId,
        credential: {
          id: credential.credentialId,
          publicKey: Buffer.from(credential.publicKey, "base64url"),
          counter: Math.max(0, Number(credential.counter || 0)),
          transports: normalizeTransports(credential.transports),
        },
        requireUserVerification: true,
      });
    } catch (error) {
      await challengeDocument.set({
        attempts: FieldValue.increment(1),
        lastFailureAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      throw new HttpsError(
        "permission-denied",
        "The remembered-device proof could not be verified.",
        { reason: "invalid_webauthn_authentication", requiresMfa: true },
      );
    }

    if (!verification.verified || !verification.authenticationInfo?.userVerified) {
      throw new HttpsError("permission-denied", "The device proof was not verified.");
    }

    const db = getFirestore();
    const newCounter = Math.max(
      0,
      Number(verification.authenticationInfo.newCounter || 0),
    );

    await db.runTransaction(async (transaction) => {
      const [latestChallenge, latestCredential, latestInstallation] =
        await Promise.all([
          transaction.get(challengeDocument),
          transaction.get(credentialDocument),
          transaction.get(installationRef),
        ]);
      const latestChallengeData = latestChallenge.data() || {};
      const latestCredentialData = latestCredential.data() || {};
      const latestInstallationData = latestInstallation.data() || {};

      if (!isChallengeUsable(latestChallengeData, {
        expectedType: "authentication",
        installationId,
      })) {
        throw new HttpsError("aborted", "This sign-in proof was already used.");
      }

      if (!isCredentialUsable(latestCredentialData) ||
        latestCredentialData.installationId !== installationId ||
        latestInstallationData.reported ||
        !latestInstallationData.trusted ||
        !latestInstallationData.rememberedSignInEnabled) {
        throw new HttpsError("failed-precondition", "This device is not remembered anymore.");
      }

      transaction.set(credentialDocument, {
        counter: newCounter,
        lastUsedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      transaction.set(installationRef, {
        lastSeenAt: FieldValue.serverTimestamp(),
        rememberedCredentialUpdatedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      transaction.set(challengeDocument, {
        uid: latestCredentialData.uid,
        credentialHash,
        attempts: FieldValue.increment(1),
        verifiedAt: FieldValue.serverTimestamp(),
        usedAt: FieldValue.serverTimestamp(),
        deleteAfter: Timestamp.fromMillis(Date.now() + 60_000),
      }, { merge: true });
    });

    const customToken = await getAuth().createCustomToken(credential.uid, {
      remembered_device: true,
      remembered_credential: credentialHash.slice(0, 32),
      installation_id: installationId,
    });

    return {
      customToken,
      expiresAt: serializeTimestamp(credential.expiresAt),
      signInMethod: "remembered_device",
    };
  },
);

const revokeRememberedDeviceCredential = onCall(
  callableOptions,
  async (request) => {
    const uid = await requireAuthenticatedUid(request);
    const sessionId = normalizeSessionId(request.data?.currentSessionId);
    const installationId = normalizeInstallationId(request.data?.installationId);
    const context = await loadCurrentSessionContext({ uid, sessionId, installationId });
    const revokedCount = await revokeRememberedCredentialsForInstallation({
      uid,
      installationId,
      reason: String(request.data?.reason || "logout_and_forget").slice(0, 80),
    });

    if (revokedCount > 0) {
      await securityAlertUserRef(uid).set({
        trustedDevicesRevision: FieldValue.increment(1),
        trustedDevicesUpdatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      await createTrustedDeviceAlertSafely({
        uid,
        type: SECURITY_ALERT_TYPES.TRUSTED_DEVICE_REMOVED,
        context,
        language: request.data?.language,
        metadata: {
          targetInstallationId: installationId,
          removedCurrentDevice: true,
          scope: "current",
          trustMethod: "webauthn",
        },
      });
    }

    return { success: true, revokedCount, installationId };
  },
);

const revokeAllRememberedDeviceCredentials = onCall(
  callableOptions,
  async (request) => {
    const uid = await requireAuthenticatedUid(request);
    requireRecentAuthentication(request);
    const revokedCount = await revokeAllRememberedDeviceCredentialsForUser(
      uid,
      "user_revoked_all",
    );

    if (revokedCount > 0) {
      await securityAlertUserRef(uid).set({
        trustedDevicesRevision: FieldValue.increment(1),
        trustedDevicesUpdatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    }

    return { success: true, revokedCount };
  },
);

const cleanupExpiredRememberedDevices = onSchedule(
  {
    schedule: "every day 03:45",
    timeZone: "Europe/Bucharest",
    region: REGION,
    timeoutSeconds: 120,
    memory: "256MiB",
  },
  async () => {
    const now = Timestamp.now();
    let deletedChallenges = 0;
    let expiredCredentials = 0;

    for (let pass = 0; pass < 10; pass += 1) {
      const snapshot = await getFirestore()
        .collection(CHALLENGES_COLLECTION)
        .where("deleteAfter", "<=", now)
        .limit(CLEANUP_BATCH_SIZE)
        .get();

      if (snapshot.empty) {
        break;
      }

      const batch = getFirestore().batch();
      snapshot.docs.forEach((entry) => batch.delete(entry.ref));
      await batch.commit();
      deletedChallenges += snapshot.size;

      if (snapshot.size < CLEANUP_BATCH_SIZE) {
        break;
      }
    }

    for (let pass = 0; pass < 10; pass += 1) {
      const snapshot = await getFirestore()
        .collection(CREDENTIALS_COLLECTION)
        .where("status", "==", "active")
        .where("expiresAt", "<=", now)
        .limit(CLEANUP_BATCH_SIZE)
        .get();

      if (snapshot.empty) {
        break;
      }

      const batch = getFirestore().batch();
      snapshot.docs.forEach((entry) => batch.set(entry.ref, {
        status: "expired",
        expiredAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true }));
      await batch.commit();
      expiredCredentials += snapshot.size;

      if (snapshot.size < CLEANUP_BATCH_SIZE) {
        break;
      }
    }

    logger.info("Remembered-device records cleaned.", {
      deletedChallenges,
      expiredCredentials,
    });
  },
);

module.exports = {
  beginRememberedDeviceRegistration,
  beginRememberedDeviceSignIn,
  cleanupExpiredRememberedDevices,
  completeRememberedDeviceRegistration,
  completeRememberedDeviceSignIn,
  refreshRememberedDeviceSecurityContext,
  revokeAllRememberedDeviceCredentials,
  revokeAllRememberedDeviceCredentialsForUser,
  revokeRememberedCredentialsForInstallation,
  revokeRememberedDeviceCredential,
};
