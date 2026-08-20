const crypto = require("crypto");

const {
  onCall,
  HttpsError,
} = require("firebase-functions/v2/https");

const {
  getAuth,
} = require("firebase-admin/auth");

const {
  getFirestore,
  FieldValue,
  Timestamp,
} = require("firebase-admin/firestore");

const LOGIN_ACTIVITY_REGION = "us-central1";
const LOGIN_ACTIVITY_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const LOGIN_ACTIVITY_RECENT_AUTH_SECONDS = 5 * 60;
const LOGIN_ACTIVITY_RESULT_LIMIT = 30;
const LOGIN_ACTIVITY_REVOKE_BATCH_LIMIT = 450;
const LOGIN_ACTIVITY_MAX_REVOKE_PASSES = 20;
const LOGIN_ACTIVITY_INSTALLATION_DEDUPE_LIMIT = 450;
const LOGIN_SESSION_CLAIM = "vibelinkSessionId";
const LOGIN_ACTIVITY_COLLECTION = "user_login_activity";
const LOGIN_ACTIVITY_ENTRIES = "login_session_entries";

const {
  SECURITY_ALERT_TYPES,
  createSecurityAlert,
  normalizeLanguage,
} = require("./security_alert_engine");

const {
  isExactInstallationSession,
} = require("./login_activity_logic");

const {
  isAccountDeactivated,
  requireActiveAuthenticatedRequest,
} = require("./account_state_guard");

const callableOptions = {
  region: LOGIN_ACTIVITY_REGION,
  timeoutSeconds: 20,
};

function requireAuthenticatedRequest(request) {
  if (!request.auth?.uid) {
    throw new HttpsError(
      "unauthenticated",
      "Authentication is required.",
    );
  }

  return request.auth.uid;
}

function isValidSessionId(value) {
  return /^[A-Za-z0-9_-]{20,80}$/.test(String(value || ""));
}

function normalizeInstallationId(value) {
  const normalized = String(value || "")
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, 100);

  return /^[A-Za-z0-9_-]{20,100}$/.test(normalized)
    ? normalized
    : "";
}

function normalizeUserAgent(value) {
  return String(value || "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, 600);
}

function getRequestUserAgent(request) {
  return normalizeUserAgent(
    request.rawRequest?.get?.("user-agent") ||
      request.rawRequest?.headers?.["user-agent"] ||
      "",
  );
}

function readVersion(userAgent, expression) {
  const match = userAgent.match(expression);

  if (!match?.[1]) {
    return "";
  }

  return match[1].replaceAll("_", ".").slice(0, 24);
}

function detectBrowser(userAgent) {
  const browserRules = [
    {
      name: "Edge",
      expression: /EdgA?\/([\d.]+)/i,
    },
    {
      name: "Opera",
      expression: /(?:OPR|Opera)\/([\d.]+)/i,
    },
    {
      name: "Samsung Internet",
      expression: /SamsungBrowser\/([\d.]+)/i,
    },
    {
      name: "Chrome",
      expression: /(?:Chrome|CriOS)\/([\d.]+)/i,
    },
    {
      name: "Firefox",
      expression: /(?:Firefox|FxiOS)\/([\d.]+)/i,
    },
    {
      name: "Safari",
      expression: /Version\/([\d.]+).*Safari/i,
    },
  ];

  const detected = browserRules.find(({ expression }) =>
    expression.test(userAgent),
  );

  if (!detected) {
    return {
      name: "Unknown browser",
      version: "",
    };
  }

  return {
    name: detected.name,
    version: readVersion(userAgent, detected.expression),
  };
}

function detectOperatingSystem(userAgent) {
  if (/Android/i.test(userAgent)) {
    return {
      name: "Android",
      version: readVersion(userAgent, /Android\s([\d.]+)/i),
    };
  }

  if (/(iPhone|iPad|iPod)/i.test(userAgent)) {
    return {
      name: "iOS",
      version: readVersion(userAgent, /OS\s([\d_]+)/i),
    };
  }

  if (/Windows NT/i.test(userAgent)) {
    const version = readVersion(userAgent, /Windows NT\s([\d.]+)/i);
    const windowsNames = {
      "10.0": "Windows",
      "6.3": "Windows 8.1",
      "6.2": "Windows 8",
      "6.1": "Windows 7",
    };

    return {
      name: windowsNames[version] || "Windows",
      version,
    };
  }

  if (/Mac OS X/i.test(userAgent)) {
    return {
      name: "macOS",
      version: readVersion(userAgent, /Mac OS X\s([\d_]+)/i),
    };
  }

  if (/CrOS/i.test(userAgent)) {
    return {
      name: "ChromeOS",
      version: "",
    };
  }

  if (/Linux/i.test(userAgent)) {
    return {
      name: "Linux",
      version: "",
    };
  }

  return {
    name: "Unknown system",
    version: "",
  };
}

function detectDeviceType(userAgent) {
  if (/iPad|Tablet|PlayBook|Silk/i.test(userAgent)) {
    return "tablet";
  }

  if (/Mobi|iPhone|iPod|Android/i.test(userAgent)) {
    return "mobile";
  }

  return "desktop";
}

function parseDevice(userAgentValue) {
  const userAgent = normalizeUserAgent(userAgentValue);
  const browser = detectBrowser(userAgent);
  const operatingSystem = detectOperatingSystem(userAgent);

  return {
    browser: browser.name,
    browserVersion: browser.version,
    operatingSystem: operatingSystem.name,
    operatingSystemVersion: operatingSystem.version,
    deviceType: detectDeviceType(userAgent),
  };
}

function normalizeSignInMethod(value, isAnonymous = false) {
  if (isAnonymous) {
    return "anonymous";
  }

  const normalized = String(value || "").toLowerCase();

  if (normalized.includes("password")) {
    return "password";
  }

  if (normalized.includes("custom")) {
    return "custom";
  }

  return "unknown";
}

function sessionDocument(uid, sessionId) {
  return getFirestore()
    .collection(LOGIN_ACTIVITY_COLLECTION)
    .doc(uid)
    .collection(LOGIN_ACTIVITY_ENTRIES)
    .doc(sessionId);
}

function sessionCollection(uid) {
  return getFirestore()
    .collection(LOGIN_ACTIVITY_COLLECTION)
    .doc(uid)
    .collection(LOGIN_ACTIVITY_ENTRIES);
}

async function revokeDuplicateInstallationSessions({
  uid,
  installationId,
  currentSessionId,
}) {
  const normalizedInstallationId = normalizeInstallationId(installationId);

  if (
    !normalizedInstallationId ||
    !isValidSessionId(currentSessionId)
  ) {
    return 0;
  }

  const snapshot = await sessionCollection(uid)
    .where("installationId", "==", normalizedInstallationId)
    .limit(LOGIN_ACTIVITY_INSTALLATION_DEDUPE_LIMIT)
    .get();
  const duplicates = snapshot.docs.filter(
    (documentSnapshot) =>
      documentSnapshot.id !== currentSessionId &&
      documentSnapshot.data()?.status !== "revoked",
  );

  if (!duplicates.length) {
    return 0;
  }

  const batch = getFirestore().batch();

  duplicates.forEach((documentSnapshot) => {
    batch.set(
      documentSnapshot.ref,
      {
        status: "revoked",
        revokedAt: FieldValue.serverTimestamp(),
        revokedReason: "replaced_on_same_installation",
      },
      { merge: true },
    );
  });

  await batch.commit();
  return duplicates.length;
}

function createSessionId(eventId = "") {
  if (eventId) {
    return crypto
      .createHash("sha256")
      .update(String(eventId))
      .digest("base64url")
      .slice(0, 40);
  }

  return crypto.randomBytes(30).toString("base64url");
}

function buildSessionData({
  userAgent,
  signInMethod,
  signedInAt,
  source,
  isAnonymous,
  installationId = "",
}) {
  const signedInDate = signedInAt instanceof Date
    ? signedInAt
    : new Date(signedInAt || Date.now());

  const safeSignedInDate = Number.isNaN(signedInDate.getTime())
    ? new Date()
    : signedInDate;

  return {
    ...parseDevice(userAgent),
    signInMethod: normalizeSignInMethod(signInMethod, isAnonymous),
    signedInAt: Timestamp.fromDate(safeSignedInDate),
    createdAt: FieldValue.serverTimestamp(),
    status: "active",
    source,
    isAnonymous: Boolean(isAnonymous),
    ...(normalizeInstallationId(installationId)
      ? { installationId: normalizeInstallationId(installationId) }
      : {}),
    lastSeenAt: FieldValue.serverTimestamp(),
    revokedAt: null,
    expiresAt: Timestamp.fromMillis(
      safeSignedInDate.getTime() + LOGIN_ACTIVITY_RETENTION_MS,
    ),
  };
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

function serializeSession(snapshot) {
  const data = snapshot.data() || {};

  return {
    sessionId: snapshot.id,
    browser: String(data.browser || "Unknown browser"),
    browserVersion: String(data.browserVersion || ""),
    operatingSystem: String(data.operatingSystem || "Unknown system"),
    operatingSystemVersion: String(data.operatingSystemVersion || ""),
    deviceType: ["desktop", "mobile", "tablet"].includes(data.deviceType)
      ? data.deviceType
      : "unknown",
    signInMethod: ["password", "anonymous", "custom"].includes(
      data.signInMethod,
    )
      ? data.signInMethod
      : "unknown",
    status: data.status === "revoked" ? "revoked" : "active",
    installationId: normalizeInstallationId(data.installationId),
    signedInAt: serializeTimestamp(data.signedInAt),
    lastSeenAt: serializeTimestamp(data.lastSeenAt),
    revokedAt: serializeTimestamp(data.revokedAt),
  };
}

async function recordLoginActivityBeforeSignIn(event) {
  const uid = event.data?.uid;

  if (!uid) {
    return undefined;
  }

  if (await isAccountDeactivated(uid)) {
    return {};
  }

  const restoredSessionId = event.data?.customClaims?.[LOGIN_SESSION_CLAIM];
  const sessionId = isValidSessionId(restoredSessionId)
    ? restoredSessionId
    : createSessionId(event.eventId);
  const isAnonymous =
    !event.data?.email &&
    !event.data?.providerData?.length;
  const sessionData = buildSessionData({
    userAgent: event.userAgent,
    signInMethod:
      event.credential?.providerId ||
      event.additionalUserInfo?.providerId ||
      event.eventType,
    signedInAt: event.timestamp,
    source: isValidSessionId(restoredSessionId)
      ? "session_restore"
      : "blocking_sign_in",
    isAnonymous,
  });

  try {
    await sessionDocument(uid, sessionId).set(sessionData, { merge: true });
  } catch (error) {
    console.error("Login activity could not be recorded.", {
      uid,
      sessionId,
      errorCode: error?.code || "unknown",
    });
  }

  return {
    sessionClaims: {
      [LOGIN_SESSION_CLAIM]: sessionId,
    },
  };
}

const ensureLoginActivitySession = onCall(
  callableOptions,
  async (request) => {
    const uid = requireAuthenticatedRequest(request);
    const authTime = Number(request.auth.token?.auth_time);
    const user = await getAuth().getUser(uid);
    const tokensValidAfterSeconds = Math.floor(
      new Date(user.tokensValidAfterTime || 0).getTime() / 1000,
    );

    if (
      Number.isFinite(authTime) &&
      Number.isFinite(tokensValidAfterSeconds) &&
      authTime < tokensValidAfterSeconds
    ) {
      throw new HttpsError(
        "unauthenticated",
        "This login session has been revoked.",
      );
    }

    const claimSessionId = request.auth.token?.[LOGIN_SESSION_CLAIM];
    const storedSessionId = request.data?.storedSessionId;
    const installationId = normalizeInstallationId(
      request.data?.installationId,
    );

    const candidates = [claimSessionId, storedSessionId].filter(
      (value, index, values) =>
        isValidSessionId(value) && values.indexOf(value) === index,
    );

    for (const sessionId of candidates) {
      const snapshot = await sessionDocument(uid, sessionId).get();
      const expiresAt = snapshot.data()?.expiresAt?.toMillis?.() || 0;
      const storedInstallationId = normalizeInstallationId(
        snapshot.data()?.installationId,
      );
      const isRevoked = snapshot.data()?.status === "revoked";

      if (
        snapshot.exists &&
        isRevoked &&
        sessionId === claimSessionId
      ) {
        throw new HttpsError(
          "unauthenticated",
          "This login session has been revoked.",
        );
      }

      const belongsToInstallation =
        !installationId ||
        !storedInstallationId ||
        storedInstallationId === installationId;

      if (
        snapshot.exists &&
        !isRevoked &&
        expiresAt > Date.now() &&
        belongsToInstallation
      ) {
        await snapshot.ref.set(
          {
            lastSeenAt: FieldValue.serverTimestamp(),
            ...(installationId ? { installationId } : {}),
          },
          { merge: true },
        );

        await revokeDuplicateInstallationSessions({
          uid,
          installationId,
          currentSessionId: sessionId,
        });

        return {
          sessionId,
          source: sessionId === claimSessionId ? "claim" : "storage",
        };
      }
    }

    const sessionId = createSessionId();
    const signInProvider = request.auth.token?.firebase?.sign_in_provider;
    const isAnonymous = signInProvider === "anonymous";

    await sessionDocument(uid, sessionId).set(
      buildSessionData({
        userAgent: getRequestUserAgent(request),
        signInMethod: signInProvider,
        signedInAt: new Date(),
        source: "session_recovery",
        isAnonymous,
        installationId,
      }),
    );

    await revokeDuplicateInstallationSessions({
      uid,
      installationId,
      currentSessionId: sessionId,
    });

    return {
      sessionId,
      source: "created",
    };
  },
);

const getLoginActivity = onCall(
  callableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    const retentionStart = Timestamp.fromMillis(
      Date.now() - LOGIN_ACTIVITY_RETENTION_MS,
    );

    const snapshot = await sessionCollection(uid)
      .where("signedInAt", ">=", retentionStart)
      .orderBy("signedInAt", "desc")
      .limit(LOGIN_ACTIVITY_RESULT_LIMIT)
      .get();

    const sessionSnapshots = [...snapshot.docs];
    const currentSessionId = String(
      request.data?.currentSessionId || "",
    );

    if (
      isValidSessionId(currentSessionId) &&
      !sessionSnapshots.some(
        (documentSnapshot) =>
          documentSnapshot.id === currentSessionId,
      )
    ) {
      const currentSnapshot = await sessionDocument(
        uid,
        currentSessionId,
      ).get();

      if (
        currentSnapshot.exists &&
        currentSnapshot.data()?.status !== "revoked"
      ) {
        sessionSnapshots.push(currentSnapshot);
      }
    }

    const activeSessionSnapshots = sessionSnapshots.filter(
      (documentSnapshot) =>
        documentSnapshot.data()?.status !== "revoked",
    );

    return {
      sessions: activeSessionSnapshots.map(serializeSession),
      retentionDays: 90,
      generatedAt: new Date().toISOString(),
    };
  },
);

const closeLoginActivitySession = onCall(
  callableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    const sessionId = String(request.data?.sessionId || "");
    const installationId = normalizeInstallationId(
      request.data?.installationId,
    );

    if (!isValidSessionId(sessionId) || !installationId) {
      throw new HttpsError(
        "invalid-argument",
        "A valid session and installation are required.",
      );
    }

    const sessionRef = sessionDocument(uid, sessionId);
    const sessionSnapshot = await sessionRef.get();

    if (!sessionSnapshot.exists) {
      return {
        sessionId,
        alreadyClosed: true,
      };
    }

    const session = sessionSnapshot.data() || {};
    const sessionInstallationId = normalizeInstallationId(
      session.installationId,
    );

    if (!isExactInstallationSession(
      sessionInstallationId,
      installationId,
    )) {
      throw new HttpsError(
        "failed-precondition",
        "The session belongs to another installation.",
      );
    }

    const alreadyClosed = session.status === "revoked";

    if (!alreadyClosed) {
      await sessionRef.set(
        {
          status: "revoked",
          revokedAt: FieldValue.serverTimestamp(),
          revokedReason: "user_signed_out",
          lastSeenAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }

    return {
      sessionId,
      alreadyClosed,
    };
  },
);

const revokeOtherLoginSessions = onCall(
  callableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    const currentSessionId = request.data?.currentSessionId;
    const installationId = normalizeInstallationId(
      request.data?.installationId,
    );

    if (!isValidSessionId(currentSessionId) || !installationId) {
      throw new HttpsError(
        "invalid-argument",
        "A valid current session and installation are required.",
      );
    }

    const authTime = Number(request.auth.token?.auth_time);
    const nowSeconds = Math.floor(Date.now() / 1000);

    if (
      !Number.isFinite(authTime) ||
      nowSeconds - authTime > LOGIN_ACTIVITY_RECENT_AUTH_SECONDS
    ) {
      throw new HttpsError(
        "failed-precondition",
        "Recent authentication is required.",
      );
    }

    const authAdmin = getAuth();
    const user = await authAdmin.getUser(uid);
    const hasPasswordProvider = user.providerData.some(
      (provider) => provider.providerId === "password",
    );

    if (!user.email || !hasPasswordProvider) {
      throw new HttpsError(
        "failed-precondition",
        "This account cannot revoke other sessions.",
      );
    }

    const currentSnapshot = await sessionDocument(
      uid,
      currentSessionId,
    ).get();

    if (
      !currentSnapshot.exists ||
      currentSnapshot.data()?.status === "revoked"
    ) {
      throw new HttpsError(
        "failed-precondition",
        "The current session is no longer active.",
      );
    }

    const currentInstallationId = normalizeInstallationId(
      currentSnapshot.data()?.installationId,
    );

    if (currentInstallationId !== installationId) {
      throw new HttpsError(
        "failed-precondition",
        "The current session belongs to another installation.",
      );
    }

    let revokedSessionCount = 0;
    let revocationRecordsComplete = true;
    const revokedSessionIds = [];

    try {
      for (
        let pass = 0;
        pass < LOGIN_ACTIVITY_MAX_REVOKE_PASSES;
        pass += 1
      ) {
        const activeSessions = await sessionCollection(uid)
          .where("status", "==", "active")
          .limit(LOGIN_ACTIVITY_REVOKE_BATCH_LIMIT)
          .get();
        const revocableSessions = activeSessions.docs.filter(
          (snapshot) => snapshot.id !== currentSessionId,
        );

        if (!revocableSessions.length) {
          break;
        }

        const batch = getFirestore().batch();

        revocableSessions.forEach((snapshot) => {
          batch.set(
            snapshot.ref,
            {
              status: "revoked",
              revokedAt: FieldValue.serverTimestamp(),
            },
            { merge: true },
          );
        });

        await batch.commit();
        revokedSessionCount += revocableSessions.length;
        revokedSessionIds.push(
          ...revocableSessions.map((snapshot) => snapshot.id),
        );

        if (
          activeSessions.size <
          LOGIN_ACTIVITY_REVOKE_BATCH_LIMIT
        ) {
          break;
        }
      }

      await sessionDocument(uid, currentSessionId).set(
        {
          lastConfirmedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    } catch (error) {
      revocationRecordsComplete = false;
      console.error("Revoked sessions could not be fully marked.", {
        uid,
        errorCode: error?.code || "unknown",
      });
    }

    try {
      await createSecurityAlert({
        uid,
        type: SECURITY_ALERT_TYPES.OTHER_SESSIONS_REVOKED,
        sourceEventId: `session-revocation:${crypto.randomUUID()}`,
        sessionId: currentSessionId,
        installationId: currentInstallationId,
        device: currentSnapshot.data() || {},
        metadata: {
          revokedSessionCount,
          revocationRecordsComplete,
        },
        language: normalizeLanguage(request.data?.language),
      });
    } catch (error) {
      console.error("Session revocation alert could not be recorded.", {
        uid,
        errorCode: error?.code || "unknown",
      });
    }

    return {
      uid,
      currentSessionId,
      revokedSessionCount,
      revokedSessionIds,
      revocationRecordsComplete,
    };
  },
);

const revokeLoginSession = onCall(
  callableOptions,
  async (request) => {
    const uid = await requireActiveAuthenticatedRequest(request);
    const currentSessionId = String(request.data?.currentSessionId || "");
    const targetSessionId = String(request.data?.targetSessionId || "");
    const installationId = normalizeInstallationId(
      request.data?.installationId,
    );

    if (
      !isValidSessionId(currentSessionId) ||
      !isValidSessionId(targetSessionId) ||
      !installationId
    ) {
      throw new HttpsError(
        "invalid-argument",
        "Valid current, target, and installation sessions are required.",
      );
    }

    if (targetSessionId === currentSessionId) {
      throw new HttpsError(
        "failed-precondition",
        "The current session cannot revoke itself.",
      );
    }

    const [currentSnapshot, targetSnapshot] = await Promise.all([
      sessionDocument(uid, currentSessionId).get(),
      sessionDocument(uid, targetSessionId).get(),
    ]);
    const currentInstallationId = normalizeInstallationId(
      currentSnapshot.data()?.installationId,
    );

    if (
      !currentSnapshot.exists ||
      currentSnapshot.data()?.status === "revoked" ||
      currentInstallationId !== installationId
    ) {
      throw new HttpsError(
        "failed-precondition",
        "The current session could not be verified.",
      );
    }

    if (
      !targetSnapshot.exists ||
      targetSnapshot.data()?.status === "revoked"
    ) {
      return {
        currentSessionId,
        revokedSessionId: targetSessionId,
        alreadyRevoked: true,
      };
    }

    await targetSnapshot.ref.set(
      {
        status: "revoked",
        revokedAt: FieldValue.serverTimestamp(),
        revokedReason: "revoked_by_current_session",
      },
      { merge: true },
    );

    try {
      await createSecurityAlert({
        uid,
        type: SECURITY_ALERT_TYPES.OTHER_SESSIONS_REVOKED,
        sourceEventId: `session-revocation:${crypto.randomUUID()}`,
        sessionId: currentSessionId,
        installationId: currentInstallationId,
        device: currentSnapshot.data() || {},
        metadata: {
          revokedSessionCount: 1,
          revocationRecordsComplete: true,
        },
        language: normalizeLanguage(request.data?.language),
      });
    } catch (error) {
      console.error("Individual session revocation alert could not be recorded.", {
        uid,
        targetSessionId,
        errorCode: error?.code || "unknown",
      });
    }

    return {
      currentSessionId,
      revokedSessionId: targetSessionId,
      alreadyRevoked: false,
    };
  },
);

module.exports = {
  closeLoginActivitySession,
  getRequestUserAgent,
  parseDevice,
  recordLoginActivityBeforeSignIn,
  ensureLoginActivitySession,
  getLoginActivity,
  revokeLoginSession,
  revokeOtherLoginSessions,
};
