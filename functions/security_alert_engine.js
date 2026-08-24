const crypto = require("node:crypto");

const {
  FieldValue,
  Timestamp,
  getFirestore,
} = require("firebase-admin/firestore");

const {
  accountLifecycleRef,
  lifecycleDataIsDeactivated,
  securityAlertAllowedWhileDeactivated,
} = require("./account_state_guard");

const SECURITY_ALERT_ROOT_COLLECTION = "user_security_alerts";
const SECURITY_ALERT_ENTRIES_COLLECTION = "alert_entries";
const SECURITY_ALERT_INSTALLATIONS_COLLECTION = "recognized_installations";
const SECURITY_ALERT_INCIDENTS_COLLECTION = "incidents";
const SECURITY_ALERT_DELIVERY_COLLECTION = "security_alert_delivery_jobs";
const SECURITY_ALERT_DEDUPE_COLLECTION = "security_alert_deduplication";

const ALERT_RETENTION_MS = 180 * 24 * 60 * 60 * 1000;
const CRITICAL_ALERT_RETENTION_MS = 365 * 24 * 60 * 60 * 1000;
const INCIDENT_RETENTION_MS = 365 * 24 * 60 * 60 * 1000;
const DELIVERY_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const DEDUPE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

const SECURITY_ALERT_TYPES = Object.freeze({
  NEW_SIGN_IN: "new_sign_in",
  HIGH_RISK_SIGN_IN: "high_risk_sign_in",
  PASSWORD_CHANGED: "password_changed",
  PASSWORD_RESET_REQUESTED: "password_reset_requested",
  PASSWORD_RESET_COMPLETED: "password_reset_completed",
  EMAIL_CHANGE_REQUESTED: "email_change_requested",
  EMAIL_CHANGED: "email_changed",
  EMAIL_CHANGE_REVERTED: "email_change_reverted",
  EMAIL_VERIFIED: "email_verified",
  GUEST_ACCOUNT_SAVED: "guest_account_saved",
  OTHER_SESSIONS_REVOKED: "other_sessions_revoked",
  TWO_STEP_ENABLED: "two_step_enabled",
  TWO_STEP_DISABLED: "two_step_disabled",
  TWO_STEP_METHOD_ADDED: "two_step_method_added",
  TWO_STEP_METHOD_REMOVED: "two_step_method_removed",
  RECOVERY_METHOD_ADDED: "recovery_method_added",
  RECOVERY_METHOD_REMOVED: "recovery_method_removed",
  RECOVERY_CODES_REGENERATED: "recovery_codes_regenerated",
  RECOVERY_CONTACT_INVITED: "recovery_contact_invited",
  RECOVERY_CONTACT_ACCEPTED: "recovery_contact_accepted",
  RECOVERY_CONTACT_REMOVED: "recovery_contact_removed",
  RECOVERY_CONTACT_APPROVAL_REQUESTED: "recovery_contact_approval_requested",
  RECOVERY_CONTACTS_APPROVED: "recovery_contacts_approved",
  TRUSTED_DEVICE_ADDED: "trusted_device_added",
  TRUSTED_DEVICE_REMOVED: "trusted_device_removed",
  ACCOUNT_DEACTIVATION_REQUESTED: "account_deactivation_requested",
  ACCOUNT_DEACTIVATION_CANCELLED: "account_deactivation_cancelled",
  ACCOUNT_DELETION_REQUESTED: "account_deletion_requested",
  ACCOUNT_DELETION_SCHEDULED: "account_deletion_scheduled",
  ACCOUNT_DELETION_CANCELLED: "account_deletion_cancelled",
  ACCOUNT_REACTIVATED: "account_reactivated",
  ACCOUNT_DISABLED: "account_disabled",
  SECURITY_INCIDENT_REPORTED: "security_incident_reported",
});

const SECURITY_ALERT_TYPE_SET = new Set(
  Object.values(SECURITY_ALERT_TYPES),
);

const TYPE_CONFIGURATION = Object.freeze({
  [SECURITY_ALERT_TYPES.NEW_SIGN_IN]: {
    category: "sign_in",
    baseScore: 35,
    defaultSeverity: "medium",
    preference: "newSignIns",
  },
  [SECURITY_ALERT_TYPES.HIGH_RISK_SIGN_IN]: {
    category: "sign_in",
    baseScore: 70,
    defaultSeverity: "high",
    preference: "highRiskActivity",
  },
  [SECURITY_ALERT_TYPES.PASSWORD_CHANGED]: {
    category: "credentials",
    baseScore: 82,
    defaultSeverity: "critical",
    preference: "credentialChanges",
    required: true,
  },
  [SECURITY_ALERT_TYPES.PASSWORD_RESET_REQUESTED]: {
    category: "credentials",
    baseScore: 65,
    defaultSeverity: "high",
    preference: "credentialChanges",
  },
  [SECURITY_ALERT_TYPES.PASSWORD_RESET_COMPLETED]: {
    category: "credentials",
    baseScore: 85,
    defaultSeverity: "critical",
    preference: "credentialChanges",
    required: true,
  },
  [SECURITY_ALERT_TYPES.EMAIL_CHANGE_REQUESTED]: {
    category: "credentials",
    baseScore: 68,
    defaultSeverity: "high",
    preference: "credentialChanges",
  },
  [SECURITY_ALERT_TYPES.EMAIL_CHANGED]: {
    category: "credentials",
    baseScore: 88,
    defaultSeverity: "critical",
    preference: "credentialChanges",
    required: true,
  },
  [SECURITY_ALERT_TYPES.EMAIL_CHANGE_REVERTED]: {
    category: "credentials",
    baseScore: 88,
    defaultSeverity: "critical",
    preference: "credentialChanges",
    required: true,
  },
  [SECURITY_ALERT_TYPES.EMAIL_VERIFIED]: {
    category: "credentials",
    baseScore: 20,
    defaultSeverity: "low",
    preference: "credentialChanges",
  },
  [SECURITY_ALERT_TYPES.GUEST_ACCOUNT_SAVED]: {
    category: "credentials",
    baseScore: 15,
    defaultSeverity: "low",
    preference: "credentialChanges",
  },
  [SECURITY_ALERT_TYPES.OTHER_SESSIONS_REVOKED]: {
    category: "sessions",
    baseScore: 55,
    defaultSeverity: "medium",
    preference: "sessionChanges",
    required: true,
  },
  [SECURITY_ALERT_TYPES.TWO_STEP_ENABLED]: {
    category: "two_step",
    baseScore: 30,
    defaultSeverity: "medium",
    preference: "twoStepChanges",
  },
  [SECURITY_ALERT_TYPES.TWO_STEP_DISABLED]: {
    category: "two_step",
    baseScore: 92,
    defaultSeverity: "critical",
    preference: "twoStepChanges",
    required: true,
  },
  [SECURITY_ALERT_TYPES.TWO_STEP_METHOD_ADDED]: {
    category: "two_step",
    baseScore: 42,
    defaultSeverity: "medium",
    preference: "twoStepChanges",
  },
  [SECURITY_ALERT_TYPES.TWO_STEP_METHOD_REMOVED]: {
    category: "two_step",
    baseScore: 78,
    defaultSeverity: "high",
    preference: "twoStepChanges",
    required: true,
  },
  [SECURITY_ALERT_TYPES.RECOVERY_METHOD_ADDED]: {
    category: "recovery",
    baseScore: 50,
    defaultSeverity: "medium",
    preference: "recoveryChanges",
  },
  [SECURITY_ALERT_TYPES.RECOVERY_METHOD_REMOVED]: {
    category: "recovery",
    baseScore: 78,
    defaultSeverity: "high",
    preference: "recoveryChanges",
    required: true,
  },
  [SECURITY_ALERT_TYPES.RECOVERY_CODES_REGENERATED]: {
    category: "recovery",
    baseScore: 72,
    defaultSeverity: "high",
    preference: "recoveryChanges",
    required: true,
  },
  [SECURITY_ALERT_TYPES.RECOVERY_CONTACT_INVITED]: {
    category: "recovery",
    baseScore: 32,
    defaultSeverity: "medium",
    preference: "recoveryChanges",
  },
  [SECURITY_ALERT_TYPES.RECOVERY_CONTACT_ACCEPTED]: {
    category: "recovery",
    baseScore: 46,
    defaultSeverity: "medium",
    preference: "recoveryChanges",
  },
  [SECURITY_ALERT_TYPES.RECOVERY_CONTACT_REMOVED]: {
    category: "recovery",
    baseScore: 78,
    defaultSeverity: "high",
    preference: "recoveryChanges",
    required: true,
  },
  [SECURITY_ALERT_TYPES.RECOVERY_CONTACT_APPROVAL_REQUESTED]: {
    category: "recovery",
    baseScore: 88,
    defaultSeverity: "critical",
    preference: "recoveryChanges",
    required: true,
  },
  [SECURITY_ALERT_TYPES.RECOVERY_CONTACTS_APPROVED]: {
    category: "recovery",
    baseScore: 94,
    defaultSeverity: "critical",
    preference: "recoveryChanges",
    required: true,
  },
  [SECURITY_ALERT_TYPES.TRUSTED_DEVICE_ADDED]: {
    category: "devices",
    baseScore: 55,
    defaultSeverity: "medium",
    preference: "trustedDeviceChanges",
  },
  [SECURITY_ALERT_TYPES.TRUSTED_DEVICE_REMOVED]: {
    category: "devices",
    baseScore: 55,
    defaultSeverity: "medium",
    preference: "trustedDeviceChanges",
  },
  [SECURITY_ALERT_TYPES.ACCOUNT_DEACTIVATION_REQUESTED]: {
    category: "account",
    baseScore: 88,
    defaultSeverity: "critical",
    preference: "accountOwnershipChanges",
    required: true,
  },
  [SECURITY_ALERT_TYPES.ACCOUNT_DEACTIVATION_CANCELLED]: {
    category: "account",
    baseScore: 45,
    defaultSeverity: "medium",
    preference: "accountOwnershipChanges",
  },
  [SECURITY_ALERT_TYPES.ACCOUNT_DELETION_REQUESTED]: {
    category: "account",
    baseScore: 82,
    defaultSeverity: "critical",
    preference: "accountOwnershipChanges",
    required: true,
  },
  [SECURITY_ALERT_TYPES.ACCOUNT_DELETION_SCHEDULED]: {
    category: "account",
    baseScore: 95,
    defaultSeverity: "critical",
    preference: "accountOwnershipChanges",
    required: true,
  },
  [SECURITY_ALERT_TYPES.ACCOUNT_DELETION_CANCELLED]: {
    category: "account",
    baseScore: 50,
    defaultSeverity: "medium",
    preference: "accountOwnershipChanges",
  },
  [SECURITY_ALERT_TYPES.ACCOUNT_REACTIVATED]: {
    category: "account",
    baseScore: 62,
    defaultSeverity: "high",
    preference: "accountOwnershipChanges",
  },
  [SECURITY_ALERT_TYPES.ACCOUNT_DISABLED]: {
    category: "account",
    baseScore: 95,
    defaultSeverity: "critical",
    preference: "accountOwnershipChanges",
    required: true,
  },
  [SECURITY_ALERT_TYPES.SECURITY_INCIDENT_REPORTED]: {
    category: "incident",
    baseScore: 100,
    defaultSeverity: "critical",
    preference: "highRiskActivity",
    required: true,
  },
});

const DEFAULT_SECURITY_ALERT_PREFERENCES = Object.freeze({
  inAppEnabled: true,
  emailEnabled: true,
  pushEnabled: false,
  newSignIns: true,
  credentialChanges: true,
  sessionChanges: true,
  twoStepChanges: true,
  recoveryChanges: true,
  trustedDeviceChanges: true,
  accountOwnershipChanges: true,
  highRiskActivity: true,
  schemaVersion: 1,
});

const REQUIRED_SECURITY_ALERT_CATEGORY_PREFERENCES = Object.freeze([
  "newSignIns",
  "credentialChanges",
  "sessionChanges",
  "twoStepChanges",
  "recoveryChanges",
  "trustedDeviceChanges",
  "accountOwnershipChanges",
  "highRiskActivity",
]);

function securityAlertUserRef(uid) {
  return getFirestore()
    .collection(SECURITY_ALERT_ROOT_COLLECTION)
    .doc(uid);
}

function securityAlertEntriesRef(uid) {
  return securityAlertUserRef(uid)
    .collection(SECURITY_ALERT_ENTRIES_COLLECTION);
}

function securityAlertInstallationsRef(uid) {
  return securityAlertUserRef(uid)
    .collection(SECURITY_ALERT_INSTALLATIONS_COLLECTION);
}

function securityAlertIncidentsRef(uid) {
  return securityAlertUserRef(uid)
    .collection(SECURITY_ALERT_INCIDENTS_COLLECTION);
}

function normalizeIdentifier(value, maxLength = 160) {
  return String(value || "")
    .replace(/[^A-Za-z0-9_.:-]/g, "")
    .slice(0, maxLength);
}

function normalizeInstallationId(value) {
  const normalized = normalizeIdentifier(value, 100);

  return /^[A-Za-z0-9_-]{20,100}$/.test(normalized)
    ? normalized
    : "";
}

function normalizeLanguage(value) {
  return String(value || "").toLowerCase().startsWith("ro")
    ? "ro"
    : "en";
}

function sanitizeDevice(value = {}) {
  const allowedDeviceTypes = new Set([
    "desktop",
    "mobile",
    "tablet",
    "unknown",
  ]);

  const deviceType = String(value.deviceType || "unknown");

  return {
    browser: String(value.browser || "Unknown browser").slice(0, 80),
    browserVersion: String(value.browserVersion || "").slice(0, 30),
    operatingSystem: String(
      value.operatingSystem || "Unknown system",
    ).slice(0, 80),
    operatingSystemVersion: String(
      value.operatingSystemVersion || "",
    ).slice(0, 30),
    deviceType: allowedDeviceTypes.has(deviceType)
      ? deviceType
      : "unknown",
  };
}

function sanitizeMetadata(value, depth = 0) {
  if (depth > 3 || value === undefined) {
    return null;
  }

  if (value === null || typeof value === "boolean") {
    return value;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === "string") {
    return value.slice(0, 300);
  }

  if (Array.isArray(value)) {
    return value
      .slice(0, 20)
      .map((item) => sanitizeMetadata(item, depth + 1));
  }

  if (typeof value !== "object") {
    return null;
  }

  const blockedKey = /password|secret|token|credential|authorization|email/i;
  const output = {};

  Object.entries(value)
    .slice(0, 30)
    .forEach(([key, childValue]) => {
      if (blockedKey.test(key)) {
        return;
      }

      output[String(key).slice(0, 80)] = sanitizeMetadata(
        childValue,
        depth + 1,
      );
    });

  return output;
}

function getTypeConfiguration(type) {
  const normalizedType = String(type || "");

  if (!SECURITY_ALERT_TYPE_SET.has(normalizedType)) {
    throw new Error(`Unsupported security alert type: ${normalizedType}`);
  }

  return TYPE_CONFIGURATION[normalizedType];
}

function scoreToSeverity(score) {
  if (score >= 80) {
    return "critical";
  }

  if (score >= 60) {
    return "high";
  }

  if (score >= 30) {
    return "medium";
  }

  return "low";
}

function evaluateRisk(type, context = {}) {
  const configuration = getTypeConfiguration(type);
  let score = Number(configuration.baseScore || 0);
  const signals = [];

  const addSignal = (condition, key, points) => {
    if (!condition) {
      return;
    }

    signals.push(key);
    score += points;
  };

  addSignal(context.newInstallation, "new_installation", 24);
  addSignal(context.newBrowser, "new_browser", 10);
  addSignal(context.newOperatingSystem, "new_operating_system", 12);
  addSignal(context.newNetwork, "new_network", 8);
  addSignal(context.sessionBurst, "session_burst", 18);
  addSignal(context.recentCredentialChange, "recent_credential_change", 15);
  addSignal(context.previouslyReported, "previously_reported", 30);
  addSignal(context.appCheckInvalid, "app_check_invalid", 20);
  addSignal(context.twoStepDisabled, "two_step_disabled", 25);

  score = Math.max(0, Math.min(100, Math.round(score)));

  return {
    score,
    severity: scoreToSeverity(score),
    signals: signals.slice(0, 12),
  };
}

function createDedupeKey(uid, type, sourceEventId) {
  return crypto
    .createHash("sha256")
    .update(`${uid}:${type}:${sourceEventId}`)
    .digest("base64url")
    .slice(0, 48);
}

function hashNetworkAddress(value, secret) {
  const networkAddress = String(value || "").trim();
  const hmacSecret = String(secret || "").trim();

  if (!networkAddress || !hmacSecret) {
    return "";
  }

  return crypto
    .createHmac("sha256", hmacSecret)
    .update(networkAddress)
    .digest("base64url")
    .slice(0, 44);
}

function mergePreferences(value = {}) {
  const merged = {
    ...DEFAULT_SECURITY_ALERT_PREFERENCES,
  };

  Object.keys(DEFAULT_SECURITY_ALERT_PREFERENCES).forEach((key) => {
    if (key === "schemaVersion") {
      return;
    }

    if (typeof value[key] === "boolean") {
      merged[key] = value[key];
    }
  });

  merged.inAppEnabled = true;
  REQUIRED_SECURITY_ALERT_CATEGORY_PREFERENCES.forEach((key) => {
    merged[key] = true;
  });
  merged.schemaVersion = 1;

  return merged;
}

function resolveRequestedChannels(configuration, preferences, isAnonymous) {
  const categoryEnabled = configuration.required ||
    preferences[configuration.preference] !== false;

  if (!categoryEnabled) {
    return {
      inApp: false,
      email: false,
      push: false,
    };
  }

  return {
    inApp: true,
    email: !isAnonymous && (configuration.required || preferences.emailEnabled),
    push: configuration.required || preferences.pushEnabled,
  };
}

async function evaluateAndRegisterInstallation({
  uid,
  installationId,
  device,
  networkHash,
  sessionId,
}) {
  const normalizedInstallationId = normalizeInstallationId(installationId);

  if (!normalizedInstallationId) {
    return {
      installationId: "",
      newInstallation: true,
      newBrowser: true,
      newOperatingSystem: true,
      newNetwork: Boolean(networkHash),
      recognized: false,
    };
  }

  const safeDevice = sanitizeDevice(device);
  const installationRef = securityAlertInstallationsRef(uid)
    .doc(normalizedInstallationId);
  const snapshot = await installationRef.get();
  const previous = snapshot.data() || {};

  const result = {
    installationId: normalizedInstallationId,
    newInstallation: !snapshot.exists,
    newBrowser: snapshot.exists && previous.browser !== safeDevice.browser,
    newOperatingSystem:
      snapshot.exists &&
      previous.operatingSystem !== safeDevice.operatingSystem,
    newNetwork:
      snapshot.exists &&
      Boolean(networkHash) &&
      Boolean(previous.networkHash) &&
      previous.networkHash !== networkHash,
    recognized: Boolean(previous.recognized),
    previouslyReported: Boolean(previous.reported),
  };

  await installationRef.set(
    {
      installationId: normalizedInstallationId,
      ...safeDevice,
      networkHash: networkHash || previous.networkHash || "",
      lastSessionId: normalizeIdentifier(sessionId, 100),
      recognized: snapshot.exists ? Boolean(previous.recognized) : false,
      reported: snapshot.exists ? Boolean(previous.reported) : false,
      firstSeenAt: snapshot.exists
        ? previous.firstSeenAt || FieldValue.serverTimestamp()
        : FieldValue.serverTimestamp(),
      lastSeenAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      schemaVersion: 1,
    },
    { merge: true },
  );

  return result;
}

async function createSecurityAlert({
  uid,
  type,
  sourceEventId,
  sessionId = "",
  installationId = "",
  device = {},
  riskContext = {},
  metadata = {},
  occurredAt = new Date(),
  isAnonymous = false,
  language = "en",
  recipientOverrides = [],
}) {
  const normalizedUid = normalizeIdentifier(uid, 128);
  const normalizedSourceEventId = normalizeIdentifier(sourceEventId, 180);

  if (!normalizedUid || !normalizedSourceEventId) {
    throw new Error("Security alert UID and source event ID are required.");
  }

  const configuration = getTypeConfiguration(type);
  const risk = evaluateRisk(type, riskContext);
  const dedupeKey = createDedupeKey(
    normalizedUid,
    type,
    normalizedSourceEventId,
  );
  const alertId = dedupeKey;
  const db = getFirestore();
  const userRef = securityAlertUserRef(normalizedUid);
  const alertRef = securityAlertEntriesRef(normalizedUid).doc(alertId);
  const dedupeRef = db
    .collection(SECURITY_ALERT_DEDUPE_COLLECTION)
    .doc(dedupeKey);
  const deliveryRef = db
    .collection(SECURITY_ALERT_DELIVERY_COLLECTION)
    .doc(alertId);
  const lifecycleRef = accountLifecycleRef(normalizedUid, db);
  const occurredDate = occurredAt instanceof Date
    ? occurredAt
    : new Date(occurredAt);
  const safeOccurredDate = Number.isNaN(occurredDate.getTime())
    ? new Date()
    : occurredDate;

  return db.runTransaction(async (transaction) => {
    const [dedupeSnapshot, userSnapshot, lifecycleSnapshot] = await Promise.all([
      transaction.get(dedupeRef),
      transaction.get(userRef),
      transaction.get(lifecycleRef),
    ]);

    if (dedupeSnapshot.exists) {
      return {
        alertId: String(dedupeSnapshot.data()?.alertId || alertId),
        created: false,
        deduplicated: true,
      };
    }

    const accountDeactivated =
      lifecycleSnapshot.exists &&
      lifecycleDataIsDeactivated(lifecycleSnapshot.data());

    if (
      accountDeactivated &&
      !securityAlertAllowedWhileDeactivated(type)
    ) {
      return {
        alertId: "",
        created: false,
        deduplicated: false,
        suppressed: true,
        reason: "account_deactivated",
      };
    }

    const preferences = mergePreferences(userSnapshot.data()?.preferences);
    const requestedChannels = resolveRequestedChannels(
      configuration,
      preferences,
      isAnonymous,
    );

    if (accountDeactivated) {
      requestedChannels.push = false;
    }
    const retentionMs = risk.severity === "critical"
      ? CRITICAL_ALERT_RETENTION_MS
      : ALERT_RETENTION_MS;
    const expiresAt = Timestamp.fromMillis(
      safeOccurredDate.getTime() + retentionMs,
    );

    const alertData = {
      alertId,
      uid: normalizedUid,
      type,
      category: configuration.category,
      severity: risk.severity,
      riskScore: risk.score,
      riskSignals: risk.signals,
      status: "new",
      sourceEventId: normalizedSourceEventId,
      dedupeKey,
      sessionId: normalizeIdentifier(sessionId, 100),
      installationId: normalizeInstallationId(installationId),
      deviceSnapshot: sanitizeDevice(device),
      metadata: sanitizeMetadata(metadata),
      titleKey: `security_alert_event_${type}_title`,
      bodyKey: `security_alert_event_${type}_body`,
      requestedChannels,
      deliveryState: {
        inApp: requestedChannels.inApp ? "available" : "disabled",
        email: requestedChannels.email ? "pending" : "disabled",
        push: requestedChannels.push ? "pending" : "disabled",
      },
      isAnonymous: Boolean(isAnonymous),
      occurredAt: Timestamp.fromDate(safeOccurredDate),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      acknowledgedAt: null,
      resolvedAt: null,
      expiresAt,
      schemaVersion: 1,
    };

    transaction.set(alertRef, alertData);
    transaction.set(
      userRef,
      {
        uid: normalizedUid,
        preferences,
        summary: {
          latestAlertId: alertId,
          latestSeverity: risk.severity,
          latestAlertAt: Timestamp.fromDate(safeOccurredDate),
          hasUnreviewedAlerts: true,
        },
        updatedAt: FieldValue.serverTimestamp(),
        schemaVersion: 1,
      },
      { merge: true },
    );
    transaction.set(dedupeRef, {
      alertId,
      uid: normalizedUid,
      type,
      createdAt: FieldValue.serverTimestamp(),
      expiresAt: Timestamp.fromMillis(Date.now() + DEDUPE_RETENTION_MS),
    });

    if (requestedChannels.email || requestedChannels.push) {
      transaction.set(deliveryRef, {
        jobId: alertId,
        alertId,
        uid: normalizedUid,
        alertPath: alertRef.path,
        language: normalizeLanguage(language),
        recipientOverrides: Array.isArray(recipientOverrides)
          ? recipientOverrides
            .map((value) => String(value || "").trim().toLowerCase())
            .filter(Boolean)
            .slice(0, 3)
          : [],
        requestedChannels: {
          email: requestedChannels.email,
          push: requestedChannels.push,
        },
        status: "pending",
        attempts: 0,
        nextAttemptAt: Timestamp.now(),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        expiresAt: Timestamp.fromMillis(Date.now() + DELIVERY_RETENTION_MS),
        schemaVersion: 1,
      });
    }

    return {
      alertId,
      created: true,
      deduplicated: false,
      severity: risk.severity,
      riskScore: risk.score,
    };
  });
}

async function updateSecurityAlertPreferences(uid, requestedPreferences) {
  const userRef = securityAlertUserRef(uid);
  const snapshot = await userRef.get();
  const preferences = mergePreferences({
    ...(snapshot.data()?.preferences || {}),
    ...(requestedPreferences || {}),
  });

  await userRef.set(
    {
      uid,
      preferences,
      preferencesUpdatedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      schemaVersion: 1,
    },
    { merge: true },
  );

  return preferences;
}

async function acknowledgeSecurityAlert({
  uid,
  alertId,
  recognizedInstallation = false,
}) {
  const normalizedAlertId = normalizeIdentifier(alertId, 100);
  const alertRef = securityAlertEntriesRef(uid).doc(normalizedAlertId);
  const db = getFirestore();

  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(alertRef);

    if (!snapshot.exists) {
      return null;
    }

    const alert = snapshot.data();
    const installationId = normalizeInstallationId(alert.installationId);

    if (alert.status === "reported") {
      return {
        alertId: normalizedAlertId,
        installationId,
        unchanged: true,
      };
    }

    transaction.set(
      alertRef,
      {
        status: "acknowledged",
        acknowledgedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    if (recognizedInstallation && installationId) {
      transaction.set(
        securityAlertInstallationsRef(uid).doc(installationId),
        {
          recognized: true,
          reported: false,
          recognizedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }

    return {
      alertId: normalizedAlertId,
      installationId,
    };
  });
}

async function reportSecurityIncident({
  uid,
  alertId,
  currentSessionId,
  revokedSessionCount,
}) {
  const normalizedAlertId = normalizeIdentifier(alertId, 100);
  const alertRef = securityAlertEntriesRef(uid).doc(normalizedAlertId);
  const incidentRef = securityAlertIncidentsRef(uid).doc(normalizedAlertId);
  const db = getFirestore();

  const result = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(alertRef);

    if (!snapshot.exists) {
      return null;
    }

    const alert = snapshot.data();
    const installationId = normalizeInstallationId(alert.installationId);
    const expiresAt = Timestamp.fromMillis(Date.now() + INCIDENT_RETENTION_MS);

    if (alert.status === "reported") {
      return {
        incidentId: incidentRef.id,
        sourceAlert: alert,
      };
    }

    transaction.set(
      alertRef,
      {
        status: "reported",
        reportedAt: FieldValue.serverTimestamp(),
        resolvedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    transaction.set(incidentRef, {
      incidentId: incidentRef.id,
      uid,
      alertId: normalizedAlertId,
      sourceSessionId: normalizeIdentifier(alert.sessionId, 100),
      currentSessionId: normalizeIdentifier(currentSessionId, 100),
      installationId,
      severity: "critical",
      status: "open",
      revokedSessionCount: Math.max(0, Number(revokedSessionCount || 0)),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      expiresAt,
      schemaVersion: 1,
    });

    if (installationId) {
      transaction.set(
        securityAlertInstallationsRef(uid).doc(installationId),
        {
          recognized: false,
          reported: true,
          reportedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }

    return {
      incidentId: incidentRef.id,
      sourceAlert: alert,
    };
  });

  if (!result) {
    return null;
  }

  await createSecurityAlert({
    uid,
    type: SECURITY_ALERT_TYPES.SECURITY_INCIDENT_REPORTED,
    sourceEventId: `incident:${result.incidentId}`,
    sessionId: currentSessionId,
    installationId: result.sourceAlert.installationId,
    device: result.sourceAlert.deviceSnapshot,
    riskContext: {
      previouslyReported: true,
    },
    metadata: {
      incidentId: result.incidentId,
      revokedSessionCount: Math.max(0, Number(revokedSessionCount || 0)),
    },
  });

  return {
    incidentId: result.incidentId,
    alertId: normalizedAlertId,
  };
}

module.exports = {
  ALERT_RETENTION_MS,
  DEFAULT_SECURITY_ALERT_PREFERENCES,
  SECURITY_ALERT_DELIVERY_COLLECTION,
  SECURITY_ALERT_DEDUPE_COLLECTION,
  SECURITY_ALERT_ENTRIES_COLLECTION,
  SECURITY_ALERT_INSTALLATIONS_COLLECTION,
  SECURITY_ALERT_ROOT_COLLECTION,
  SECURITY_ALERT_TYPES,
  acknowledgeSecurityAlert,
  createSecurityAlert,
  evaluateAndRegisterInstallation,
  hashNetworkAddress,
  mergePreferences,
  normalizeInstallationId,
  normalizeLanguage,
  reportSecurityIncident,
  sanitizeDevice,
  securityAlertEntriesRef,
  securityAlertInstallationsRef,
  securityAlertUserRef,
  updateSecurityAlertPreferences,
};
