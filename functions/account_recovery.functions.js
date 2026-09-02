"use strict";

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
  defineString,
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

const nodemailer = require("nodemailer");

const {
  requireActiveAuthenticatedRequest,
} = require("./account_state_guard");

const {
  SECURITY_ALERT_TYPES,
  createSecurityAlert,
  normalizeInstallationId,
  normalizeLanguage,
  securityAlertInstallationsRef,
  securityAlertUserRef,
} = require("./security_alert_engine");

const {
  ACCOUNT_RECOVERY_STATES,
  createEmailCode,
  createRecoveryCaseId,
  createRecoveryCodes,
  createRecoverySecret,
  createSecureDigest,
  digestsEqual,
  filterRecoveryMethodsForReason,
  maskEmailAddress,
  maskPhoneNumber,
  normalizeRecoveryAdapterAvailability,
  normalizeEmailCode,
  normalizeRecoveryCode,
  normalizeRecoveryIdentifier,
  normalizeRecoveryReason,
  requiresIdentityVerificationForReason,
  serializeIdentityRecoveryMethods,
  serializeRecoveryMethods,
  shouldResetMfaAfterRecovery,
  validateNewPassword,
} = require("./account_recovery.logic");

const {
  revokeAllRememberedDeviceCredentialsForUser,
} = require("./remembered_device.functions");

const {
  revokeAllRememberedBrowsersForUser,
} = require("./remembered_browser.functions");

const {
  getRecoveryContactAvailability,
  notifyRecoveryContactCaseStarted,
  prepareRecoveryContactCase,
  writeRecoveryContactApprovals,
} = require("./recovery_contacts.functions");

const ACCOUNT_RECOVERY_REGION = "us-central1";
const ACCOUNT_RECOVERY_CASES = "account_recovery_cases";
const ACCOUNT_RECOVERY_SETTINGS = "account_recovery_settings";
const ACCOUNT_RECOVERY_RATE_LIMITS = "account_recovery_rate_limits";
const ACCOUNT_RECOVERY_REVIEW_QUEUE = "account_recovery_review_queue";
const ACCOUNT_IDENTITY_INDEX = "account_identity_index";
const LOGIN_ACTIVITY_COLLECTION = "user_login_activity";
const LOGIN_ACTIVITY_ENTRIES = "login_session_entries";
const SECURITY_ALERT_USERS = "user_security_alerts";
const TWO_STEP_STATE_COLLECTION = "two_step_state";
const TWO_STEP_STATE_DOCUMENT = "current";
const TWO_STEP_ACCESS_COLLECTION = "two_step_email_challenges";
const CASE_TTL_MS = 30 * 60 * 1000;
const EMAIL_CODE_TTL_MS = 10 * 60 * 1000;
const EMAIL_RESEND_MS = 30 * 1000;
const RECOVERY_ACCESS_TTL_MS = 10 * 60 * 1000;
const FOLLOWUP_TTL_MS = 24 * 60 * 60 * 1000;
const TRUSTED_APPROVAL_TTL_MS = 15 * 60 * 1000;
const IDENTITY_REVIEW_TTL_MS = 3 * 24 * 60 * 60 * 1000;
const IDENTITY_REVIEW_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const COMPLETED_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_STARTS = 5;
const RATE_LIMIT_MAX_IP_STARTS = 30;
const RATE_LIMIT_MAX_IDENTIFIER_STARTS = 12;
const MAX_CODE_ATTEMPTS = 5;
const MAX_CODE_DELIVERIES = 5;
const MAX_SESSION_REVOKE_PASSES = 10;
const SESSION_REVOKE_BATCH_SIZE = 200;
const RECENT_AUTH_SECONDS = 5 * 60;

const SECURITY_ALERT_HMAC_SECRET = defineSecret(
  "SECURITY_ALERT_HMAC_SECRET",
);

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

const ACCOUNT_RECOVERY_ENFORCE_APP_CHECK = defineBoolean(
  "ACCOUNT_RECOVERY_ENFORCE_APP_CHECK",
  { default: false },
);

const ACCOUNT_RECOVERY_MANUAL_REVIEW_ENABLED = defineBoolean(
  "ACCOUNT_RECOVERY_MANUAL_REVIEW_ENABLED",
  { default: false },
);

const publicCallableOptions = {
  region: ACCOUNT_RECOVERY_REGION,
  timeoutSeconds: 30,
  memory: "256MiB",
  enforceAppCheck: ACCOUNT_RECOVERY_ENFORCE_APP_CHECK,
  secrets: [SECURITY_ALERT_HMAC_SECRET, BREVO_SMTP_KEY],
};

const authenticatedCallableOptions = {
  region: ACCOUNT_RECOVERY_REGION,
  timeoutSeconds: 30,
  memory: "256MiB",
  enforceAppCheck: ACCOUNT_RECOVERY_ENFORCE_APP_CHECK,
  secrets: [SECURITY_ALERT_HMAC_SECRET],
};

const reviewerCallableOptions = {
  ...authenticatedCallableOptions,
  secrets: [SECURITY_ALERT_HMAC_SECRET, BREVO_SMTP_KEY],
};

let smtpTransporter = null;

function recoveryCaseRef(caseId) {
  return getFirestore().collection(ACCOUNT_RECOVERY_CASES).doc(caseId);
}

function recoverySettingsRef(uid) {
  return getFirestore().collection(ACCOUNT_RECOVERY_SETTINGS).doc(uid);
}

function recoveryReviewRef(caseId) {
  return getFirestore().collection(ACCOUNT_RECOVERY_REVIEW_QUEUE).doc(caseId);
}

function timestampMillis(value) {
  return typeof value?.toMillis === "function" ? value.toMillis() : 0;
}

function normalizeSessionId(value) {
  const sessionId = String(value || "").trim();
  return /^[A-Za-z0-9_-]{20,100}$/.test(sessionId) ? sessionId : "";
}

function isEffectivelyTrustedInstallation(data = {}) {
  if (!data.trusted || data.reported) {
    return false;
  }

  const trustedAt = timestampMillis(data.trustedAt);
  const reportedAt = timestampMillis(data.reportedAt);

  return Boolean(trustedAt && (!reportedAt || trustedAt > reportedAt));
}

async function getTrustedActiveInstallationIds(uid) {
  const [trustedSnapshot, activeSessionsSnapshot] = await Promise.all([
    securityAlertInstallationsRef(uid)
      .where("trusted", "==", true)
      .limit(50)
      .get(),
    getFirestore()
      .collection(LOGIN_ACTIVITY_COLLECTION)
      .doc(uid)
      .collection(LOGIN_ACTIVITY_ENTRIES)
      .where("status", "==", "active")
      .limit(100)
      .get(),
  ]);
  const activeInstallations = new Set(
    activeSessionsSnapshot.docs
      .map((entry) => normalizeInstallationId(entry.data()?.installationId))
      .filter(Boolean),
  );

  return trustedSnapshot.docs
    .filter((entry) => isEffectivelyTrustedInstallation(entry.data() || {}))
    .map((entry) => normalizeInstallationId(entry.id))
    .filter((installationId) => activeInstallations.has(installationId));
}

async function getRecoveryAdaptersForUser(uid, userRecord) {
  const [trustedInstallationIds, recoveryContacts] = await Promise.all([
    getTrustedActiveInstallationIds(uid),
    getRecoveryContactAvailability(uid),
  ]);

  return normalizeRecoveryAdapterAvailability({
    sms: false,
    whatsapp: false,
    trustedSession: trustedInstallationIds.length > 0,
    recoveryContacts: recoveryContacts.available,
    videoSelfie: false,
    identityDocument: false,
    manualReview: ACCOUNT_RECOVERY_MANUAL_REVIEW_ENABLED.value(),
  });
}

async function synchronizeMfaResetState({ uid, factorCount, caseId, reason }) {
  const rootRef = securityAlertUserRef(uid);
  const stateRef = rootRef
    .collection(TWO_STEP_STATE_COLLECTION)
    .doc(TWO_STEP_STATE_DOCUMENT);
  const accessRef = getFirestore()
    .collection(TWO_STEP_ACCESS_COLLECTION)
    .doc(uid);

  await getFirestore().runTransaction(async (transaction) => {
    const rootSnapshot = await transaction.get(rootRef);
    const currentRevision = Math.max(
      0,
      Number(rootSnapshot.data()?.twoStepRevision || 0),
    );

    transaction.set(stateRef, {
      enabled: false,
      factorCount: 0,
      factors: [],
      resetByAccountRecoveryAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      schemaVersion: 1,
    }, { merge: true });
    transaction.set(rootRef, {
      twoStepEnabled: false,
      twoStepFactorCount: 0,
      twoStepRevision: currentRevision + 1,
      twoStepUpdatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    transaction.delete(accessRef);
  });

  await recordRecoveryAlert({
    uid,
    type: SECURITY_ALERT_TYPES.TWO_STEP_DISABLED,
    caseId,
    reason,
  });

  logger.info("Two-step verification reset after strong account recovery.", {
    uid,
    caseId,
    factorCount: Math.max(0, Number(factorCount || 0)),
  });
}

async function requireTrustedSessionContext({
  uid,
  sessionId,
  installationId,
}) {
  const normalizedSessionId = normalizeSessionId(sessionId);
  const normalizedInstallationId = normalizeInstallationId(installationId);

  if (!normalizedSessionId || !normalizedInstallationId) {
    throw new HttpsError(
      "invalid-argument",
      "A valid trusted session is required.",
    );
  }

  const [sessionSnapshot, installationSnapshot] = await Promise.all([
    getFirestore()
      .collection(LOGIN_ACTIVITY_COLLECTION)
      .doc(uid)
      .collection(LOGIN_ACTIVITY_ENTRIES)
      .doc(normalizedSessionId)
      .get(),
    securityAlertInstallationsRef(uid)
      .doc(normalizedInstallationId)
      .get(),
  ]);
  const session = sessionSnapshot.data() || {};
  const installation = installationSnapshot.data() || {};

  if (
    !sessionSnapshot.exists ||
    session.status !== "active" ||
    normalizeInstallationId(session.installationId) !== normalizedInstallationId ||
    !installationSnapshot.exists ||
    !isEffectivelyTrustedInstallation(installation)
  ) {
    throw new HttpsError(
      "failed-precondition",
      "This session is not an active trusted device.",
    );
  }

  return {
    sessionId: normalizedSessionId,
    installationId: normalizedInstallationId,
  };
}

function requireRecoveryReviewer(request) {
  const uid = requireAuthenticatedUid(request);
  const claims = request.auth?.token || {};

  if (claims.admin !== true && claims.accountRecoveryReviewer !== true) {
    throw new HttpsError(
      "permission-denied",
      "Account recovery reviewer access is required.",
    );
  }

  return uid;
}

function requireHmacSecret() {
  const secret = String(SECURITY_ALERT_HMAC_SECRET.value() || "").trim();

  if (secret.length < 24) {
    throw new HttpsError(
      "failed-precondition",
      "Account recovery security is not configured.",
    );
  }

  return secret;
}

function requireAuthenticatedUid(request) {
  const uid = String(request.auth?.uid || "").trim();

  if (!uid) {
    throw new HttpsError("unauthenticated", "Authentication is required.");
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
    );
  }
}

function normalizeCaseId(value) {
  const caseId = String(value || "").trim();
  return /^[A-Za-z0-9_-]{20,80}$/.test(caseId) ? caseId : "";
}

function normalizeCaseToken(value) {
  const token = String(value || "").trim();
  return /^[A-Za-z0-9_-]{30,160}$/.test(token) ? token : "";
}

function getRequestAddress(request) {
  return String(request.rawRequest?.ip || "unknown").slice(0, 120);
}

function countUsableRecoveryCodes(settings = {}) {
  return Object.values(settings.codes || {}).filter(
    (entry) => entry?.hash && !entry?.usedAt && !entry?.revokedAt,
  ).length;
}

function createCaseTokenHash(secret, token) {
  return createSecureDigest(secret, "recovery-case-token", token);
}

function createEmailCodeHash(secret, uid, caseId, salt, code) {
  return createSecureDigest(
    secret,
    "recovery-email-code",
    uid,
    caseId,
    salt,
    code,
  );
}

function createRecoveryAccessHash(secret, uid, caseId, token) {
  return createSecureDigest(
    secret,
    "recovery-access",
    uid,
    caseId,
    token,
  );
}

function createRecoveryCodeHash(secret, uid, code) {
  return createSecureDigest(
    secret,
    "offline-recovery-code",
    uid,
    normalizeRecoveryCode(code),
  );
}

function parseSmtpPort(value) {
  const port = Number.parseInt(String(value || "587"), 10);
  return Number.isInteger(port) && port > 0 && port <= 65535
    ? port
    : 587;
}

function getSmtpConfiguration() {
  const configuration = {
    host: String(BREVO_SMTP_HOST.value() || "").trim(),
    port: parseSmtpPort(BREVO_SMTP_PORT.value()),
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
      "Account recovery email delivery is not configured.",
    );
  }

  return configuration;
}

function getSmtpTransporter(configuration) {
  if (smtpTransporter) {
    return smtpTransporter;
  }

  smtpTransporter = nodemailer.createTransport({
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

  return smtpTransporter;
}

function buildRecoveryEmail({ code, language }) {
  const romanian = normalizeLanguage(language) === "ro";

  if (romanian) {
    return {
      subject: "Codul tău pentru recuperarea contului VibeLink",
      text: [
        "A fost începută recuperarea contului tău VibeLink.",
        "",
        `Cod de confirmare: ${code}`,
        "Codul expiră în 10 minute.",
        "",
        "Dacă nu ai început recuperarea, nu comunica acest cod nimănui.",
      ].join("\n"),
      html: `
        <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2937">
          <h2 style="margin:0 0 12px">Recuperează-ți contul VibeLink</h2>
          <p>Folosește codul de mai jos pentru a confirma că ai acces la adresa ta verificată.</p>
          <p style="font-size:30px;font-weight:800;letter-spacing:8px;margin:24px 0">${code}</p>
          <p>Codul expiră în 10 minute.</p>
          <p style="color:#6b7280">Dacă nu ai început recuperarea, nu comunica acest cod nimănui.</p>
        </div>
      `,
    };
  }

  return {
    subject: "Your VibeLink account recovery code",
    text: [
      "Account recovery was started for your VibeLink account.",
      "",
      `Confirmation code: ${code}`,
      "The code expires in 10 minutes.",
      "",
      "If you did not start recovery, do not share this code with anyone.",
    ].join("\n"),
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2937">
        <h2 style="margin:0 0 12px">Recover your VibeLink account</h2>
        <p>Use the code below to confirm that you can access your verified address.</p>
        <p style="font-size:30px;font-weight:800;letter-spacing:8px;margin:24px 0">${code}</p>
        <p>The code expires in 10 minutes.</p>
        <p style="color:#6b7280">If you did not start recovery, do not share this code with anyone.</p>
      </div>
    `,
  };
}

async function sendRecoveryEmail({ email, code, language }) {
  const configuration = getSmtpConfiguration();
  const transporter = getSmtpTransporter(configuration);
  const message = buildRecoveryEmail({ code, language });
  const result = await transporter.sendMail({
    from: {
      name: configuration.fromName,
      address: configuration.fromEmail,
    },
    to: [email],
    subject: message.subject,
    text: message.text,
    html: message.html,
    headers: {
      "X-VibeLink-Security-Verification": "account-recovery",
    },
  });

  if (!Array.isArray(result.accepted) || result.accepted.length === 0) {
    throw new HttpsError(
      "unavailable",
      "The account recovery email could not be delivered.",
    );
  }
}

function buildRecoveryReviewEmail({ approved, language }) {
  const romanian = normalizeLanguage(language) === "ro";

  if (romanian) {
    return approved
      ? {
          subject: "Cererea ta de recuperare VibeLink a fost aprobată",
          text: [
            "Cererea ta de recuperare a fost aprobată.",
            "Revino la ecranul de recuperare deschis și apasă Verifică starea pentru a continua.",
            "Aprobarea expiră odată cu cererea de recuperare.",
          ].join("\n\n"),
          html: `
            <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2937">
              <h2 style="margin:0 0 12px">Recuperarea contului a fost aprobată</h2>
              <p>Revino la ecranul de recuperare deschis și apasă <strong>Verifică starea</strong> pentru a continua.</p>
              <p style="color:#6b7280">Aprobarea expiră odată cu cererea de recuperare.</p>
            </div>
          `,
        }
      : {
          subject: "Cererea ta de recuperare VibeLink nu a fost aprobată",
          text: [
            "Nu am putut aproba cererea ta de recuperare.",
            "Revino la VibeLink și încearcă o altă metodă disponibilă.",
          ].join("\n\n"),
          html: `
            <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2937">
              <h2 style="margin:0 0 12px">Cererea de recuperare nu a fost aprobată</h2>
              <p>Revino la VibeLink și încearcă o altă metodă disponibilă.</p>
            </div>
          `,
        };
  }

  return approved
    ? {
        subject: "Your VibeLink recovery request was approved",
        text: [
          "Your account recovery request was approved.",
          "Return to the open recovery screen and select Check status to continue.",
          "The approval expires with the recovery case.",
        ].join("\n\n"),
        html: `
          <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2937">
            <h2 style="margin:0 0 12px">Account recovery was approved</h2>
            <p>Return to the open recovery screen and select <strong>Check status</strong> to continue.</p>
            <p style="color:#6b7280">The approval expires with the recovery case.</p>
          </div>
        `,
      }
    : {
        subject: "Your VibeLink recovery request was not approved",
        text: [
          "We could not approve your account recovery request.",
          "Return to VibeLink and try another available recovery method.",
        ].join("\n\n"),
        html: `
          <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2937">
            <h2 style="margin:0 0 12px">Account recovery was not approved</h2>
            <p>Return to VibeLink and try another available recovery method.</p>
          </div>
        `,
      };
}

async function sendRecoveryReviewEmail({
  email,
  approved,
  language,
}) {
  const configuration = getSmtpConfiguration();
  const transporter = getSmtpTransporter(configuration);
  const message = buildRecoveryReviewEmail({ approved, language });
  const result = await transporter.sendMail({
    from: {
      name: configuration.fromName,
      address: configuration.fromEmail,
    },
    to: [email],
    subject: message.subject,
    text: message.text,
    html: message.html,
    headers: {
      "X-VibeLink-Security-Verification": "account-recovery-review",
    },
  });

  if (!Array.isArray(result.accepted) || result.accepted.length === 0) {
    throw new HttpsError(
      "unavailable",
      "The recovery review result email could not be delivered.",
    );
  }
}

async function claimStartRateLimit({ secret, request, identifier }) {
  const now = Date.now();
  const address = getRequestAddress(request);
  const collection = getFirestore().collection(ACCOUNT_RECOVERY_RATE_LIMITS);
  const buckets = [
    {
      key: createSecureDigest(
        secret,
        "account-recovery-rate-combined",
        address,
        identifier.type,
        identifier.value,
      ),
      maximum: RATE_LIMIT_MAX_STARTS,
    },
    {
      key: createSecureDigest(
        secret,
        "account-recovery-rate-ip",
        address,
      ),
      maximum: RATE_LIMIT_MAX_IP_STARTS,
    },
    {
      key: createSecureDigest(
        secret,
        "account-recovery-rate-identifier",
        identifier.type,
        identifier.value,
      ),
      maximum: RATE_LIMIT_MAX_IDENTIFIER_STARTS,
    },
  ].map((bucket) => ({ ...bucket, ref: collection.doc(bucket.key) }));

  return getFirestore().runTransaction(async (transaction) => {
    const snapshots = await Promise.all(
      buckets.map((bucket) => transaction.get(bucket.ref)),
    );
    const updates = buckets.map((bucket, index) => {
      const data = snapshots[index].data() || {};
      const windowStartedAt = timestampMillis(data.windowStartedAt);
      const sameWindow = windowStartedAt > now - RATE_LIMIT_WINDOW_MS;

      return {
        ...bucket,
        count: sameWindow ? Number(data.count || 0) + 1 : 1,
        windowStartedAt: sameWindow ? windowStartedAt : now,
      };
    });

    if (updates.some((bucket) => bucket.count > bucket.maximum)) {
      return false;
    }

    updates.forEach((bucket) => {
      transaction.set(bucket.ref, {
        count: bucket.count,
        windowStartedAt: Timestamp.fromMillis(bucket.windowStartedAt),
        updatedAt: FieldValue.serverTimestamp(),
        deleteAfter: Timestamp.fromMillis(now + RATE_LIMIT_WINDOW_MS * 2),
      }, { merge: true });
    });

    return true;
  });
}

async function findUserByIdentifier(identifier) {
  const auth = getAuth();

  try {
    if (identifier.type === "email") {
      return await auth.getUserByEmail(identifier.value);
    }

    if (identifier.type === "phone") {
      return await auth.getUserByPhoneNumber(identifier.value);
    }

    if (identifier.type === "username") {
      const indexSnapshot = await getFirestore()
        .collection(ACCOUNT_IDENTITY_INDEX)
        .doc(identifier.value)
        .get();
      const uid = String(indexSnapshot.data()?.uid || "");

      if (uid) {
        return await auth.getUser(uid);
      }

      const profileSnapshot = await getFirestore()
        .collection("users_profile")
        .where("username", "==", identifier.value)
        .limit(2)
        .get();

      return profileSnapshot.size === 1
        ? await auth.getUser(profileSnapshot.docs[0].id)
        : null;
    }
  } catch (error) {
    if (
      error?.code === "auth/user-not-found" ||
      error?.code === "auth/invalid-email" ||
      error?.code === "auth/invalid-phone-number"
    ) {
      return null;
    }

    throw error;
  }

  return null;
}

function isRecoverablePasswordUser(userRecord) {
  return Boolean(
    userRecord &&
    !userRecord.disabled &&
    userRecord.providerData?.some(
      (provider) => provider.providerId === "password",
    ),
  );
}

async function getCaseWithToken({ caseId, caseToken, secret }) {
  if (!caseId || !caseToken) {
    throw new HttpsError("invalid-argument", "A recovery case is required.");
  }

  const ref = recoveryCaseRef(caseId);
  const snapshot = await ref.get();

  if (!snapshot.exists) {
    throw new HttpsError("not-found", "The recovery case was not found.");
  }

  const data = snapshot.data() || {};
  const expectedTokenHash = createCaseTokenHash(secret, caseToken);

  if (!digestsEqual(expectedTokenHash, data.caseTokenHash)) {
    throw new HttpsError("permission-denied", "The recovery case is invalid.");
  }

  if (timestampMillis(data.expiresAt) <= Date.now()) {
    throw new HttpsError("deadline-exceeded", "The recovery case expired.");
  }

  return { ref, snapshot, data };
}

function serializeCase(data) {
  const adapters = normalizeRecoveryAdapterAvailability(data.adapters);

  return {
    state: String(data.state || ACCOUNT_RECOVERY_STATES.ACCOUNT_LOOKUP),
    status: String(data.status || "active"),
    reason: String(data.reason || "forgot_password"),
    selectedMethod: String(data.selectedMethod || ""),
    availableMethods: Array.isArray(data.availableMethods)
      ? data.availableMethods
      : [],
    account: data.account || null,
    resendAfterSeconds: Math.max(
      0,
      Math.ceil((timestampMillis(data.resendAvailableAt) - Date.now()) / 1000),
    ),
    expiresInSeconds: Math.max(
      0,
      Math.ceil((timestampMillis(data.expiresAt) - Date.now()) / 1000),
    ),
    adapters,
    identityMethods: Array.isArray(data.identityMethods)
      ? data.identityMethods
      : serializeIdentityRecoveryMethods(adapters),
    requiresIdentityVerification:
      requiresIdentityVerificationForReason(
        data.reason,
      ),
    identityRecoveryAvailable: Object.values(adapters).some(Boolean),
  };
}

async function recordRecoveryAlert({ uid, type, caseId, reason }) {
  try {
    await createSecurityAlert({
      uid,
      type,
      sourceEventId: `account-recovery:${type}:${caseId}`,
      metadata: {
        recoveryCaseId: caseId,
        recoveryReason: reason,
      },
      language: "en",
    });
  } catch (error) {
    logger.warn("Account recovery alert could not be recorded.", {
      uid,
      type,
      errorCode: String(error?.code || "unknown").slice(0, 100),
    });
  }
}

async function revokeLoginActivityForRecovery(uid) {
  const collection = getFirestore()
    .collection(LOGIN_ACTIVITY_COLLECTION)
    .doc(uid)
    .collection(LOGIN_ACTIVITY_ENTRIES);
  let revokedCount = 0;

  for (let pass = 0; pass < MAX_SESSION_REVOKE_PASSES; pass += 1) {
    const snapshot = await collection
      .where("status", "==", "active")
      .limit(SESSION_REVOKE_BATCH_SIZE)
      .get();

    if (snapshot.empty) {
      break;
    }

    const batch = getFirestore().batch();

    snapshot.docs.forEach((entry) => {
      batch.set(entry.ref, {
        status: "revoked",
        revokedAt: FieldValue.serverTimestamp(),
        revokedReason: "account_recovery",
        lastSeenAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    });

    await batch.commit();
    revokedCount += snapshot.size;

    if (snapshot.size < SESSION_REVOKE_BATCH_SIZE) {
      break;
    }
  }

  return revokedCount;
}

async function consumeOfflineRecoveryCode({
  uid,
  submittedHash,
  caseRef,
  caseId,
  secret,
  recoveryAccessToken,
  now,
}) {
  const settingsRef = recoverySettingsRef(uid);

  return getFirestore().runTransaction(async (transaction) => {
    const [settingsSnapshot, caseSnapshot] = await Promise.all([
      transaction.get(settingsRef),
      transaction.get(caseRef),
    ]);
    const latestCase = caseSnapshot.data() || {};
    const attempts = Math.max(0, Number(latestCase.attempts || 0));

    if (
      latestCase.state !== ACCOUNT_RECOVERY_STATES.CODE_VERIFICATION ||
      latestCase.selectedMethod !== "recovery_code" ||
      timestampMillis(latestCase.expiresAt) <= now ||
      attempts >= MAX_CODE_ATTEMPTS
    ) {
      return { verified: false, attempts, invalidState: true };
    }

    const codes = settingsSnapshot.data()?.codes || {};
    const codeId = Object.keys(codes).find((candidateId) => {
      const entry = codes[candidateId] || {};
      return entry.hash &&
        !entry.usedAt &&
        !entry.revokedAt &&
        digestsEqual(submittedHash, entry.hash);
    });

    if (!codeId) {
      transaction.set(caseRef, {
        attempts: attempts + 1,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      return { verified: false, attempts: attempts + 1 };
    }

    transaction.update(settingsRef, {
      [`codes.${codeId}.usedAt`]: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    transaction.set(caseRef, {
      state: ACCOUNT_RECOVERY_STATES.NEW_PASSWORD,
      status: "verified",
      attempts: attempts + 1,
      recoveryAccessHash: createRecoveryAccessHash(
        secret,
        uid,
        caseId,
        recoveryAccessToken,
      ),
      recoveryAccessExpiresAt: Timestamp.fromMillis(
        now + RECOVERY_ACCESS_TTL_MS,
      ),
      verifiedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    return { verified: true, attempts: attempts + 1 };
  });
}

async function verifyEmailCodeAndClaimAccess({
  caseRef,
  caseId,
  uid,
  code,
  secret,
  recoveryAccessToken,
  now,
}) {
  return getFirestore().runTransaction(async (transaction) => {
    const caseSnapshot = await transaction.get(caseRef);
    const latestCase = caseSnapshot.data() || {};
    const attempts = Math.max(0, Number(latestCase.attempts || 0));

    if (
      latestCase.state !== ACCOUNT_RECOVERY_STATES.CODE_VERIFICATION ||
      latestCase.selectedMethod !== "email" ||
      timestampMillis(latestCase.expiresAt) <= now ||
      attempts >= MAX_CODE_ATTEMPTS
    ) {
      return { verified: false, attempts, invalidState: true };
    }

    if (!code || timestampMillis(latestCase.emailCodeExpiresAt) <= now) {
      return { verified: false, attempts, expired: true };
    }

    const submittedHash = createEmailCodeHash(
      secret,
      uid,
      caseId,
      latestCase.emailCodeSalt,
      code,
    );

    if (!digestsEqual(submittedHash, latestCase.emailCodeHash)) {
      transaction.set(caseRef, {
        attempts: attempts + 1,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      return { verified: false, attempts: attempts + 1 };
    }

    transaction.set(caseRef, {
      state: ACCOUNT_RECOVERY_STATES.NEW_PASSWORD,
      status: "verified",
      attempts: attempts + 1,
      recoveryAccessHash: createRecoveryAccessHash(
        secret,
        uid,
        caseId,
        recoveryAccessToken,
      ),
      recoveryAccessExpiresAt: Timestamp.fromMillis(
        now + RECOVERY_ACCESS_TTL_MS,
      ),
      emailCodeHash: FieldValue.delete(),
      emailCodeSalt: FieldValue.delete(),
      verifiedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    return { verified: true, attempts: attempts + 1 };
  });
}

const startAccountRecovery = onCall(
  publicCallableOptions,
  async (request) => {
    const secret = requireHmacSecret();
    const identifier = normalizeRecoveryIdentifier(request.data?.identifier);

    if (identifier.type === "invalid") {
      throw new HttpsError(
        "invalid-argument",
        "Enter a valid email address, phone number, or username.",
      );
    }

    const rateLimitAllowed = await claimStartRateLimit({
      secret,
      request,
      identifier,
    });

    if (!rateLimitAllowed) {
      throw new HttpsError(
        "resource-exhausted",
        "Too many recovery attempts were started.",
      );
    }

    const userRecord = await findUserByIdentifier(identifier);

    if (!isRecoverablePasswordUser(userRecord)) {
      throw new HttpsError(
        "not-found",
        "No recoverable VibeLink account matches those details.",
      );
    }

    const [profileSnapshot, settingsSnapshot, adapters] = await Promise.all([
      getFirestore().collection("users_profile").doc(userRecord.uid).get(),
      recoverySettingsRef(userRecord.uid).get(),
      getRecoveryAdaptersForUser(userRecord.uid, userRecord),
    ]);
    const profile = profileSnapshot.data() || {};
    const recoverySettings = settingsSnapshot.data() || {};
    const profileUsername = normalizeRecoveryIdentifier(profile.username);
    const availableMethods = serializeRecoveryMethods({
      userRecord,
      recoveryCodesRemaining: countUsableRecoveryCodes(recoverySettings),
      adapters,
    });
    const identityMethods = serializeIdentityRecoveryMethods(adapters);
    const caseId = createRecoveryCaseId();
    const caseToken = createRecoverySecret();
    const now = Date.now();
    const reason = normalizeRecoveryReason(request.data?.reason);
    const account = {
      displayName: String(
        userRecord.displayName || profile.name || "VibeLink account",
      ).slice(0, 100),
      photoURL: String(
        userRecord.photoURL || profile.photoUrl || "",
      ).slice(0, 1000),
      email: maskEmailAddress(userRecord.email),
      phone: maskPhoneNumber(userRecord.phoneNumber),
      username: profileUsername.type === "username"
        ? profileUsername.value
        : "",
      hasMfa: Boolean(userRecord.multiFactor?.enrolledFactors?.length),
    };

    await recoveryCaseRef(caseId).set({
      uid: userRecord.uid,
      caseTokenHash: createCaseTokenHash(secret, caseToken),
      identifierHash: createSecureDigest(
        secret,
        "recovery-identifier",
        identifier.type,
        identifier.value,
      ),
      reason,
      state: ACCOUNT_RECOVERY_STATES.ACCOUNT_CONFIRMATION,
      status: "active",
      account,
      eligibleMethods: availableMethods,
      availableMethods,
      adapters,
      identityMethods,
      selectedMethod: null,
      attempts: 0,
      deliveryCount: 0,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      expiresAt: Timestamp.fromMillis(now + CASE_TTL_MS),
      deleteAfter: Timestamp.fromMillis(now + CASE_TTL_MS),
      schemaVersion: 1,
    });

    return {
      caseId,
      caseToken,
      ...serializeCase({
        state: ACCOUNT_RECOVERY_STATES.ACCOUNT_CONFIRMATION,
        status: "active",
        reason,
        account,
        availableMethods,
        adapters,
        identityMethods,
        expiresAt: Timestamp.fromMillis(now + CASE_TTL_MS),
      }),
    };
  },
);

const updateAccountRecoveryReason = onCall(
  publicCallableOptions,
  async (request) => {
    const secret = requireHmacSecret();
    const caseId = normalizeCaseId(request.data?.caseId);
    const caseToken = normalizeCaseToken(request.data?.caseToken);
    const reason = normalizeRecoveryReason(request.data?.reason);
    const { ref, data } = await getCaseWithToken({
      caseId,
      caseToken,
      secret,
    });

    if (data.status !== "active") {
      throw new HttpsError(
        "failed-precondition",
        "This recovery case cannot be changed.",
      );
    }

    const availableMethods = filterRecoveryMethodsForReason(
      data.eligibleMethods || data.availableMethods,
      reason,
    );

    const requiresIdentityVerification =
      requiresIdentityVerificationForReason(
        reason,
      );

    const nextState =
      requiresIdentityVerification ||
      availableMethods.length === 0
        ? ACCOUNT_RECOVERY_STATES.IDENTITY_METHOD_SELECTION
        : ACCOUNT_RECOVERY_STATES.METHOD_SELECTION;

    await ref.set({
      reason,
      availableMethods,
      state: nextState,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    return {
      ...serializeCase({
        ...data,
        reason,
        availableMethods,
        state: nextState,
      }),
    };
  },
);

const selectAccountRecoveryIdentityMethod = onCall(
  publicCallableOptions,
  async (request) => {
    const secret = requireHmacSecret();
    const caseId = normalizeCaseId(request.data?.caseId);
    const caseToken = normalizeCaseToken(request.data?.caseToken);
    const method = String(request.data?.method || "")
      .trim()
      .toLowerCase()
      .replaceAll("-", "_");
    const { ref, data } = await getCaseWithToken({
      caseId,
      caseToken,
      secret,
    });
    const allowedMethod = (data.identityMethods || []).find(
      (entry) => entry?.id === method && entry?.available === true,
    );

    if (!allowedMethod) {
      throw new HttpsError(
        "failed-precondition",
        "That identity recovery method is not available.",
      );
    }

    if (method === "trusted_session") {
      const trustedInstallations = await getTrustedActiveInstallationIds(
        data.uid,
      );

      if (!trustedInstallations.length) {
        throw new HttpsError(
          "failed-precondition",
          "No active trusted session is available.",
        );
      }
    }

    let recoveryContactRequest = null;

    if (method === "recovery_contacts") {
      recoveryContactRequest = await prepareRecoveryContactCase({
        caseId,
        ownerUid: data.uid,
        reason: data.reason,
        account: data.account || null,
      });
    }

    const contact = normalizeRecoveryIdentifier(request.data?.contactEmail);
    const language = normalizeLanguage(request.data?.language);

    if (method === "manual_review" && contact.type !== "email") {
      throw new HttpsError(
        "invalid-argument",
        "Enter a secure email address for the review result.",
      );
    }

    if (
      method === "manual_review" &&
      !ACCOUNT_RECOVERY_MANUAL_REVIEW_ENABLED.value()
    ) {
      throw new HttpsError(
        "failed-precondition",
        "Manual account recovery is not available.",
      );
    }

    const now = Date.now();
    const reviewTtl = method === "trusted_session"
      ? TRUSTED_APPROVAL_TTL_MS
      : method === "recovery_contacts"
        ? Math.max(
            1,
            recoveryContactRequest.expiresAt.toMillis() - now,
          )
        : IDENTITY_REVIEW_TTL_MS;
    const caseUpdate = {
      selectedMethod: method,
      state: ACCOUNT_RECOVERY_STATES.REVIEW_PENDING,
      status: "pending_review",
      reviewStartedAt: FieldValue.serverTimestamp(),
      reviewExpiresAt: Timestamp.fromMillis(now + reviewTtl),
      expiresAt: Timestamp.fromMillis(now + reviewTtl),
      deleteAfter: Timestamp.fromMillis(
        now + Math.max(reviewTtl, IDENTITY_REVIEW_RETENTION_MS),
      ),
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (recoveryContactRequest) {
      caseUpdate.recoveryContactCount = recoveryContactRequest.contactCount;
      caseUpdate.recoveryContactDecisions = recoveryContactRequest.decisions;
      caseUpdate.recoveryContactApprovalSummary = {
        approved: 0,
        rejected: 0,
        pending: recoveryContactRequest.contactCount,
        total: recoveryContactRequest.contactCount,
        required: 2,
        completed: false,
        impossible: false,
      };
    }

    if (contact.type === "email") {
      caseUpdate.secureContactEmail = contact.value;
      caseUpdate.secureContactEmailMasked = maskEmailAddress(contact.value);
      caseUpdate.reviewLanguage = language;
    }

    const batch = getFirestore().batch();
    batch.set(ref, caseUpdate, { merge: true });
    batch.set(getFirestore().collection(SECURITY_ALERT_USERS).doc(data.uid), {
      recoveryMethodsRevision: FieldValue.increment(1),
      recoveryMethodsUpdatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    if (method === "manual_review") {
      batch.set(recoveryReviewRef(caseId), {
        caseId,
        uid: data.uid,
        method,
        reason: data.reason,
        status: "pending",
        account: data.account || null,
        secureContactEmail: contact.value,
        language,
        submittedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        deleteAfter: Timestamp.fromMillis(now + IDENTITY_REVIEW_RETENTION_MS),
        schemaVersion: 1,
      }, { merge: true });
    }

    if (recoveryContactRequest) {
      writeRecoveryContactApprovals(batch, recoveryContactRequest);
    }

    await batch.commit();
    if (recoveryContactRequest) {
      await notifyRecoveryContactCaseStarted(recoveryContactRequest);
    }
    await recordRecoveryAlert({
      uid: data.uid,
      type: SECURITY_ALERT_TYPES.PASSWORD_RESET_REQUESTED,
      caseId,
      reason: data.reason,
    });

    return {
      method,
      state: ACCOUNT_RECOVERY_STATES.REVIEW_PENDING,
      status: "pending_review",
      secureContactEmail: caseUpdate.secureContactEmailMasked || "",
      expiresInSeconds: Math.floor(reviewTtl / 1000),
      pollAfterSeconds: 5,
    };
  },
);

const listAccountRecoveryReviewQueue = onCall(
  authenticatedCallableOptions,
  async (request) => {
    requireRecoveryReviewer(request);
    const requestedLimit = Number.parseInt(request.data?.limit, 10);
    const limit = Number.isInteger(requestedLimit)
      ? Math.min(50, Math.max(1, requestedLimit))
      : 25;
    const snapshot = await getFirestore()
      .collection(ACCOUNT_RECOVERY_REVIEW_QUEUE)
      .where("status", "==", "pending")
      .limit(50)
      .get();
    const now = Date.now();
    const requests = snapshot.docs
      .map((entry) => ({ id: entry.id, ...(entry.data() || {}) }))
      .filter((entry) => timestampMillis(entry.deleteAfter) > now)
      .sort((left, right) => (
        timestampMillis(left.submittedAt) - timestampMillis(right.submittedAt)
      ))
      .slice(0, limit)
      .map((entry) => ({
        caseId: entry.id,
        method: String(entry.method || "manual_review"),
        reason: String(entry.reason || "forgot_password"),
        account: entry.account || null,
        secureContactEmail: String(entry.secureContactEmail || ""),
        submittedAt: entry.submittedAt?.toDate?.()?.toISOString?.() || null,
        expiresAt: entry.deleteAfter?.toDate?.()?.toISOString?.() || null,
      }));

    return {
      requests,
      count: requests.length,
      generatedAt: new Date().toISOString(),
    };
  },
);

const getAccountRecoveryCaseStatus = onCall(
  publicCallableOptions,
  async (request) => {
    const secret = requireHmacSecret();
    const caseId = normalizeCaseId(request.data?.caseId);
    const caseToken = normalizeCaseToken(request.data?.caseToken);
    const { ref, data } = await getCaseWithToken({
      caseId,
      caseToken,
      secret,
    });

    if (
      data.status === "approved" ||
      data.state === ACCOUNT_RECOVERY_STATES.RECOVERY_APPROVED ||
      (
        data.status === "verified" &&
        data.state === ACCOUNT_RECOVERY_STATES.NEW_PASSWORD
      )
    ) {
      const recoveryAccessToken = createSecureDigest(
        secret,
        "approved-recovery-access",
        caseId,
        caseToken,
      );
      const now = Date.now();

      await ref.set({
        state: ACCOUNT_RECOVERY_STATES.NEW_PASSWORD,
        status: "verified",
        recoveryAccessHash: createRecoveryAccessHash(
          secret,
          data.uid,
          caseId,
          recoveryAccessToken,
        ),
        recoveryAccessExpiresAt: Timestamp.fromMillis(
          now + RECOVERY_ACCESS_TTL_MS,
        ),
        verifiedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      return {
        approved: true,
        state: ACCOUNT_RECOVERY_STATES.NEW_PASSWORD,
        status: "verified",
        recoveryAccessToken,
        expiresInSeconds: RECOVERY_ACCESS_TTL_MS / 1000,
      };
    }

    return {
      approved: false,
      state: String(data.state || ACCOUNT_RECOVERY_STATES.REVIEW_PENDING),
      status: String(data.status || "pending_review"),
      method: String(data.selectedMethod || ""),
      secureContactEmail: String(data.secureContactEmailMasked || ""),
      pollAfterSeconds: 5,
      expiresInSeconds: Math.max(
        0,
        Math.ceil((timestampMillis(data.expiresAt) - Date.now()) / 1000),
      ),
    };
  },
);

const getTrustedSessionRecoveryRequests = onCall(
  authenticatedCallableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    const context = await requireTrustedSessionContext({
      uid,
      sessionId: request.data?.currentSessionId,
      installationId: request.data?.installationId,
    });
    const snapshot = await getFirestore()
      .collection(ACCOUNT_RECOVERY_CASES)
      .where("uid", "==", uid)
      .limit(25)
      .get();
    const now = Date.now();
    const requests = snapshot.docs
      .map((entry) => ({ id: entry.id, ...(entry.data() || {}) }))
      .filter((entry) => (
        entry.selectedMethod === "trusted_session" &&
        entry.status === "pending_review" &&
        timestampMillis(entry.reviewExpiresAt) > now
      ))
      .map((entry) => ({
        caseId: entry.id,
        reason: String(entry.reason || "forgot_password"),
        requestedAt: entry.reviewStartedAt?.toDate?.()?.toISOString?.() || null,
        expiresAt: entry.reviewExpiresAt?.toDate?.()?.toISOString?.() || null,
        account: entry.account || null,
      }));

    return {
      requests,
      count: requests.length,
      installationId: context.installationId,
      generatedAt: new Date().toISOString(),
    };
  },
);

const decideTrustedSessionRecovery = onCall(
  authenticatedCallableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    const context = await requireTrustedSessionContext({
      uid,
      sessionId: request.data?.currentSessionId,
      installationId: request.data?.installationId,
    });
    const caseId = normalizeCaseId(request.data?.caseId);
    const decision = request.data?.decision === "approve"
      ? "approve"
      : request.data?.decision === "reject"
        ? "reject"
        : "";

    if (!caseId || !decision) {
      throw new HttpsError("invalid-argument", "A valid decision is required.");
    }

    const ref = recoveryCaseRef(caseId);
    const result = await getFirestore().runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      const data = snapshot.data() || {};

      if (
        !snapshot.exists ||
        data.uid !== uid ||
        data.selectedMethod !== "trusted_session" ||
        data.status !== "pending_review" ||
        timestampMillis(data.reviewExpiresAt) <= Date.now()
      ) {
        throw new HttpsError(
          "failed-precondition",
          "This trusted-session recovery request is no longer active.",
        );
      }

      const approved = decision === "approve";
      transaction.set(ref, {
        state: approved
          ? ACCOUNT_RECOVERY_STATES.RECOVERY_APPROVED
          : ACCOUNT_RECOVERY_STATES.RECOVERY_REJECTED_OR_ESCALATED,
        status: approved ? "approved" : "rejected",
        reviewedAt: FieldValue.serverTimestamp(),
        reviewedBySessionId: context.sessionId,
        reviewedByInstallationId: context.installationId,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      transaction.set(
        getFirestore().collection(SECURITY_ALERT_USERS).doc(uid),
        {
          recoveryMethodsRevision: FieldValue.increment(1),
          recoveryMethodsUpdatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      return { approved, reason: data.reason };
    });

    return {
      approved: result.approved,
      caseId,
    };
  },
);

const reviewAccountRecoveryCase = onCall(
  reviewerCallableOptions,
  async (request) => {
    const reviewerUid = requireRecoveryReviewer(request);
    const caseId = normalizeCaseId(request.data?.caseId);
    const decision = request.data?.decision === "approve"
      ? "approve"
      : request.data?.decision === "reject"
        ? "reject"
        : "";

    if (!caseId || !decision) {
      throw new HttpsError("invalid-argument", "A valid review decision is required.");
    }

    const caseRef = recoveryCaseRef(caseId);
    const reviewRef = recoveryReviewRef(caseId);
    const reviewResult = await getFirestore().runTransaction(async (transaction) => {
      const [caseSnapshot, reviewSnapshot] = await Promise.all([
        transaction.get(caseRef),
        transaction.get(reviewRef),
      ]);
      const recoveryCase = caseSnapshot.data() || {};
      const review = reviewSnapshot.data() || {};

      if (
        !caseSnapshot.exists ||
        !reviewSnapshot.exists ||
        recoveryCase.selectedMethod !== "manual_review" ||
        recoveryCase.status !== "pending_review" ||
        review.status !== "pending"
      ) {
        throw new HttpsError(
          "failed-precondition",
          "This manual recovery review is no longer pending.",
        );
      }

      const approved = decision === "approve";
      transaction.set(caseRef, {
        state: approved
          ? ACCOUNT_RECOVERY_STATES.RECOVERY_APPROVED
          : ACCOUNT_RECOVERY_STATES.RECOVERY_REJECTED_OR_ESCALATED,
        status: approved ? "approved" : "rejected",
        reviewedAt: FieldValue.serverTimestamp(),
        reviewerUid,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      transaction.set(reviewRef, {
        status: approved ? "approved" : "rejected",
        reviewedAt: FieldValue.serverTimestamp(),
        reviewerUid,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      return {
        approved,
        secureContactEmail: String(
          recoveryCase.secureContactEmail || review.secureContactEmail || "",
        ),
        language: normalizeLanguage(
          recoveryCase.reviewLanguage || review.language,
        ),
      };
    });

    if (reviewResult.secureContactEmail) {
      try {
        await sendRecoveryReviewEmail({
          email: reviewResult.secureContactEmail,
          approved: reviewResult.approved,
          language: reviewResult.language,
        });
      } catch (error) {
        logger.warn("Account recovery review email delivery failed.", {
          caseId,
          approved: reviewResult.approved,
          errorCode: String(error?.code || "smtp-failed").slice(0, 100),
        });
      }
    }

    return { reviewed: true, approved: reviewResult.approved };
  },
);

const selectAccountRecoveryMethod = onCall(
  publicCallableOptions,
  async (request) => {
    const secret = requireHmacSecret();
    const caseId = normalizeCaseId(request.data?.caseId);
    const caseToken = normalizeCaseToken(request.data?.caseToken);
    const method = String(request.data?.method || "").trim();
    const language = normalizeLanguage(request.data?.language);
    const { ref, data } = await getCaseWithToken({
      caseId,
      caseToken,
      secret,
    });
    const allowedMethod = (data.availableMethods || []).find(
      (entry) => entry?.id === method,
    );

    if (!allowedMethod) {
      throw new HttpsError(
        "failed-precondition",
        "That recovery method is not available.",
      );
    }

    if (method === "recovery_code") {
      await ref.set({
        selectedMethod: method,
        state: ACCOUNT_RECOVERY_STATES.CODE_VERIFICATION,
        attempts: 0,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      await recordRecoveryAlert({
        uid: data.uid,
        type: SECURITY_ALERT_TYPES.PASSWORD_RESET_REQUESTED,
        caseId,
        reason: data.reason,
      });

      return {
        method,
        state: ACCOUNT_RECOVERY_STATES.CODE_VERIFICATION,
        destination: "",
        resendAfterSeconds: 0,
      };
    }

    const now = Date.now();
    const resendAt = timestampMillis(data.resendAvailableAt);

    if (
      data.selectedMethod === "email" &&
      data.emailCodeHash &&
      resendAt > now &&
      timestampMillis(data.emailCodeExpiresAt) > now
    ) {
      return {
        method: "email",
        state: ACCOUNT_RECOVERY_STATES.CODE_VERIFICATION,
        destination: String(allowedMethod.destination || ""),
        resendAfterSeconds: Math.ceil((resendAt - now) / 1000),
      };
    }

    const deliveryCount = Math.max(0, Number(data.deliveryCount || 0)) + 1;

    if (deliveryCount > MAX_CODE_DELIVERIES) {
      throw new HttpsError(
        "resource-exhausted",
        "Too many recovery codes were requested.",
      );
    }

    const userRecord = await getAuth().getUser(data.uid);

    if (!userRecord.email || !userRecord.emailVerified) {
      throw new HttpsError(
        "failed-precondition",
        "The verified recovery email is no longer available.",
      );
    }

    const code = createEmailCode();
    const salt = createRecoverySecret();

    await ref.set({
      selectedMethod: "email",
      state: ACCOUNT_RECOVERY_STATES.CODE_VERIFICATION,
      attempts: 0,
      deliveryCount,
      emailCodeHash: createEmailCodeHash(
        secret,
        data.uid,
        caseId,
        salt,
        code,
      ),
      emailCodeSalt: salt,
      emailCodeExpiresAt: Timestamp.fromMillis(now + EMAIL_CODE_TTL_MS),
      resendAvailableAt: Timestamp.fromMillis(now + EMAIL_RESEND_MS),
      deliveryState: "sending",
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    try {
      await sendRecoveryEmail({
        email: userRecord.email,
        code,
        language,
      });
      await ref.set({
        deliveryState: "sent",
        deliveredAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    } catch (error) {
      await ref.set({
        deliveryState: "failed",
        emailCodeExpiresAt: Timestamp.fromMillis(now),
        resendAvailableAt: Timestamp.fromMillis(now),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      logger.warn("Account recovery email delivery failed.", {
        uid: data.uid,
        caseId,
        errorCode: String(error?.code || "smtp-failed").slice(0, 100),
      });

      if (error instanceof HttpsError) {
        throw error;
      }

      throw new HttpsError(
        "unavailable",
        "The account recovery email could not be delivered.",
      );
    }

    await recordRecoveryAlert({
      uid: data.uid,
      type: SECURITY_ALERT_TYPES.PASSWORD_RESET_REQUESTED,
      caseId,
      reason: data.reason,
    });

    return {
      method: "email",
      state: ACCOUNT_RECOVERY_STATES.CODE_VERIFICATION,
      destination: maskEmailAddress(userRecord.email),
      resendAfterSeconds: EMAIL_RESEND_MS / 1000,
    };
  },
);

const verifyAccountRecoveryMethod = onCall(
  publicCallableOptions,
  async (request) => {
    const secret = requireHmacSecret();
    const caseId = normalizeCaseId(request.data?.caseId);
    const caseToken = normalizeCaseToken(request.data?.caseToken);
    const { ref, data } = await getCaseWithToken({
      caseId,
      caseToken,
      secret,
    });
    const method = String(data.selectedMethod || "");
    const now = Date.now();
    const attempts = Math.max(0, Number(data.attempts || 0));

    if (data.state !== ACCOUNT_RECOVERY_STATES.CODE_VERIFICATION) {
      throw new HttpsError(
        "failed-precondition",
        "The recovery case is not waiting for a code.",
      );
    }

    if (attempts >= MAX_CODE_ATTEMPTS) {
      throw new HttpsError(
        "resource-exhausted",
        "Too many incorrect recovery codes were entered.",
      );
    }

    if (method === "email") {
      const code = normalizeEmailCode(request.data?.code);
      const recoveryAccessToken = createRecoverySecret();
      const result = await verifyEmailCodeAndClaimAccess({
        caseRef: ref,
        caseId,
        uid: data.uid,
        code,
        secret,
        recoveryAccessToken,
        now,
      });

      if (!result.verified) {
        throw new HttpsError(
          result.attempts >= MAX_CODE_ATTEMPTS
            ? "resource-exhausted"
            : result.expired
              ? "deadline-exceeded"
              : result.invalidState
                ? "failed-precondition"
                : "invalid-argument",
          result.expired
            ? "The email confirmation code expired."
            : result.invalidState
              ? "The recovery case is no longer waiting for this code."
              : "The recovery code is not correct.",
        );
      }

      return {
        verified: true,
        state: ACCOUNT_RECOVERY_STATES.NEW_PASSWORD,
        recoveryAccessToken,
        expiresInSeconds: RECOVERY_ACCESS_TTL_MS / 1000,
      };
    } else if (method === "recovery_code") {
      const code = normalizeRecoveryCode(request.data?.code);
      const submittedHash = createRecoveryCodeHash(secret, data.uid, code);
      const recoveryAccessToken = createRecoverySecret();
      const result = await consumeOfflineRecoveryCode({
        uid: data.uid,
        submittedHash,
        caseRef: ref,
        caseId,
        secret,
        recoveryAccessToken,
        now,
      });

      if (!result.verified) {
        throw new HttpsError(
          result.attempts >= MAX_CODE_ATTEMPTS
            ? "resource-exhausted"
            : result.invalidState
              ? "failed-precondition"
              : "invalid-argument",
          result.invalidState
            ? "The recovery case is no longer waiting for this code."
            : "The recovery code is not correct.",
        );
      }

      return {
        verified: true,
        state: ACCOUNT_RECOVERY_STATES.NEW_PASSWORD,
        recoveryAccessToken,
        expiresInSeconds: RECOVERY_ACCESS_TTL_MS / 1000,
      };
    } else {
      throw new HttpsError(
        "failed-precondition",
        "The selected recovery method is not supported.",
      );
    }
  },
);

const completeAccountRecoveryPassword = onCall(
  publicCallableOptions,
  async (request) => {
    const secret = requireHmacSecret();
    const caseId = normalizeCaseId(request.data?.caseId);
    const caseToken = normalizeCaseToken(request.data?.caseToken);
    const accessToken = normalizeCaseToken(request.data?.recoveryAccessToken);
    const password = String(request.data?.password || "");
    const passwordResult = validateNewPassword(password);
    const { ref, data } = await getCaseWithToken({
      caseId,
      caseToken,
      secret,
    });
    const now = Date.now();
    const submittedAccessHash = createRecoveryAccessHash(
      secret,
      data.uid,
      caseId,
      accessToken,
    );

    if (!passwordResult.valid) {
      throw new HttpsError(
        "invalid-argument",
        "The new password does not meet the security requirements.",
        { requirements: passwordResult.errors },
      );
    }

    if (
      data.state !== ACCOUNT_RECOVERY_STATES.NEW_PASSWORD ||
      timestampMillis(data.recoveryAccessExpiresAt) <= now ||
      !digestsEqual(submittedAccessHash, data.recoveryAccessHash)
    ) {
      throw new HttpsError(
        "permission-denied",
        "The verified recovery access expired.",
      );
    }

    const updateClaimed = await getFirestore().runTransaction(
      async (transaction) => {
        const latestSnapshot = await transaction.get(ref);
        const latest = latestSnapshot.data() || {};
        const latestAccessValid =
          latest.state === ACCOUNT_RECOVERY_STATES.NEW_PASSWORD &&
          timestampMillis(latest.recoveryAccessExpiresAt) > now &&
          digestsEqual(submittedAccessHash, latest.recoveryAccessHash);

        if (!latestAccessValid) {
          return false;
        }

        transaction.set(ref, {
          state: "password_update_in_progress",
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });

        return true;
      },
    );

    if (!updateClaimed) {
      throw new HttpsError(
        "aborted",
        "The password update is already being processed.",
      );
    }

    try {
      const userBeforeUpdate = await getAuth().getUser(data.uid);
      const factorCountBefore =
        userBeforeUpdate.multiFactor?.enrolledFactors?.length || 0;
      const mfaReset = factorCountBefore > 0 && shouldResetMfaAfterRecovery({
        reason: data.reason,
        selectedMethod: data.selectedMethod,
      });
      const authUpdate = { password };

      if (mfaReset) {
        authUpdate.multiFactor = { enrolledFactors: [] };
      }

      await getAuth().updateUser(data.uid, authUpdate);
      await getAuth().revokeRefreshTokens(data.uid);
      const revokedSessionCount = await revokeLoginActivityForRecovery(data.uid);
      const revokedRememberedDeviceCount =
        await revokeAllRememberedDeviceCredentialsForUser(
          data.uid,
          "account_recovery",
        );
      const revokedRememberedBrowserCount =
        await revokeAllRememberedBrowsersForUser(
          data.uid,
          "account_recovery",
        );
      const userRecord = await getAuth().getUser(data.uid);

      if (mfaReset) {
        try {
          await synchronizeMfaResetState({
            uid: data.uid,
            factorCount: factorCountBefore,
            caseId,
            reason: data.reason,
          });
        } catch (error) {
          logger.error("Two-step recovery state synchronization failed.", {
            uid: data.uid,
            caseId,
            errorCode: String(error?.code || "unknown").slice(0, 100),
          });
        }
      }

      await ref.set({
        state: ACCOUNT_RECOVERY_STATES.CONTACT_INFORMATION_REVIEW,
        status: "awaiting_secure_review",
        recoveryAccessHash: FieldValue.delete(),
        recoveryAccessExpiresAt: FieldValue.delete(),
        passwordChangedAt: FieldValue.serverTimestamp(),
        sessionsRevokedAt: FieldValue.serverTimestamp(),
        revokedSessionCount,
        revokedRememberedDeviceCount,
        revokedRememberedBrowserCount,
        mfaReset,
        mfaResetFactorCount: mfaReset ? factorCountBefore : 0,
        mfaResetAt: mfaReset
          ? FieldValue.serverTimestamp()
          : FieldValue.delete(),
        followupExpiresAt: Timestamp.fromMillis(now + FOLLOWUP_TTL_MS),
        expiresAt: Timestamp.fromMillis(now + FOLLOWUP_TTL_MS),
        deleteAfter: Timestamp.fromMillis(now + FOLLOWUP_TTL_MS),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      await recordRecoveryAlert({
        uid: data.uid,
        type: SECURITY_ALERT_TYPES.PASSWORD_RESET_COMPLETED,
        caseId,
        reason: data.reason,
      });

      return {
        passwordUpdated: true,
        state: ACCOUNT_RECOVERY_STATES.CONTACT_INFORMATION_REVIEW,
        followupRequired: true,
        accountUid: data.uid,
        revokedSessionCount,
        revokedRememberedDeviceCount,
        revokedRememberedBrowserCount,
        mfaReset,
        account: {
          email: maskEmailAddress(userRecord.email),
          phone: maskPhoneNumber(userRecord.phoneNumber),
          hasMfa: Boolean(userRecord.multiFactor?.enrolledFactors?.length),
          mfaReset,
        },
      };
    } catch (error) {
      await ref.set({
        state: ACCOUNT_RECOVERY_STATES.NEW_PASSWORD,
        status: "verified",
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      logger.error("Account recovery password update failed.", {
        uid: data.uid,
        caseId,
        errorCode: String(error?.code || "unknown").slice(0, 100),
      });

      throw new HttpsError(
        "internal",
        "The new password could not be saved securely.",
      );
    }
  },
);

const getAccountRecoveryFollowup = onCall(
  authenticatedCallableOptions,
  async (request) => {
    const uid = requireAuthenticatedUid(request);
    const secret = requireHmacSecret();
    const caseId = normalizeCaseId(request.data?.caseId);
    const caseToken = normalizeCaseToken(request.data?.caseToken);
    const { data } = await getCaseWithToken({
      caseId,
      caseToken,
      secret,
    });

    if (data.uid !== uid) {
      throw new HttpsError(
        "permission-denied",
        "This recovery case belongs to another account.",
      );
    }

    if (data.state !== ACCOUNT_RECOVERY_STATES.CONTACT_INFORMATION_REVIEW) {
      return {
        required: false,
        state: data.state,
      };
    }

    const userRecord = await getAuth().getUser(uid);

    return {
      required: true,
      state: ACCOUNT_RECOVERY_STATES.CONTACT_INFORMATION_REVIEW,
      account: {
        email: maskEmailAddress(userRecord.email),
        emailVerified: Boolean(userRecord.emailVerified),
        phone: maskPhoneNumber(userRecord.phoneNumber),
        hasMfa: Boolean(userRecord.multiFactor?.enrolledFactors?.length),
        factorCount: userRecord.multiFactor?.enrolledFactors?.length || 0,
        mfaReset: data.mfaReset === true,
      },
      sessionsRevoked: Boolean(data.sessionsRevokedAt),
      revokedSessionCount: Math.max(0, Number(data.revokedSessionCount || 0)),
    };
  },
);

const completeAccountRecoveryFollowup = onCall(
  authenticatedCallableOptions,
  async (request) => {
    const uid = requireAuthenticatedUid(request);
    const secret = requireHmacSecret();
    const caseId = normalizeCaseId(request.data?.caseId);
    const caseToken = normalizeCaseToken(request.data?.caseToken);
    const contactsReviewed = request.data?.contactsReviewed === true;
    const mfaReviewed = request.data?.mfaReviewed === true;
    const { ref, data } = await getCaseWithToken({
      caseId,
      caseToken,
      secret,
    });

    if (data.uid !== uid) {
      throw new HttpsError(
        "permission-denied",
        "This recovery case belongs to another account.",
      );
    }

    if (
      data.state !== ACCOUNT_RECOVERY_STATES.CONTACT_INFORMATION_REVIEW ||
      !contactsReviewed ||
      !mfaReviewed
    ) {
      throw new HttpsError(
        "failed-precondition",
        "Review the contact information and two-step protection first.",
      );
    }

    const now = Date.now();

    await ref.set({
      state: ACCOUNT_RECOVERY_STATES.RECOVERY_COMPLETED,
      status: "completed",
      contactsReviewedAt: FieldValue.serverTimestamp(),
      mfaReviewedAt: FieldValue.serverTimestamp(),
      completedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      expiresAt: Timestamp.fromMillis(now + COMPLETED_RETENTION_MS),
      deleteAfter: Timestamp.fromMillis(now + COMPLETED_RETENTION_MS),
    }, { merge: true });

    return {
      completed: true,
      state: ACCOUNT_RECOVERY_STATES.RECOVERY_COMPLETED,
    };
  },
);

const getRecoveryMethodsOverview = onCall(
  authenticatedCallableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    const userRecord = await getAuth().getUser(uid);
    const [
      settingsSnapshot,
      securityStateSnapshot,
      adapters,
      recoveryCasesSnapshot,
    ] = await Promise.all([
      recoverySettingsRef(uid).get(),
      getFirestore().collection(SECURITY_ALERT_USERS).doc(uid).get(),
      getRecoveryAdaptersForUser(uid, userRecord),
      getFirestore()
        .collection(ACCOUNT_RECOVERY_CASES)
        .where("uid", "==", uid)
        .limit(25)
        .get(),
    ]);
    const settings = settingsSnapshot.data() || {};
    const now = Date.now();
    const trustedSessionRequests = recoveryCasesSnapshot.docs
      .map((entry) => ({ id: entry.id, ...(entry.data() || {}) }))
      .filter((entry) => (
        entry.selectedMethod === "trusted_session" &&
        entry.status === "pending_review" &&
        timestampMillis(entry.reviewExpiresAt) > now
      ))
      .map((entry) => ({
        caseId: entry.id,
        reason: String(entry.reason || "forgot_password"),
        requestedAt: entry.reviewStartedAt?.toDate?.()?.toISOString?.() || null,
        expiresAt: entry.reviewExpiresAt?.toDate?.()?.toISOString?.() || null,
      }));

    return {
      email: {
        configured: Boolean(userRecord.email && userRecord.emailVerified),
        destination: maskEmailAddress(userRecord.email),
        verified: Boolean(userRecord.emailVerified),
      },
      phone: {
        configured: Boolean(userRecord.phoneNumber),
        destination: maskPhoneNumber(userRecord.phoneNumber),
        availableForRecovery: Boolean(adapters.sms || adapters.whatsapp),
      },
      authenticator: {
        configured: Boolean(userRecord.multiFactor?.enrolledFactors?.length),
        factorCount: userRecord.multiFactor?.enrolledFactors?.length || 0,
        availableForRecovery: false,
      },
      recoveryCodes: {
        configured: countUsableRecoveryCodes(settings) > 0,
        remaining: countUsableRecoveryCodes(settings),
        generatedAt: settings.generatedAt?.toDate?.()?.toISOString?.() || null,
      },
      adapters,
      identityMethods: serializeIdentityRecoveryMethods(adapters),
      trustedSessionRequests,
      revision: Math.max(
        0,
        Number(securityStateSnapshot.data()?.recoveryMethodsRevision || 0),
      ),
      generatedAt: new Date().toISOString(),
    };
  },
);

const regenerateRecoveryCodes = onCall(
  authenticatedCallableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    requireRecentAuthentication(request);
    const secret = requireHmacSecret();
    const codes = createRecoveryCodes(10);
    const storedCodes = {};

    codes.forEach((code) => {
      const codeId = createRecoveryCaseId();
      storedCodes[codeId] = {
        hash: createRecoveryCodeHash(secret, uid, code),
        createdAt: Timestamp.now(),
        usedAt: null,
        revokedAt: null,
      };
    });

    const db = getFirestore();
    const batch = db.batch();

    batch.set(recoverySettingsRef(uid), {
      uid,
      codes: storedCodes,
      generatedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      schemaVersion: 1,
    }, {
      mergeFields: [
        "uid",
        "codes",
        "generatedAt",
        "updatedAt",
        "schemaVersion",
      ],
    });
    batch.set(db.collection(SECURITY_ALERT_USERS).doc(uid), {
      recoveryMethodsRevision: FieldValue.increment(1),
      recoveryMethodsUpdatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    await batch.commit();

    await recordRecoveryAlert({
      uid,
      type: SECURITY_ALERT_TYPES.RECOVERY_CODES_REGENERATED,
      caseId: createRecoveryCaseId(),
      reason: "preventive_setup",
    });

    return {
      codes,
      remaining: codes.length,
      generatedAt: new Date().toISOString(),
    };
  },
);

const disableRecoveryCodes = onCall(
  authenticatedCallableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    requireRecentAuthentication(request);

    const db = getFirestore();
    const batch = db.batch();

    batch.set(recoverySettingsRef(uid), {
      codes: {},
      disabledAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    }, {
      mergeFields: [
        "codes",
        "disabledAt",
        "updatedAt",
      ],
    });
    batch.set(db.collection(SECURITY_ALERT_USERS).doc(uid), {
      recoveryMethodsRevision: FieldValue.increment(1),
      recoveryMethodsUpdatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    await batch.commit();

    await recordRecoveryAlert({
      uid,
      type: SECURITY_ALERT_TYPES.RECOVERY_METHOD_REMOVED,
      caseId: createRecoveryCaseId(),
      reason: "recovery_codes_disabled",
    });

    return {
      disabled: true,
      remaining: 0,
    };
  },
);

const cleanupAccountRecoveryCases = onSchedule(
  {
    schedule: "every day 03:25",
    timeZone: "Europe/Bucharest",
    region: ACCOUNT_RECOVERY_REGION,
    timeoutSeconds: 120,
    memory: "256MiB",
  },
  async () => {
    const now = Timestamp.now();
    const collections = [
      ACCOUNT_RECOVERY_CASES,
      ACCOUNT_RECOVERY_RATE_LIMITS,
      ACCOUNT_RECOVERY_REVIEW_QUEUE,
    ];
    let deleted = 0;

    for (const collectionName of collections) {
      for (let pass = 0; pass < 10; pass += 1) {
        const snapshot = await getFirestore()
          .collection(collectionName)
          .where("deleteAfter", "<=", now)
          .limit(250)
          .get();

        if (snapshot.empty) {
          break;
        }

        const batch = getFirestore().batch();
        snapshot.docs.forEach((entry) => batch.delete(entry.ref));
        await batch.commit();
        deleted += snapshot.size;

        if (snapshot.size < 250) {
          break;
        }
      }
    }

    logger.info("Expired account recovery records cleaned.", { deleted });
  },
);

module.exports = {
  cleanupAccountRecoveryCases,
  completeAccountRecoveryFollowup,
  completeAccountRecoveryPassword,
  decideTrustedSessionRecovery,
  disableRecoveryCodes,
  getAccountRecoveryCaseStatus,
  getAccountRecoveryFollowup,
  getRecoveryMethodsOverview,
  getTrustedSessionRecoveryRequests,
  listAccountRecoveryReviewQueue,
  regenerateRecoveryCodes,
  reviewAccountRecoveryCase,
  selectAccountRecoveryMethod,
  selectAccountRecoveryIdentityMethod,
  startAccountRecovery,
  updateAccountRecoveryReason,
  verifyAccountRecoveryMethod,
};
