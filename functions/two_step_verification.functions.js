const {
  onCall,
  HttpsError,
} = require("firebase-functions/v2/https");

const {
  defineSecret,
  defineString,
} = require("firebase-functions/params");

const {
  getAuth,
} = require("firebase-admin/auth");

const {
  FieldValue,
  Timestamp,
  getFirestore,
} = require("firebase-admin/firestore");

const {
  logger,
} = require("firebase-functions");

const nodemailer = require("nodemailer");

const {
  assertAccountActive,
} = require("./account_state_guard");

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

const {
  buildVerificationEmail,
  createChallengeId,
  createCodeDigest,
  createOpaqueToken,
  createTokenDigest,
  createVerificationCode,
  digestsEqual,
  maskEmailAddress,
  normalizeVerificationCode,
} = require("./two_step_access.logic");

const TWO_STEP_REGION = "us-central1";
const MAX_FACTOR_COUNT = 1;
const TWO_STEP_STATE_COLLECTION = "two_step_state";
const TWO_STEP_STATE_DOCUMENT = "current";
const TWO_STEP_ACCESS_COLLECTION = "two_step_email_challenges";
const EMAIL_CODE_EXPIRY_MS = 10 * 60 * 1000;
const EMAIL_CODE_RESEND_MS = 30 * 1000;
const EMAIL_REQUEST_WINDOW_MS = 15 * 60 * 1000;
const EMAIL_REQUEST_LIMIT = 5;
const EMAIL_CODE_ATTEMPT_LIMIT = 5;
const EMAIL_PROOF_EXPIRY_MS = 5 * 60 * 1000;
const TWO_STEP_ACCESS_GRANT_VALIDITY_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_TWO_STEP_ACCESS_GRANTS = 12;
const RECENT_AUTH_MAX_AGE_SECONDS = 10 * 60;

const BREVO_SMTP_KEY = defineSecret("BREVO_SMTP_KEY");

const BREVO_SMTP_HOST = defineString(
  "BREVO_SMTP_HOST",
  { default: "smtp-relay.brevo.com" },
);

const BREVO_SMTP_PORT = defineString(
  "BREVO_SMTP_PORT",
  { default: "587" },
);

const BREVO_SMTP_LOGIN = defineString(
  "BREVO_SMTP_LOGIN",
  { default: "" },
);

const BREVO_SMTP_FROM_EMAIL = defineString(
  "BREVO_SMTP_FROM_EMAIL",
  { default: "" },
);

const BREVO_SMTP_FROM_NAME = defineString(
  "BREVO_SMTP_FROM_NAME",
  { default: "VibeLink Security" },
);

let twoStepSmtpTransporter = null;

const callableOptions = {
  region: TWO_STEP_REGION,
  timeoutSeconds: 20,
  memory: "256MiB",
};

const emailCallableOptions = {
  ...callableOptions,
  timeoutSeconds: 30,
  secrets: [BREVO_SMTP_KEY],
};

async function requireAuthenticatedUser(request) {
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

function twoStepAccessRef(uid) {
  return getFirestore()
    .collection(TWO_STEP_ACCESS_COLLECTION)
    .doc(uid);
}

function normalizeSmtpPort(value) {
  const port = Number.parseInt(String(value || "587"), 10);
  return Number.isInteger(port) && port > 0 && port <= 65535
    ? port
    : 587;
}

function getTwoStepSmtpConfiguration() {
  const configuration = {
    host: String(BREVO_SMTP_HOST.value() || "").trim(),
    port: normalizeSmtpPort(BREVO_SMTP_PORT.value()),
    login: String(BREVO_SMTP_LOGIN.value() || "").trim(),
    password: String(BREVO_SMTP_KEY.value() || "").trim(),
    fromEmail: String(BREVO_SMTP_FROM_EMAIL.value() || "")
      .trim()
      .toLowerCase(),
    fromName: String(
      BREVO_SMTP_FROM_NAME.value() || "VibeLink Security",
    ).trim(),
  };

  if (
    !configuration.host ||
    !configuration.login ||
    !configuration.password ||
    !configuration.fromEmail
  ) {
    throw new HttpsError(
      "failed-precondition",
      "Security email delivery is not configured.",
    );
  }

  return configuration;
}

function getTwoStepSmtpTransporter(configuration) {
  if (twoStepSmtpTransporter) {
    return twoStepSmtpTransporter;
  }

  twoStepSmtpTransporter = nodemailer.createTransport({
    host: configuration.host,
    port: configuration.port,
    secure: configuration.port === 465,
    requireTLS: configuration.port !== 465,
    auth: {
      user: configuration.login,
      pass: configuration.password,
    },
    connectionTimeout: 15 * 1000,
    greetingTimeout: 15 * 1000,
    socketTimeout: 45 * 1000,
    tls: {
      minVersion: "TLSv1.2",
    },
  });

  return twoStepSmtpTransporter;
}

async function sendTwoStepEmailCode({ email, code, language }) {
  const configuration = getTwoStepSmtpConfiguration();
  const transporter = getTwoStepSmtpTransporter(configuration);
  const message = buildVerificationEmail({
    code,
    language,
    expiresMinutes: EMAIL_CODE_EXPIRY_MS / (60 * 1000),
  });
  const result = await transporter.sendMail({
    from: {
      name: configuration.fromName || "VibeLink Security",
      address: configuration.fromEmail,
    },
    to: [email],
    subject: message.subject,
    text: message.text,
    html: message.html,
    headers: {
      "X-VibeLink-Security-Verification": "two-step-access",
    },
  });
  const acceptedCount = Array.isArray(result.accepted)
    ? result.accepted.length
    : 0;
  const rejectedCount = Array.isArray(result.rejected)
    ? result.rejected.length
    : 0;

  if (acceptedCount === 0) {
    throw new HttpsError(
      "unavailable",
      "The confirmation email could not be delivered.",
    );
  }

  return {
    acceptedCount,
    rejectedCount,
    messageIdHash: result.messageId
      ? createTokenDigest(String(result.messageId)).slice(0, 24)
      : "",
  };
}

async function updateEmailChallengeDelivery({
  accessRef,
  challengeId,
  values,
}) {
  return getFirestore().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(accessRef);

    if (
      !snapshot.exists ||
      String(snapshot.data()?.challengeId || "") !== challengeId
    ) {
      return false;
    }

    transaction.update(accessRef, values);
    return true;
  });
}

function requireEligibleEmail(userRecord) {
  const email = String(userRecord.email || "").trim().toLowerCase();

  if (!email || !userRecord.emailVerified) {
    throw new HttpsError(
      "failed-precondition",
      "A verified email address is required.",
    );
  }

  return email;
}

function timestampMillis(value) {
  return typeof value?.toMillis === "function" ? value.toMillis() : 0;
}

function requireAccessInstallationId(request) {
  const installationId = normalizeInstallationId(
    request.data?.installationId,
  );

  if (!installationId) {
    throw new HttpsError(
      "invalid-argument",
      "A valid installation identifier is required.",
    );
  }

  return installationId;
}

function createInstallationGrantKey(installationId) {
  return `device_${createTokenDigest(installationId).slice(0, 48)}`;
}

function readDeviceAccessGrant(
  accessData,
  installationId,
  now,
) {
  const grantKey = createInstallationGrantKey(installationId);
  const grants = accessData?.deviceGrants;
  const grant = grants && typeof grants === "object"
    ? grants[grantKey]
    : null;
  const verifiedAt = timestampMillis(grant?.verifiedAt);
  const expiresAt = timestampMillis(grant?.expiresAt);
  const valid = Boolean(
    verifiedAt > 0 &&
    expiresAt > now,
  );

  return {
    grantKey,
    valid,
    verifiedAt,
    expiresAt,
  };
}

function createSettingsAccessOverview(grant) {
  return {
    valid: Boolean(grant?.valid),
    verifiedAt: grant?.valid
      ? new Date(grant.verifiedAt).toISOString()
      : "",
    expiresAt: grant?.valid
      ? new Date(grant.expiresAt).toISOString()
      : "",
    validityDays: TWO_STEP_ACCESS_GRANT_VALIDITY_MS / (24 * 60 * 60 * 1000),
  };
}

function createUpdatedDeviceGrants(accessData, grantKey, now) {
  const currentGrants = accessData?.deviceGrants;
  const activeEntries = Object.entries(
    currentGrants && typeof currentGrants === "object"
      ? currentGrants
      : {},
  )
    .filter(([key, value]) => (
      /^device_[a-f0-9]{48}$/.test(key) &&
      timestampMillis(value?.expiresAt) > now
    ))
    .sort((left, right) => (
      timestampMillis(right[1]?.expiresAt) -
      timestampMillis(left[1]?.expiresAt)
    ))
    .slice(0, MAX_TWO_STEP_ACCESS_GRANTS - 1);
  const grants = Object.fromEntries(activeEntries);

  grants[grantKey] = {
    verifiedAt: Timestamp.fromMillis(now),
    expiresAt: Timestamp.fromMillis(
      now + TWO_STEP_ACCESS_GRANT_VALIDITY_MS,
    ),
  };

  return grants;
}

function createOverview(
  userRecord,
  factors,
  revision = 0,
  settingsAccess = createSettingsAccessOverview(null),
) {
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
    settingsAccess,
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

const requestTwoStepEmailVerification = onCall(
  emailCallableOptions,
  async (request) => {
    const uid = await requireAuthenticatedUser(request);
    const userRecord = await getAuth().getUser(uid);
    const email = requireEligibleEmail(userRecord);
    const language = normalizeLanguage(request.data?.language);
    const installationId = requireAccessInstallationId(request);
    const installationIdHash = createTokenDigest(installationId);
    const now = Date.now();
    const code = createVerificationCode();
    const challengeId = createChallengeId();
    const salt = createChallengeId();
    const codeHash = createCodeDigest({
      uid,
      challengeId,
      salt,
      code,
    });
    const accessRef = twoStepAccessRef(uid);
    const db = getFirestore();

    const reservation = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(accessRef);
      const current = snapshot.data() || {};
      const existingGrant = readDeviceAccessGrant(
        current,
        installationId,
        now,
      );
      const currentExpiry = timestampMillis(current.expiresAt);
      const currentResendAt = timestampMillis(current.resendAvailableAt);

      if (existingGrant.valid) {
        return {
          accessGranted: true,
          verifiedAt: existingGrant.verifiedAt,
          expiresAt: existingGrant.expiresAt,
        };
      }

      if (
        current.challengeId &&
        current.codeHash &&
        digestsEqual(installationIdHash, current.installationIdHash) &&
        currentExpiry > now &&
        currentResendAt > now &&
        current.deliveryState !== "failed"
      ) {
        return {
          shouldSend: false,
          challengeId: String(current.challengeId),
          expiresAt: currentExpiry,
          resendAt: currentResendAt,
          deliveryState: String(current.deliveryState || "sending"),
        };
      }

      const storedWindowStart = timestampMillis(current.requestWindowStartedAt);
      const sameWindow = storedWindowStart > now - EMAIL_REQUEST_WINDOW_MS;
      const requestWindowStartedAt = sameWindow ? storedWindowStart : now;
      const requestCount = sameWindow
        ? Math.max(0, Number(current.requestCount || 0)) + 1
        : 1;

      if (requestCount > EMAIL_REQUEST_LIMIT) {
        return {
          limited: true,
          retryAt: requestWindowStartedAt + EMAIL_REQUEST_WINDOW_MS,
        };
      }

      const expiresAt = now + EMAIL_CODE_EXPIRY_MS;
      const resendAt = now + EMAIL_CODE_RESEND_MS;

      transaction.set(accessRef, {
        challengeId,
        codeHash,
        salt,
        attempts: 0,
        deliveryState: "sending",
        expiresAt: Timestamp.fromMillis(expiresAt),
        resendAvailableAt: Timestamp.fromMillis(resendAt),
        requestWindowStartedAt: Timestamp.fromMillis(requestWindowStartedAt),
        requestCount,
        proofTokenHash: FieldValue.delete(),
        proofExpiresAt: FieldValue.delete(),
        installationIdHash,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      return {
        shouldSend: true,
        challengeId,
        expiresAt,
        resendAt,
      };
    });

    if (reservation.accessGranted) {
      return {
        accessGranted: true,
        verifiedAt: new Date(reservation.verifiedAt).toISOString(),
        expiresAt: new Date(reservation.expiresAt).toISOString(),
        validityDays:
          TWO_STEP_ACCESS_GRANT_VALIDITY_MS / (24 * 60 * 60 * 1000),
      };
    }

    if (reservation.limited) {
      throw new HttpsError(
        "resource-exhausted",
        "Too many confirmation emails were requested.",
        {
          retryAfterSeconds: Math.max(
            1,
            Math.ceil((reservation.retryAt - now) / 1000),
          ),
        },
      );
    }

    if (reservation.shouldSend) {
      try {
        const delivery = await sendTwoStepEmailCode({ email, code, language });
        const stateUpdated = await updateEmailChallengeDelivery({
          accessRef,
          challengeId: reservation.challengeId,
          values: {
            deliveryState: "sent",
            deliveryProvider: "brevo_smtp",
            deliveryAcceptedCount: delivery.acceptedCount,
            deliveryRejectedCount: delivery.rejectedCount,
            deliveryMessageIdHash: delivery.messageIdHash,
            deliveredAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          },
        });

        logger.info("Two-step confirmation email accepted by SMTP.", {
          challengeReference: createTokenDigest(
            reservation.challengeId,
          ).slice(0, 12),
          acceptedCount: delivery.acceptedCount,
          rejectedCount: delivery.rejectedCount,
          messageIdReference: delivery.messageIdHash,
          stateUpdated,
        });
      } catch (error) {
        logger.warn("Two-step confirmation email could not be delivered.", {
          challengeReference: createTokenDigest(
            reservation.challengeId,
          ).slice(0, 12),
          errorCode: String(error?.code || "smtp-failed").slice(0, 120),
          responseCode: Number(error?.responseCode || 0),
        });

        await updateEmailChallengeDelivery({
          accessRef,
          challengeId: reservation.challengeId,
          values: {
            deliveryState: "failed",
            deliveryErrorCode: String(
              error?.code || "smtp-failed",
            ).slice(0, 120),
            expiresAt: Timestamp.fromMillis(now),
            resendAvailableAt: Timestamp.fromMillis(now),
            updatedAt: FieldValue.serverTimestamp(),
          },
        });

        if (error instanceof HttpsError) {
          throw error;
        }

        throw new HttpsError(
          "unavailable",
          "The confirmation email could not be delivered.",
        );
      }
    } else {
      logger.info("Two-step confirmation email request reused.", {
        challengeReference: createTokenDigest(
          reservation.challengeId,
        ).slice(0, 12),
        deliveryState: reservation.deliveryState,
        resendAfterSeconds: Math.max(
          0,
          Math.ceil((reservation.resendAt - now) / 1000),
        ),
      });
    }

    return {
      challengeId: reservation.challengeId,
      maskedEmail: maskEmailAddress(email),
      expiresInSeconds: Math.max(
        1,
        Math.ceil((reservation.expiresAt - now) / 1000),
      ),
      resendAfterSeconds: Math.max(
        0,
        Math.ceil((reservation.resendAt - now) / 1000),
      ),
      sent: Boolean(reservation.shouldSend),
      deliveryState: reservation.shouldSend
        ? "sent"
        : reservation.deliveryState === "sending"
          ? "sending"
          : "recently_sent",
    };
  },
);

const verifyTwoStepEmailCode = onCall(
  callableOptions,
  async (request) => {
    const uid = await requireAuthenticatedUser(request);
    const installationId = requireAccessInstallationId(request);
    const installationIdHash = createTokenDigest(installationId);
    const challengeId = String(request.data?.challengeId || "")
      .trim()
      .slice(0, 80);
    const code = normalizeVerificationCode(request.data?.code);

    if (!challengeId || !code) {
      throw new HttpsError(
        "invalid-argument",
        "A valid confirmation code is required.",
      );
    }

    const accessRef = twoStepAccessRef(uid);
    const db = getFirestore();
    const now = Date.now();
    const proofToken = createOpaqueToken();
    const proofTokenHash = createTokenDigest(proofToken);

    const result = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(accessRef);

      if (!snapshot.exists) {
        return { status: "missing" };
      }

      const data = snapshot.data() || {};
      const expiresAt = timestampMillis(data.expiresAt);
      const attempts = Math.max(0, Number(data.attempts || 0));

      if (String(data.challengeId || "") !== challengeId) {
        return { status: "missing" };
      }

      if (!digestsEqual(installationIdHash, data.installationIdHash)) {
        return { status: "missing" };
      }

      if (expiresAt <= now) {
        return { status: "expired" };
      }

      if (attempts >= EMAIL_CODE_ATTEMPT_LIMIT) {
        return { status: "locked" };
      }

      const submittedHash = createCodeDigest({
        uid,
        challengeId,
        salt: String(data.salt || ""),
        code,
      });

      if (!digestsEqual(submittedHash, data.codeHash)) {
        transaction.update(accessRef, {
          attempts: attempts + 1,
          updatedAt: FieldValue.serverTimestamp(),
        });

        return {
          status: attempts + 1 >= EMAIL_CODE_ATTEMPT_LIMIT
            ? "locked"
            : "incorrect",
        };
      }

      transaction.update(accessRef, {
        attempts: attempts + 1,
        codeHash: FieldValue.delete(),
        salt: FieldValue.delete(),
        proofTokenHash,
        proofExpiresAt: Timestamp.fromMillis(now + EMAIL_PROOF_EXPIRY_MS),
        verifiedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      return { status: "verified" };
    });

    if (result.status === "verified") {
      return {
        verified: true,
        verificationToken: proofToken,
        expiresInSeconds: EMAIL_PROOF_EXPIRY_MS / 1000,
      };
    }

    if (result.status === "incorrect") {
      throw new HttpsError(
        "invalid-argument",
        "The confirmation code is not correct.",
      );
    }

    if (result.status === "locked") {
      throw new HttpsError(
        "resource-exhausted",
        "Too many incorrect confirmation codes were entered.",
      );
    }

    throw new HttpsError(
      "deadline-exceeded",
      "The confirmation code has expired. Request a new one.",
    );
  },
);

const completeTwoStepAccessVerification = onCall(
  callableOptions,
  async (request) => {
    const uid = await requireAuthenticatedUser(request);
    const installationId = requireAccessInstallationId(request);
    const installationIdHash = createTokenDigest(installationId);
    const grantKey = createInstallationGrantKey(installationId);
    const challengeId = String(request.data?.challengeId || "")
      .trim()
      .slice(0, 80);
    const verificationToken = String(request.data?.verificationToken || "")
      .trim()
      .slice(0, 180);
    const authTime = Math.max(0, Number(request.auth?.token?.auth_time || 0));
    const currentSeconds = Math.floor(Date.now() / 1000);

    if (
      !challengeId ||
      !verificationToken ||
      !authTime ||
      currentSeconds - authTime > RECENT_AUTH_MAX_AGE_SECONDS
    ) {
      throw new HttpsError(
        "failed-precondition",
        "A recent password confirmation is required.",
      );
    }

    const accessRef = twoStepAccessRef(uid);
    const db = getFirestore();
    const now = Date.now();
    const submittedTokenHash = createTokenDigest(verificationToken);

    const completed = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(accessRef);

      if (!snapshot.exists) {
        return false;
      }

      const data = snapshot.data() || {};
      const proofExpiresAt = timestampMillis(data.proofExpiresAt);
      const matches = String(data.challengeId || "") === challengeId &&
        digestsEqual(installationIdHash, data.installationIdHash) &&
        proofExpiresAt > now &&
        digestsEqual(submittedTokenHash, data.proofTokenHash);

      if (!matches) {
        return false;
      }

      const deviceGrants = createUpdatedDeviceGrants(
        data,
        grantKey,
        now,
      );

      transaction.update(accessRef, {
        deviceGrants,
        challengeId: FieldValue.delete(),
        codeHash: FieldValue.delete(),
        salt: FieldValue.delete(),
        attempts: FieldValue.delete(),
        deliveryState: FieldValue.delete(),
        expiresAt: FieldValue.delete(),
        resendAvailableAt: FieldValue.delete(),
        proofTokenHash: FieldValue.delete(),
        proofExpiresAt: FieldValue.delete(),
        installationIdHash: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      return true;
    });

    if (!completed) {
      throw new HttpsError(
        "permission-denied",
        "The security confirmation is invalid or expired.",
      );
    }

    return {
      accessGranted: true,
      verifiedAt: new Date(now).toISOString(),
      expiresAt: new Date(
        now + TWO_STEP_ACCESS_GRANT_VALIDITY_MS,
      ).toISOString(),
      validityDays:
        TWO_STEP_ACCESS_GRANT_VALIDITY_MS / (24 * 60 * 60 * 1000),
    };
  },
);

const getTwoStepVerificationOverview = onCall(
  callableOptions,
  async (request) => {
    const uid = await requireAuthenticatedUser(request);
    const installationId = requireAccessInstallationId(request);
    const [userRecord, accessSnapshot] = await Promise.all([
      getAuth().getUser(uid),
      twoStepAccessRef(uid).get(),
    ]);
    const factors = normalizeAdminFactors(userRecord);
    const revision = await initializeStateIfMissing(uid, factors);
    const accessGrant = readDeviceAccessGrant(
      accessSnapshot.data() || {},
      installationId,
      Date.now(),
    );

    return createOverview(
      userRecord,
      factors,
      revision,
      createSettingsAccessOverview(accessGrant),
    );
  },
);

const reconcileTwoStepVerificationState = onCall(
  callableOptions,
  async (request) => {
    const uid = await requireAuthenticatedUser(request);
    const installationId = requireAccessInstallationId(request);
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
        installationId,
        language: normalizeLanguage(request.data?.language),
      });
    }

    const accessSnapshot = await twoStepAccessRef(uid).get();
    const accessGrant = readDeviceAccessGrant(
      accessSnapshot.data() || {},
      installationId,
      Date.now(),
    );

    return {
      changed: result.changed,
      revision: result.revision,
      overview: createOverview(
        userRecord,
        factors,
        result.revision,
        createSettingsAccessOverview(accessGrant),
      ),
    };
  },
);

module.exports = {
  completeTwoStepAccessVerification,
  getTwoStepVerificationOverview,
  reconcileTwoStepVerificationState,
  requestTwoStepEmailVerification,
  verifyTwoStepEmailCode,
};
