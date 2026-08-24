const crypto = require("node:crypto");

const {
  onCall,
  HttpsError,
} = require("firebase-functions/v2/https");

const {
  onDocumentCreated,
  onDocumentUpdated,
} = require("firebase-functions/v2/firestore");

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

const {
  getRequestUserAgent,
  parseDevice,
} = require("./login_activity.functions");

const {
  DEFAULT_SECURITY_ALERT_PREFERENCES,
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
} = require("./security_alert_engine");

const {
  buildSecurityLoginDecision,
} = require("./security_alert_logic");

const {
  requireActiveAuthenticatedRequest,
} = require("./account_state_guard");

const SECURITY_ALERT_REGION = "us-central1";
const SECURITY_ALERT_RECENT_AUTH_SECONDS = 5 * 60;
const SECURITY_ALERT_SESSION_BURST_WINDOW_MS = 10 * 60 * 1000;
const SECURITY_ALERT_SESSION_BURST_THRESHOLD = 4;
const SECURITY_ALERT_SESSION_BURST_SCAN_LIMIT = 50;
const SECURITY_ALERT_OVERVIEW_LIMIT = 50;
const SECURITY_ALERT_MARK_ALL_LIMIT = 100;
const LEGACY_SECURITY_TEST_ALERT_TYPE = "test_alert";
const LEGACY_SECURITY_TEST_ALERT_LIMIT = 100;
const SECURITY_ALERT_CLIENT_EVENT_COOLDOWNS = Object.freeze({
  [SECURITY_ALERT_TYPES.PASSWORD_RESET_REQUESTED]: 60 * 1000,
});
const LOGIN_ACTIVITY_COLLECTION = "user_login_activity";
const LOGIN_ACTIVITY_ENTRIES = "login_session_entries";

const SECURITY_ALERT_HMAC_SECRET = defineSecret(
  "SECURITY_ALERT_HMAC_SECRET",
);

const SECURITY_ALERTS_ENFORCE_APP_CHECK = defineBoolean(
  "SECURITY_ALERTS_ENFORCE_APP_CHECK",
  {
    default: false,
  },
);

const SECURITY_ALERTS_CONSUME_APP_CHECK = defineBoolean(
  "SECURITY_ALERTS_CONSUME_APP_CHECK",
  {
    default: false,
  },
);

const SECURITY_ALERT_EMAIL_DELIVERY_ENABLED = defineBoolean(
  "SECURITY_ALERT_EMAIL_DELIVERY_ENABLED",
  {
    default: false,
  },
);

const SECURITY_PUSH_VAPID_PUBLIC_KEY = defineString(
  "SECURITY_PUSH_VAPID_PUBLIC_KEY",
  {
    default: "",
  },
);

const standardCallableOptions = {
  region: SECURITY_ALERT_REGION,
  timeoutSeconds: 30,
  enforceAppCheck: SECURITY_ALERTS_ENFORCE_APP_CHECK,
};

const criticalCallableOptions = {
  ...standardCallableOptions,
  consumeAppCheckToken: SECURITY_ALERTS_CONSUME_APP_CHECK,
};

const loginCallableOptions = {
  ...standardCallableOptions,
  secrets: [SECURITY_ALERT_HMAC_SECRET],
};

const CLIENT_RECORDED_ALERT_TYPES = new Set([
  SECURITY_ALERT_TYPES.PASSWORD_CHANGED,
  SECURITY_ALERT_TYPES.PASSWORD_RESET_REQUESTED,
  SECURITY_ALERT_TYPES.PASSWORD_RESET_COMPLETED,
  SECURITY_ALERT_TYPES.EMAIL_VERIFIED,
  SECURITY_ALERT_TYPES.GUEST_ACCOUNT_SAVED,
]);

function requireAuthenticatedRequest(request) {
  const uid = String(request.auth?.uid || "");

  if (!uid) {
    throw new HttpsError(
      "unauthenticated",
      "Authentication is required.",
    );
  }

  return uid;
}

function requireRecentAuthentication(request) {
  const authTime = Number(request.auth?.token?.auth_time);
  const nowSeconds = Math.floor(Date.now() / 1000);

  if (
    !Number.isFinite(authTime) ||
    nowSeconds - authTime > SECURITY_ALERT_RECENT_AUTH_SECONDS
  ) {
    throw new HttpsError(
      "failed-precondition",
      "Recent authentication is required.",
    );
  }
}

function normalizeSessionId(value) {
  const normalized = String(value || "")
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, 100);

  return /^[A-Za-z0-9_-]{20,100}$/.test(normalized)
    ? normalized
    : "";
}

async function resolveLoginSessionDevice(uid, sessionId, request) {
  const fallbackDevice = parseDevice(getRequestUserAgent(request));

  try {
    const snapshot = await getFirestore()
      .collection(LOGIN_ACTIVITY_COLLECTION)
      .doc(uid)
      .collection(LOGIN_ACTIVITY_ENTRIES)
      .doc(sessionId)
      .get();

    if (!snapshot.exists) {
      return fallbackDevice;
    }

    const session = snapshot.data() || {};

    return sanitizeDevice({
      browser: session.browser,
      browserVersion: session.browserVersion,
      operatingSystem: session.operatingSystem,
      operatingSystemVersion: session.operatingSystemVersion,
      deviceType: session.deviceType,
    });
  } catch (error) {
    console.warn("Login session device could not be resolved.", {
      uid,
      sessionId,
      errorCode: error?.code || "unknown",
    });
    return fallbackDevice;
  }
}

function normalizeAlertId(value) {
  const normalized = String(value || "")
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, 100);

  return /^[A-Za-z0-9_-]{20,100}$/.test(normalized)
    ? normalized
    : "";
}

function normalizeSourceEventId(value) {
  return String(value || "")
    .replace(/[^A-Za-z0-9_.:-]/g, "")
    .slice(0, 180);
}

function getRequestIpAddress(request) {
  const forwarded = String(
    request.rawRequest?.headers?.["x-forwarded-for"] || "",
  )
    .split(",")[0]
    .trim();

  return (
    forwarded ||
    String(request.rawRequest?.ip || "").trim()
  ).slice(0, 100);
}

function hashPushEndpoint(value) {
  return crypto
    .createHash("sha256")
    .update(String(value || ""))
    .digest("base64url")
    .slice(0, 48);
}

function hashSecurityLogSubject(uid) {
  return crypto
    .createHmac("sha256", SECURITY_ALERT_HMAC_SECRET.value())
    .update(String(uid || ""))
    .digest("base64url")
    .slice(0, 16);
}

function serializeTimestamp(value) {
  if (!value) {
    return null;
  }

  if (typeof value.toDate === "function") {
    return value.toDate().toISOString();
  }

  const parsed = new Date(value);

  return Number.isNaN(parsed.getTime())
    ? null
    : parsed.toISOString();
}

function serializeAlert(snapshot) {
  const data = snapshot.data() || {};

  return {
    alertId: snapshot.id,
    type: String(data.type || ""),
    category: String(data.category || ""),
    severity: ["low", "medium", "high", "critical"].includes(
      data.severity,
    )
      ? data.severity
      : "low",
    riskScore: Math.max(0, Math.min(100, Number(data.riskScore || 0))),
    riskSignals: Array.isArray(data.riskSignals)
      ? data.riskSignals.map(String).slice(0, 12)
      : [],
    status: ["new", "acknowledged", "reported", "resolved"].includes(
      data.status,
    )
      ? data.status
      : "new",
    sessionId: String(data.sessionId || ""),
    installationId: String(data.installationId || ""),
    deviceSnapshot: sanitizeDevice(data.deviceSnapshot),
    metadata: data.metadata && typeof data.metadata === "object"
      ? data.metadata
      : {},
    titleKey: String(data.titleKey || ""),
    bodyKey: String(data.bodyKey || ""),
    deliveryState: data.deliveryState && typeof data.deliveryState === "object"
      ? data.deliveryState
      : {},
    occurredAt: serializeTimestamp(data.occurredAt),
    acknowledgedAt: serializeTimestamp(data.acknowledgedAt),
    resolvedAt: serializeTimestamp(data.resolvedAt),
    expiresAt: serializeTimestamp(data.expiresAt),
  };
}

function maskEmail(value) {
  const email = String(value || "").trim();
  const separator = email.lastIndexOf("@");

  if (separator <= 0) {
    return "";
  }

  const local = email.slice(0, separator);
  const domain = email.slice(separator + 1);
  const visible = local.slice(0, Math.min(2, local.length));

  return `${visible}${"*".repeat(Math.max(1, Math.min(6, local.length - visible.length)))}@${domain}`;
}

async function getUserLanguage(uid) {
  const snapshot = await getFirestore()
    .collection("user_settings")
    .doc(uid)
    .get();

  return normalizeLanguage(snapshot.data()?.language);
}

async function getSessionBurstState(uid) {
  const cutoff = Timestamp.fromMillis(
    Date.now() - SECURITY_ALERT_SESSION_BURST_WINDOW_MS,
  );

  const snapshot = await getFirestore()
    .collection(LOGIN_ACTIVITY_COLLECTION)
    .doc(uid)
    .collection(LOGIN_ACTIVITY_ENTRIES)
    .where("signedInAt", ">=", cutoff)
    .limit(SECURITY_ALERT_SESSION_BURST_SCAN_LIMIT)
    .get();

  const distinctActiveInstallations = new Set();

  snapshot.docs.forEach((documentSnapshot) => {
    const data = documentSnapshot.data();

    if (data.status === "revoked") {
      return;
    }

    const installationId = normalizeInstallationId(data.installationId);

    if (installationId) {
      distinctActiveInstallations.add(installationId);
    }
  });

  return distinctActiveInstallations.size >=
    SECURITY_ALERT_SESSION_BURST_THRESHOLD;
}

async function claimClientEventRateLimit(uid, type) {
  const rateLimitRef = securityAlertUserRef(uid)
    .collection("client_event_rate_limits")
    .doc(type);
  const db = getFirestore();

  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(rateLimitRef);
    const lastRecordedAt = snapshot.data()?.lastRecordedAt?.toMillis?.() || 0;
    const cooldown = Number(
      SECURITY_ALERT_CLIENT_EVENT_COOLDOWNS[type] || 5000,
    );

    if (Date.now() - lastRecordedAt < cooldown) {
      return false;
    }

    transaction.set(
      rateLimitRef,
      {
        type,
        lastRecordedAt: Timestamp.now(),
        expiresAt: Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000),
      },
      { merge: true },
    );

    return true;
  });
}

const recordSecurityLoginSession = onCall(
  loginCallableOptions,
  async (request) => {
    const uid = requireAuthenticatedRequest(request);
    const sessionId = normalizeSessionId(request.data?.sessionId);
    const installationId = normalizeInstallationId(
      request.data?.installationId,
    );

    if (!sessionId || !installationId) {
      throw new HttpsError(
        "invalid-argument",
        "A valid session and installation are required.",
      );
    }

    const device = await resolveLoginSessionDevice(
      uid,
      sessionId,
      request,
    );
    const networkHash = hashNetworkAddress(
      getRequestIpAddress(request),
      SECURITY_ALERT_HMAC_SECRET.value(),
    );
    const installationState = await evaluateAndRegisterInstallation({
      uid,
      installationId,
      device,
      networkHash,
      sessionId,
    });
    const sessionBurst = await getSessionBurstState(uid);
    const decision = buildSecurityLoginDecision(
      installationState,
      sessionBurst,
    );

    if (!decision.shouldCreateAlert) {
      logger.info("Security login alert decision.", {
        subject: hashSecurityLogSubject(uid),
        alertCreated: false,
        decisionReason: decision.reason,
        triggerSignals: decision.triggerSignals,
        contextSignals: decision.contextSignals,
        installationSupplied: Boolean(installationId),
        deviceType: String(device.deviceType || "unknown"),
      });

      return {
        alertCreated: false,
        installationRecognized: installationState.recognized,
        decisionReason: decision.reason,
      };
    }

    const language = await getUserLanguage(uid);
    const signInProvider = String(
      request.auth.token?.firebase?.sign_in_provider || "unknown",
    );
    const isAnonymous = signInProvider === "anonymous";
    const alertType =
      installationState.previouslyReported || sessionBurst
        ? SECURITY_ALERT_TYPES.HIGH_RISK_SIGN_IN
        : SECURITY_ALERT_TYPES.NEW_SIGN_IN;
    const result = await createSecurityAlert({
      uid,
      type: alertType,
      sourceEventId: `login:${sessionId}`,
      sessionId,
      installationId,
      device,
      riskContext: {
        ...installationState,
        sessionBurst,
        appCheckInvalid:
          SECURITY_ALERTS_ENFORCE_APP_CHECK.value() && !request.app,
      },
      metadata: {
        signInMethod: signInProvider,
      },
      isAnonymous,
      language,
    });

    logger.info("Security login alert decision.", {
      subject: hashSecurityLogSubject(uid),
      alertCreated: result.created,
      decisionReason: result.created
        ? decision.reason
        : "duplicate_security_event",
      triggerSignals: decision.triggerSignals,
      contextSignals: decision.contextSignals,
      installationSupplied: Boolean(installationId),
      deviceType: String(device.deviceType || "unknown"),
    });

    return {
      alertCreated: result.created,
      alertId: result.alertId,
      severity: result.severity || null,
      installationRecognized: installationState.recognized,
      decisionReason: result.created
        ? decision.reason
        : "duplicate_security_event",
    };
  },
);

const getSecurityAlertOverview = onCall(
  standardCallableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    const currentInstallationId = normalizeInstallationId(
      request.data?.installationId,
    );
    const [
      rootSnapshot,
      alertsSnapshot,
      endpointsSnapshot,
      legacyTestAlertsSnapshot,
      user,
    ] =
      await Promise.all([
        securityAlertUserRef(uid).get(),
        securityAlertEntriesRef(uid)
          .orderBy("occurredAt", "desc")
          .limit(SECURITY_ALERT_OVERVIEW_LIMIT)
          .get(),
        securityAlertUserRef(uid)
          .collection("push_endpoints")
          .where("status", "==", "active")
          .limit(100)
          .get(),
        securityAlertEntriesRef(uid)
          .where("type", "==", LEGACY_SECURITY_TEST_ALERT_TYPE)
          .limit(LEGACY_SECURITY_TEST_ALERT_LIMIT)
          .get(),
        getAuth().getUser(uid),
      ]);

    if (!legacyTestAlertsSnapshot.empty) {
      const cleanupBatch = getFirestore().batch();

      legacyTestAlertsSnapshot.docs.forEach((documentSnapshot) => {
        cleanupBatch.delete(documentSnapshot.ref);
      });

      await cleanupBatch.commit();
    }

    const root = rootSnapshot.data() || {};
    const preferences = mergePreferences(root.preferences);
    const alerts = alertsSnapshot.docs
      .filter(
        (documentSnapshot) =>
          documentSnapshot.data()?.type !== LEGACY_SECURITY_TEST_ALERT_TYPE,
      )
      .map(serializeAlert);
    const unreviewedCount = alerts.filter(
      (alert) => alert.status === "new",
    ).length;
    const criticalCount = alerts.filter(
      (alert) => alert.status === "new" && alert.severity === "critical",
    ).length;
    const vapidKey = String(SECURITY_PUSH_VAPID_PUBLIC_KEY.value() || "");
    const localEndpointDocuments = currentInstallationId
      ? endpointsSnapshot.docs.filter(
        (documentSnapshot) =>
          documentSnapshot.data()?.installationId === currentInstallationId,
      )
      : [];

    return {
      preferences,
      capabilities: {
        emailDeliveryConfigured:
          SECURITY_ALERT_EMAIL_DELIVERY_ENABLED.value(),
      },
      pushConfiguration: {
        configured: vapidKey.length > 20,
        vapidKey,
        serviceWorkerPath: "/firebase-messaging-sw.js",
      },
      localPushEndpoint: {
        active: localEndpointDocuments.length > 0,
        endpointId: localEndpointDocuments[0]?.id || "",
        activeEndpointCount: localEndpointDocuments.length,
      },
      summary: {
        status: criticalCount > 0
          ? "critical"
          : unreviewedCount > 0
            ? "attention"
            : "protected",
        unreviewedCount,
        criticalCount,
        activePushEndpoints: endpointsSnapshot.size,
      },
      account: {
        isAnonymous: Boolean(user.providerData.length === 0 && !user.email),
        emailVerified: Boolean(user.emailVerified),
        maskedEmail: maskEmail(user.email),
      },
      alerts,
      generatedAt: new Date().toISOString(),
    };
  },
);

const updateSecurityAlertSettings = onCall(
  standardCallableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    const requested = request.data?.preferences;

    if (!requested || typeof requested !== "object" || Array.isArray(requested)) {
      throw new HttpsError(
        "invalid-argument",
        "Security alert preferences are required.",
      );
    }

    const preferences = await updateSecurityAlertPreferences(uid, requested);

    return {
      preferences,
      updatedAt: new Date().toISOString(),
    };
  },
);

const acknowledgeSecurityAlertEntry = onCall(
  standardCallableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    const alertId = normalizeAlertId(request.data?.alertId);

    if (!alertId) {
      throw new HttpsError("invalid-argument", "A valid alert is required.");
    }

    const result = await acknowledgeSecurityAlert({
      uid,
      alertId,
      recognizedInstallation: Boolean(request.data?.recognizeInstallation),
    });

    if (!result) {
      throw new HttpsError("not-found", "The security alert was not found.");
    }

    return {
      success: true,
      ...result,
    };
  },
);

const markAllSecurityAlertsReviewed = onCall(
  standardCallableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    const snapshot = await securityAlertEntriesRef(uid)
      .where("status", "==", "new")
      .limit(SECURITY_ALERT_MARK_ALL_LIMIT)
      .get();
    const batch = getFirestore().batch();

    snapshot.docs.forEach((documentSnapshot) => {
      batch.set(
        documentSnapshot.ref,
        {
          status: "acknowledged",
          acknowledgedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    });

    if (!snapshot.empty) {
      await batch.commit();
    }

    if (snapshot.size < SECURITY_ALERT_MARK_ALL_LIMIT) {
      await securityAlertUserRef(uid).set(
        {
          summary: {
            hasUnreviewedAlerts: false,
          },
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }

    return {
      reviewedCount: snapshot.size,
      hasMore: snapshot.size === SECURITY_ALERT_MARK_ALL_LIMIT,
    };
  },
);

const registerSecurityPushEndpoint = onCall(
  standardCallableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    const registrationToken = String(
      request.data?.registrationToken || "",
    ).trim();
    const installationId = normalizeInstallationId(
      request.data?.installationId,
    );
    const previousEndpointId = normalizeAlertId(
      request.data?.previousEndpointId,
    );

    if (
      registrationToken.length < 40 ||
      registrationToken.length > 4096 ||
      !installationId
    ) {
      throw new HttpsError(
        "invalid-argument",
        "A valid push endpoint and installation are required.",
      );
    }

    const endpointId = hashPushEndpoint(registrationToken);
    const device = sanitizeDevice(
      request.data?.device || parseDevice(getRequestUserAgent(request)),
    );
    const endpointsRef = securityAlertUserRef(uid).collection("push_endpoints");
    const endpointRef = endpointsRef.doc(endpointId);
    const [endpointSnapshot, installationEndpointsSnapshot, rootSnapshot] =
      await Promise.all([
        endpointRef.get(),
        endpointsRef
          .where("installationId", "==", installationId)
          .limit(50)
          .get(),
        securityAlertUserRef(uid).get(),
      ]);

    const batch = getFirestore().batch();

    batch.set(
      endpointRef,
      {
        endpointId,
        uid,
        installationId,
        registrationToken,
        platform: "web",
        status: "active",
        language: normalizeLanguage(request.data?.language),
        device,
        permission: "granted",
        ...(endpointSnapshot.exists
          ? {}
          : { createdAt: FieldValue.serverTimestamp() }),
        updatedAt: FieldValue.serverTimestamp(),
        lastConfirmedAt: FieldValue.serverTimestamp(),
        revokedAt: FieldValue.delete(),
        invalidatedAt: FieldValue.delete(),
        schemaVersion: 1,
      },
      { merge: true },
    );

    installationEndpointsSnapshot.docs.forEach((documentSnapshot) => {
      if (
        documentSnapshot.id === endpointId ||
        documentSnapshot.data()?.status !== "active"
      ) {
        return;
      }

      batch.set(
        documentSnapshot.ref,
        {
          status: "replaced",
          registrationToken: FieldValue.delete(),
          replacedByEndpointId: endpointId,
          replacedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    });

    if (
      previousEndpointId &&
      previousEndpointId !== endpointId &&
      !installationEndpointsSnapshot.docs.some(
        (documentSnapshot) => documentSnapshot.id === previousEndpointId,
      )
    ) {
      logger.info("Ignored a stale push endpoint outside the current installation.", {
        subject: hashSecurityLogSubject(uid),
      });
    }

    await batch.commit();
    let preferences = mergePreferences(rootSnapshot.data()?.preferences);

    if (!preferences.pushEnabled) {
      preferences = await updateSecurityAlertPreferences(uid, {
        pushEnabled: true,
      });
    }

    return {
      endpointId,
      status: "active",
      localPushEndpoint: {
        active: true,
        endpointId,
      },
      preferences,
    };
  },
);

const unregisterSecurityPushEndpoint = onCall(
  standardCallableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    const suppliedEndpointId = normalizeAlertId(request.data?.endpointId);
    const suppliedRegistrationToken = String(
      request.data?.registrationToken || "",
    ).trim();
    const installationId = normalizeInstallationId(
      request.data?.installationId,
    );

    if (!suppliedEndpointId && !suppliedRegistrationToken && !installationId) {
      throw new HttpsError(
        "invalid-argument",
        "A valid push endpoint is required.",
      );
    }

    const endpointId = suppliedEndpointId || (
      suppliedRegistrationToken
        ? hashPushEndpoint(suppliedRegistrationToken)
        : ""
    );

    if (!endpointId && !installationId) {
      throw new HttpsError(
        "invalid-argument",
        "A valid push endpoint is required.",
      );
    }

    const endpointsRef = securityAlertUserRef(uid).collection("push_endpoints");
    const references = new Map();

    if (endpointId) {
      references.set(endpointId, endpointsRef.doc(endpointId));
    }

    if (installationId) {
      const installationEndpoints = await endpointsRef
        .where("installationId", "==", installationId)
        .limit(50)
        .get();

      installationEndpoints.docs.forEach((documentSnapshot) => {
        if (documentSnapshot.data()?.status === "active") {
          references.set(documentSnapshot.id, documentSnapshot.ref);
        }
      });
    }

    const batch = getFirestore().batch();

    references.forEach((reference) => {
      batch.set(
        reference,
        {
          status: "revoked",
          registrationToken: FieldValue.delete(),
          revokedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    });

    if (references.size > 0) {
      await batch.commit();
    }

    const rootSnapshot = await securityAlertUserRef(uid).get();
    const preferences = mergePreferences(rootSnapshot.data()?.preferences);

    return {
      endpointId: endpointId || "",
      status: "revoked",
      revokedCount: references.size,
      localPushEndpoint: {
        active: false,
        endpointId: "",
      },
      preferences,
    };
  },
);

const getSecurityPushConfiguration = onCall(
  standardCallableOptions,
  async (request) => {
    await requireActiveAuthenticatedRequest(request);
    const vapidKey = String(SECURITY_PUSH_VAPID_PUBLIC_KEY.value() || "");

    return {
      configured: vapidKey.length > 20,
      vapidKey,
      serviceWorkerPath: "/firebase-messaging-sw.js",
    };
  },
);

const recordSecurityAction = onCall(
  standardCallableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    const type = String(request.data?.type || "");
    const sourceEventId = normalizeSourceEventId(request.data?.sourceEventId);

    if (!CLIENT_RECORDED_ALERT_TYPES.has(type) || !sourceEventId) {
      throw new HttpsError(
        "invalid-argument",
        "A supported security event is required.",
      );
    }

    const rateLimitClaimed = await claimClientEventRateLimit(uid, type);

    if (!rateLimitClaimed) {
      throw new HttpsError(
        "resource-exhausted",
        "Security events are being recorded too quickly.",
      );
    }

    const user = await getAuth().getUser(uid);
    const language = await getUserLanguage(uid);
    const result = await createSecurityAlert({
      uid,
      type,
      sourceEventId,
      sessionId: normalizeSessionId(request.data?.sessionId),
      installationId: normalizeInstallationId(request.data?.installationId),
      device: parseDevice(getRequestUserAgent(request)),
      metadata: request.data?.metadata,
      isAnonymous: Boolean(user.providerData.length === 0 && !user.email),
      language,
    });

    return result;
  },
);

const reportSecurityAlertEntry = onCall(
  criticalCallableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    requireRecentAuthentication(request);
    const alertId = normalizeAlertId(request.data?.alertId);
    const currentSessionId = normalizeSessionId(
      request.data?.currentSessionId,
    );

    if (!alertId || !currentSessionId || !request.data?.revocationCompleted) {
      throw new HttpsError(
        "failed-precondition",
        "Other sessions must be revoked before reporting this incident.",
      );
    }

    const result = await reportSecurityIncident({
      uid,
      alertId,
      currentSessionId,
      revokedSessionCount: request.data?.revokedSessionCount,
    });

    if (!result) {
      throw new HttpsError("not-found", "The security alert was not found.");
    }

    return {
      success: true,
      ...result,
    };
  },
);

const recordAccountDeletionRequestSecurityAlert = onDocumentCreated(
  {
    document: "account_deletion_requests/{uid}",
    region: SECURITY_ALERT_REGION,
    timeoutSeconds: 30,
    retry: true,
  },
  async (event) => {
    const uid = String(event.params.uid || "");
    const data = event.data?.data() || {};

    if (
      !uid ||
      data.uid !== uid ||
      !["pending_confirmation", "pending_deletion"].includes(data.status)
    ) {
      return null;
    }

    await createSecurityAlert({
      uid,
      type: SECURITY_ALERT_TYPES.ACCOUNT_DELETION_REQUESTED,
      sourceEventId: `account-deletion-request:${data.requestId || event.id}`,
      language: await getUserLanguage(uid),
    });

    return null;
  },
);

const recordAccountDeletionStatusSecurityAlert = onDocumentUpdated(
  {
    document: "account_deletion_requests/{uid}",
    region: SECURITY_ALERT_REGION,
    timeoutSeconds: 30,
    retry: true,
  },
  async (event) => {
    const uid = String(event.params.uid || "");
    const before = event.data?.before.data() || {};
    const after = event.data?.after.data() || {};

    if (!uid || after.uid !== uid || before.status === after.status) {
      return null;
    }

    const type = ["pending_confirmation", "pending_deletion"].includes(
      after.status,
    )
      ? SECURITY_ALERT_TYPES.ACCOUNT_DELETION_REQUESTED
      : after.status === "scheduled"
        ? SECURITY_ALERT_TYPES.ACCOUNT_DELETION_SCHEDULED
        : after.status === "cancelled"
          ? SECURITY_ALERT_TYPES.ACCOUNT_DELETION_CANCELLED
          : null;

    if (!type) {
      return null;
    }

    await createSecurityAlert({
      uid,
      type,
      sourceEventId:
        `account-deletion-${after.status}:${after.requestId || event.id}`,
      language: await getUserLanguage(uid),
    });

    return null;
  },
);

module.exports = {
  DEFAULT_SECURITY_ALERT_PREFERENCES,
  SECURITY_ALERT_HMAC_SECRET,
  acknowledgeSecurityAlertEntry,
  getSecurityAlertOverview,
  getSecurityPushConfiguration,
  markAllSecurityAlertsReviewed,
  recordAccountDeletionRequestSecurityAlert,
  recordAccountDeletionStatusSecurityAlert,
  recordSecurityAction,
  recordSecurityLoginSession,
  registerSecurityPushEndpoint,
  reportSecurityAlertEntry,
  unregisterSecurityPushEndpoint,
  updateSecurityAlertSettings,
};
