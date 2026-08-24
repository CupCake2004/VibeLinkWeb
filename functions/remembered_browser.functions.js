"use strict";

const crypto = require("node:crypto");

const {
  onRequest,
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
  getAppCheck,
} = require("firebase-admin/app-check");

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
  hasRealSecondFactor,
} = require("./remembered_device.logic");

const {
  REMEMBERED_BROWSER_RATE_LIMIT_MAX_ATTEMPTS,
  REMEMBERED_BROWSER_RATE_LIMIT_WINDOW_MS,
  REMEMBERED_BROWSER_TTL_MS,
  buildRememberedBrowserCookie,
  buildRememberedBrowserRateLimitId,
  createRememberedBrowserToken,
  hashRememberedBrowserToken,
  isAllowedRememberedBrowserOrigin,
  isRememberedBrowserAccountUsable,
  normalizeEmail,
  normalizeRememberedBrowserNetworkAddress,
  readRememberedBrowserToken,
  timestampToMillis,
} = require("./remembered_browser.logic");

const REGION = "us-central1";
const BROWSER_SESSIONS_COLLECTION =
  "remembered_browser_sessions";
const RATE_LIMITS_COLLECTION =
  "remembered_browser_rate_limits";
const LOGIN_ACTIVITY_COLLECTION =
  "user_login_activity";
const LOGIN_ACTIVITY_ENTRIES =
  "login_session_entries";
const RECENT_AUTH_SECONDS = 5 * 60;
const MAX_BROWSER_SESSIONS_PER_ACCOUNT = 100;
const MAX_ACCOUNTS_PER_BROWSER = 20;
const CLEANUP_BATCH_SIZE = 250;

const SECURITY_ALERT_HMAC_SECRET = defineSecret(
  "SECURITY_ALERT_HMAC_SECRET",
);

const VIBELINK_IDENTITY_WEB_API_KEY = defineString(
  "VIBELINK_IDENTITY_WEB_API_KEY",
);

const REMEMBERED_DEVICE_ENFORCE_APP_CHECK =
  defineBoolean(
    "REMEMBERED_DEVICE_ENFORCE_APP_CHECK",
    { default: true },
  );

const requestOptions = {
  region: REGION,
  timeoutSeconds: 30,
  memory: "256MiB",
  invoker: "public",
  secrets: [SECURITY_ALERT_HMAC_SECRET],
};

function httpError(status, code, message) {
  const error = new Error(message || code);
  error.status = status;
  error.publicCode = code;
  return error;
}

function sendJson(response, status, body) {
  response.set("Cache-Control", "no-store, max-age=0");
  response.set("Pragma", "no-cache");
  response.set("X-Content-Type-Options", "nosniff");
  response.status(status).json(body);
}

function requireAllowedOrigin(request) {
  const origin = String(
    request.headers.origin || "",
  ).trim();

  if (!isAllowedRememberedBrowserOrigin(origin)) {
    throw httpError(
      403,
      "UNSUPPORTED_ORIGIN",
      "Remembered browser access is unavailable on this origin.",
    );
  }
}

async function requireAppCheck(request) {
  if (!REMEMBERED_DEVICE_ENFORCE_APP_CHECK.value()) {
    return;
  }

  const token = String(
    request.headers["x-firebase-appcheck"] || "",
  ).trim();

  if (!token) {
    throw httpError(
      401,
      "APP_CHECK_REQUIRED",
      "Application verification is required.",
    );
  }

  try {
    await getAppCheck().verifyToken(token);
  } catch {
    throw httpError(
      401,
      "APP_CHECK_INVALID",
      "Application verification failed.",
    );
  }
}

function readRequestBody(request) {
  const contentLength = Number(
    request.headers["content-length"] || 0,
  );

  if (
    Number.isFinite(contentLength) &&
    contentLength > 16_384
  ) {
    throw httpError(
      413,
      "REQUEST_TOO_LARGE",
      "The request is too large.",
    );
  }

  if (
    !request.body ||
    typeof request.body !== "object" ||
    Array.isArray(request.body)
  ) {
    throw httpError(
      400,
      "INVALID_REQUEST",
      "A JSON request body is required.",
    );
  }

  return request.body;
}

function normalizeSessionId(value) {
  const sessionId = String(value || "").trim();

  return /^[A-Za-z0-9_-]{20,100}$/.test(sessionId)
    ? sessionId
    : "";
}

function getRequestIpAddress(request) {
  const forwarded = String(
    request.headers["x-forwarded-for"] || "",
  ).split(",")[0].trim();

  return (
    forwarded ||
    String(request.ip || "").trim()
  ).slice(0, 100);
}

function getSecuritySecret() {
  const secret = String(
    SECURITY_ALERT_HMAC_SECRET.value() || "",
  ).trim();

  if (!secret) {
    throw httpError(
      503,
      "SECURITY_CONFIGURATION_UNAVAILABLE",
      "Remembered browser security is not configured.",
    );
  }

  return secret;
}

function getNetworkHash(request) {
  const normalizedAddress =
    normalizeRememberedBrowserNetworkAddress(
      getRequestIpAddress(request),
    );
  const networkHash = hashNetworkAddress(
    normalizedAddress,
    getSecuritySecret(),
  );

  if (!networkHash) {
    throw httpError(
      503,
      "NETWORK_CONTEXT_UNAVAILABLE",
      "The network context is unavailable.",
    );
  }

  return networkHash;
}

function getLegacyNetworkHash(request) {
  return hashNetworkAddress(
    getRequestIpAddress(request),
    getSecuritySecret(),
  );
}

function sendRememberedSignInFallback(
  response,
  reason,
  options = {},
) {
  const requiresMfa = Boolean(options.requiresMfa);

  logger.info(
    "Remembered-browser sign-in requires standard verification.",
    {
      action: "sign_in",
      remembered: false,
      reason: String(reason || "unknown").slice(0, 80),
      requiresMfa,
    },
  );

  sendJson(response, 200, {
    remembered: false,
    reason,
    ...(requiresMfa ? { requiresMfa: true } : {}),
  });
}

function loginSessionRef(uid, sessionId) {
  return getFirestore()
    .collection(LOGIN_ACTIVITY_COLLECTION)
    .doc(uid)
    .collection(LOGIN_ACTIVITY_ENTRIES)
    .doc(sessionId);
}

function browserSessionRef(tokenHash) {
  return getFirestore()
    .collection(BROWSER_SESSIONS_COLLECTION)
    .doc(tokenHash);
}

async function requireAuthenticatedUser(request) {
  const authorization = String(
    request.headers.authorization || "",
  ).trim();
  const match = authorization.match(/^Bearer\s+(.+)$/i);

  if (!match) {
    throw httpError(
      401,
      "AUTHENTICATION_REQUIRED",
      "Authentication is required.",
    );
  }

  let decoded;

  try {
    decoded = await getAuth().verifyIdToken(
      match[1],
      true,
    );
  } catch {
    throw httpError(
      401,
      "AUTHENTICATION_INVALID",
      "The authentication session is invalid.",
    );
  }

  const authTime = Number(decoded.auth_time || 0);
  const nowSeconds = Math.floor(Date.now() / 1000);

  if (
    !authTime ||
    nowSeconds - authTime > RECENT_AUTH_SECONDS
  ) {
    throw httpError(
      403,
      "RECENT_AUTHENTICATION_REQUIRED",
      "Recent authentication is required.",
    );
  }

  const user = await getAuth().getUser(decoded.uid);
  const factors = Array.isArray(
    user.multiFactor?.enrolledFactors,
  )
    ? user.multiFactor.enrolledFactors
    : [];

  if (
    !factors.length ||
    !hasRealSecondFactor(decoded)
  ) {
    throw httpError(
      403,
      "MULTI_FACTOR_AUTHENTICATION_REQUIRED",
      "Complete two-step verification first.",
    );
  }

  return {
    decoded,
    user,
  };
}

async function loadCurrentSessionContext({
  uid,
  sessionId,
  installationId,
  allowInstallationBinding = false,
}) {
  if (!sessionId || !installationId) {
    throw httpError(
      400,
      "SESSION_CONTEXT_REQUIRED",
      "A valid session and installation are required.",
    );
  }

  const snapshot = await loginSessionRef(
    uid,
    sessionId,
  ).get();
  const session = snapshot.data() || {};

  if (
    !snapshot.exists ||
    session.status === "revoked"
  ) {
    throw httpError(
      403,
      "SESSION_INACTIVE",
      "The current login session is inactive.",
    );
  }

  if (
    !normalizeInstallationId(session.installationId) &&
    allowInstallationBinding
  ) {
    await snapshot.ref.set({
      installationId,
      lastSeenAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    session.installationId = installationId;
  }

  if (
    !isExactInstallationSession(
      normalizeInstallationId(session.installationId),
      installationId,
    )
  ) {
    throw httpError(
      403,
      "INSTALLATION_MISMATCH",
      "The login session belongs to another installation.",
    );
  }

  return {
    session,
    sessionId,
    installationId,
    device: sanitizeDevice(session),
  };
}

async function enforceRateLimit({
  networkHash,
  email,
}) {
  const now = Date.now();
  const documentId = buildRememberedBrowserRateLimitId({
    networkHash,
    email,
    now,
  });

  if (!documentId) {
    throw httpError(
      503,
      "RATE_LIMIT_UNAVAILABLE",
      "Rate limiting is unavailable.",
    );
  }

  const ref = getFirestore()
    .collection(RATE_LIMITS_COLLECTION)
    .doc(documentId);

  const allowed = await getFirestore().runTransaction(
    async (transaction) => {
      const snapshot = await transaction.get(ref);
      const count = Math.max(
        0,
        Number(snapshot.data()?.count || 0),
      );

      if (
        count >=
        REMEMBERED_BROWSER_RATE_LIMIT_MAX_ATTEMPTS
      ) {
        return false;
      }

      transaction.set(ref, {
        count: count + 1,
        deleteAfter: Timestamp.fromMillis(
          now +
            REMEMBERED_BROWSER_RATE_LIMIT_WINDOW_MS * 2,
        ),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      return true;
    },
  );

  if (!allowed) {
    throw httpError(
      429,
      "TOO_MANY_ATTEMPTS",
      "Too many sign-in attempts. Try again shortly.",
    );
  }
}

async function verifyPasswordWithIdentityPlatform({
  email,
  password,
}) {
  const apiKey = String(
    VIBELINK_IDENTITY_WEB_API_KEY.value() || "",
  ).trim();

  if (!apiKey) {
    throw httpError(
      503,
      "IDENTITY_CONFIGURATION_UNAVAILABLE",
      "Identity verification is not configured.",
    );
  }

  let response;

  try {
    response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          password,
          returnSecureToken: true,
        }),
      },
    );
  } catch {
    throw httpError(
      503,
      "IDENTITY_SERVICE_UNAVAILABLE",
      "Identity verification is temporarily unavailable.",
    );
  }

  let data = {};

  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    const serviceCode = String(
      data?.error?.message || "",
    ).toUpperCase();

    if (
      response.status === 429 ||
      serviceCode.includes("TOO_MANY_ATTEMPTS")
    ) {
      throw httpError(
        429,
        "TOO_MANY_ATTEMPTS",
        "Too many sign-in attempts. Try again shortly.",
      );
    }

    throw httpError(
      401,
      "INVALID_CREDENTIALS",
      "The email address or password is incorrect.",
    );
  }

  const localId = String(data.localId || "").trim();
  const pendingCredential = String(
    data.mfaPendingCredential || "",
  ).trim();

  if (!localId || !pendingCredential) {
    return {
      localId,
      firstFactorVerified: Boolean(localId),
      requiresMfa: false,
    };
  }

  return {
    localId,
    firstFactorVerified: true,
    requiresMfa: true,
  };
}

function getTokenContext(request) {
  const token = readRememberedBrowserToken(
    request.headers.cookie,
  );
  const tokenHash = hashRememberedBrowserToken(
    token,
    getSecuritySecret(),
  );

  return {
    token,
    tokenHash,
  };
}

function serializeTrustedDevice({
  installationId,
  installation,
  expiresAt,
}) {
  return {
    installationId,
    ...sanitizeDevice(installation),
    trusted: true,
    isCurrent: true,
    recognized: true,
    reported: false,
    firstSeenAt: installation.firstSeenAt || null,
    lastSeenAt: installation.lastSeenAt || null,
    trustedAt: new Date().toISOString(),
    rememberedSignInEnabled: true,
    rememberedCredentialCount: 1,
    rememberedCredentialExpiresAt:
      expiresAt.toDate().toISOString(),
  };
}

async function createTrustedDeviceAlertSafely({
  uid,
  context,
  language,
}) {
  try {
    await createSecurityAlert({
      uid,
      type: SECURITY_ALERT_TYPES.TRUSTED_DEVICE_ADDED,
      sourceEventId:
        `remembered-browser:added:${crypto.randomUUID()}`,
      sessionId: context.sessionId,
      installationId: context.installationId,
      device: context.device,
      metadata: {
        targetInstallationId: context.installationId,
        scope: "current",
        trustMethod: "browser_token",
      },
      language: normalizeLanguage(language),
    });
  } catch (error) {
    logger.warn(
      "Remembered-browser alert could not be recorded.",
      {
        uid,
        errorCode: String(
          error?.code || "unknown",
        ).slice(0, 100),
      },
    );
  }
}

async function prepareBrowserDocumentForRegistration(
  request,
) {
  let context = getTokenContext(request);

  if (context.tokenHash) {
    const snapshot = await browserSessionRef(
      context.tokenHash,
    ).get();

    if (snapshot.exists) {
      return context;
    }
  }

  const token = createRememberedBrowserToken();

  return {
    token,
    tokenHash: hashRememberedBrowserToken(
      token,
      getSecuritySecret(),
    ),
  };
}

async function handleRegisterOrRefresh({
  request,
  response,
  body,
  refreshOnly,
}) {
  const { decoded, user } = await requireAuthenticatedUser(
    request,
  );
  const uid = user.uid;
  const requestedSessionId = normalizeSessionId(
    body.currentSessionId,
  );
  const installationId = normalizeInstallationId(
    body.installationId,
  );
  const claimedSessionId = normalizeSessionId(
    decoded.vibelinkSessionId,
  );

  if (
    claimedSessionId &&
    requestedSessionId &&
    claimedSessionId !== requestedSessionId
  ) {
    throw httpError(
      403,
      "SESSION_CLAIM_MISMATCH",
      "The requested login session is not the authenticated session.",
    );
  }

  const sessionId =
    claimedSessionId || requestedSessionId;

  const currentContext = await loadCurrentSessionContext({
    uid,
    sessionId,
    installationId,
    allowInstallationBinding: true,
  });
  const installationRef = securityAlertInstallationsRef(
    uid,
  ).doc(installationId);
  const installationSnapshot = await installationRef.get();
  const installation = installationSnapshot.data() || {};

  if (installation.reported) {
    throw httpError(
      403,
      "REPORTED_DEVICE",
      "A reported device cannot be remembered.",
    );
  }

  let tokenContext;

  if (refreshOnly) {
    tokenContext = getTokenContext(request);

    if (!tokenContext.tokenHash) {
      sendJson(response, 200, {
        remembered: false,
        refreshed: false,
      });
      return;
    }
  } else {
    tokenContext =
      await prepareBrowserDocumentForRegistration(
        request,
      );
  }

  const expiresAt = Timestamp.fromMillis(
    Date.now() + REMEMBERED_BROWSER_TTL_MS,
  );
  const networkHash = getNetworkHash(request);
  const ref = browserSessionRef(
    tokenContext.tokenHash,
  );

  const outcome = await getFirestore().runTransaction(
    async (transaction) => {
      const [browserSnapshot, latestInstallation] =
        await Promise.all([
          transaction.get(ref),
          transaction.get(installationRef),
        ]);
      const browser = browserSnapshot.data() || {};
      const currentInstallation =
        latestInstallation.data() || {};
      const accounts = {
        ...(browser.accounts || {}),
      };
      const existing = accounts[uid] || {};

      if (currentInstallation.reported) {
        throw httpError(
          403,
          "REPORTED_DEVICE",
          "A reported device cannot be remembered.",
        );
      }

      if (
        refreshOnly &&
        (
          !browserSnapshot.exists ||
          !isRememberedBrowserAccountUsable(existing) ||
          existing.installationId !== installationId
        )
      ) {
        return {
          remembered: false,
          refreshed: false,
        };
      }

      const accountUids = Array.from(new Set([
        ...(Array.isArray(browser.accountUids)
          ? browser.accountUids
          : []),
        uid,
      ])).slice(0, MAX_ACCOUNTS_PER_BROWSER);

      if (!accountUids.includes(uid)) {
        throw httpError(
          409,
          "BROWSER_ACCOUNT_LIMIT_REACHED",
          "This browser has too many remembered accounts.",
        );
      }

      const alreadyRegistered =
        isRememberedBrowserAccountUsable(existing) &&
        existing.installationId === installationId;

      const {
        revokedAt: _revokedAt,
        revokedReason: _revokedReason,
        ...activeAccount
      } = existing;

      accounts[uid] = {
        ...activeAccount,
        revokedAt: FieldValue.delete(),
        revokedReason: FieldValue.delete(),
        installationId,
        status: "active",
        networkHash,
        networkHashVersion: 2,
        registeredAt:
          existing.registeredAt ||
          FieldValue.serverTimestamp(),
        lastMfaConfirmedAt:
          FieldValue.serverTimestamp(),
        lastUsedAt:
          FieldValue.serverTimestamp(),
        expiresAt,
        updatedAt: FieldValue.serverTimestamp(),
      };

      const latestExpiry = Math.max(
        expiresAt.toMillis(),
        ...Object.values(accounts).map((account) =>
          timestampToMillis(account?.expiresAt),
        ),
      );

      transaction.set(ref, {
        schemaVersion: 1,
        accountUids,
        accounts,
        expiresAt: Timestamp.fromMillis(latestExpiry),
        createdAt:
          browser.createdAt ||
          FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      transaction.set(installationRef, {
        installationId,
        ...sanitizeDevice(currentContext.session),
        recognized: true,
        recognizedAt: FieldValue.serverTimestamp(),
        trusted: true,
        trustedAt: FieldValue.serverTimestamp(),
        trustedBySessionId: sessionId,
        trustMethod: "browser_token",
        trustSchemaVersion: 3,
        rememberedSignInEnabled: true,
        rememberedCredentialCount: 1,
        rememberedCredentialExpiresAt: expiresAt,
        rememberedCredentialUpdatedAt:
          FieldValue.serverTimestamp(),
        lastSeenAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      transaction.set(securityAlertUserRef(uid), {
        trustedDevicesRevision:
          FieldValue.increment(1),
        trustedDevicesUpdatedAt:
          FieldValue.serverTimestamp(),
      }, { merge: true });

      return {
        remembered: true,
        refreshed: refreshOnly,
        alreadyRegistered,
      };
    },
  );

  if (!outcome.remembered) {
    sendJson(response, 200, outcome);
    return;
  }

  response.set(
    "Set-Cookie",
    buildRememberedBrowserCookie(
      tokenContext.token,
      REMEMBERED_BROWSER_TTL_MS,
    ),
  );

  if (!refreshOnly && !outcome.alreadyRegistered) {
    await createTrustedDeviceAlertSafely({
      uid,
      context: currentContext,
      language: body.language,
    });
  }

  logger.info(
    "Remembered-browser registration completed.",
    {
      action: refreshOnly ? "refresh" : "register",
      remembered: true,
      alreadyRegistered: outcome.alreadyRegistered,
    },
  );

  sendJson(response, 200, {
    success: true,
    remembered: true,
    refreshed: refreshOnly,
    alreadyRegistered: outcome.alreadyRegistered,
    expiresAt: expiresAt.toDate().toISOString(),
    device: serializeTrustedDevice({
      installationId,
      installation: {
        ...installation,
        ...currentContext.session,
      },
      expiresAt,
    }),
  });
}

async function handleRememberedBrowserSignIn({
  request,
  response,
  body,
}) {
  const email = normalizeEmail(body.email);
  const password = String(body.password || "");
  const installationId = normalizeInstallationId(
    body.installationId,
  );

  if (!email || !password || !installationId) {
    throw httpError(
      400,
      "INVALID_LOGIN_REQUEST",
      "A valid email, password, and installation are required.",
    );
  }

  const tokenContext = getTokenContext(request);

  if (!tokenContext.tokenHash) {
    sendRememberedSignInFallback(
      response,
      "not_remembered",
    );
    return;
  }

  const ref = browserSessionRef(
    tokenContext.tokenHash,
  );
  const initialSnapshot = await ref.get();

  if (!initialSnapshot.exists) {
    sendRememberedSignInFallback(
      response,
      "not_remembered",
    );
    return;
  }

  const networkHash = getNetworkHash(request);
  await enforceRateLimit({
    networkHash,
    email,
  });

  const passwordResult =
    await verifyPasswordWithIdentityPlatform({
      email,
      password,
    });

  if (
    !passwordResult.firstFactorVerified ||
    !passwordResult.requiresMfa ||
    !passwordResult.localId
  ) {
    sendRememberedSignInFallback(
      response,
      "mfa_not_enrolled",
    );
    return;
  }

  const uid = passwordResult.localId;
  const browser = initialSnapshot.data() || {};
  const account = browser.accounts?.[uid] || {};
  const accountExpiresAt = timestampToMillis(
    account.expiresAt,
  );
  const accountPresent = Object.prototype.hasOwnProperty.call(
    browser.accounts || {},
    uid,
  );
  const accountUsable =
    isRememberedBrowserAccountUsable(account);
  const installationMatches =
    account.installationId === installationId;

  if (
    !accountUsable ||
    !installationMatches
  ) {
    logger.info(
      "Remembered-browser trust lookup failed.",
      {
        action: "sign_in",
        accountPresent,
        accountStatus: String(
          account.status || "missing",
        ).slice(0, 40),
        accountRevoked: Boolean(account.revokedAt),
        accountExpired:
          accountExpiresAt > 0 &&
          accountExpiresAt <= Date.now(),
        accountHasExpiry: accountExpiresAt > 0,
        installationMatches,
      },
    );

    sendRememberedSignInFallback(
      response,
      "trust_unavailable",
    );
    return;
  }

  const user = await getAuth().getUser(uid);
  const factors = Array.isArray(
    user.multiFactor?.enrolledFactors,
  )
    ? user.multiFactor.enrolledFactors
    : [];

  if (
    !factors.length ||
    normalizeEmail(user.email) !== email
  ) {
    sendRememberedSignInFallback(
      response,
      "account_changed",
    );
    return;
  }

  const installationRef = securityAlertInstallationsRef(
    uid,
  ).doc(installationId);
  const installationSnapshot = await installationRef.get();
  const installation = installationSnapshot.data() || {};

  if (
    !installationSnapshot.exists ||
    installation.reported ||
    !installation.trusted ||
    !installation.rememberedSignInEnabled
  ) {
    sendRememberedSignInFallback(
      response,
      "security_check_required",
      { requiresMfa: true },
    );
    return;
  }

  const legacyNetworkHash = getLegacyNetworkHash(
    request,
  );
  const networkMatches =
    !account.networkHash ||
    account.networkHash === networkHash ||
    (
      Number(account.networkHashVersion || 0) < 2 &&
      account.networkHash === legacyNetworkHash
    );
  const networkChanged = !networkMatches;

  if (networkChanged) {
    sendRememberedSignInFallback(
      response,
      "network_changed",
      { requiresMfa: true },
    );
    return;
  }

  await getFirestore().runTransaction(
    async (transaction) => {
      const [latestBrowser, latestInstallation] =
        await Promise.all([
          transaction.get(ref),
          transaction.get(installationRef),
        ]);
      const browserData = latestBrowser.data() || {};
      const accounts = {
        ...(browserData.accounts || {}),
      };
      const latestAccount = accounts[uid] || {};
      const installationData =
        latestInstallation.data() || {};

      if (
        !isRememberedBrowserAccountUsable(
          latestAccount,
        ) ||
        latestAccount.installationId !==
          installationId ||
        installationData.reported ||
        !installationData.trusted ||
        !installationData.rememberedSignInEnabled
      ) {
        throw httpError(
          409,
          "TRUST_CHANGED",
          "The remembered browser state changed.",
        );
      }

      accounts[uid] = {
        ...latestAccount,
        networkHash,
        networkHashVersion: 2,
        previousNetworkChanged: networkChanged,
        lastUsedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };

      transaction.set(ref, {
        accounts,
        lastUsedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      transaction.set(installationRef, {
        lastSeenAt: FieldValue.serverTimestamp(),
        rememberedCredentialUpdatedAt:
          FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    },
  );

  const customToken = await getAuth().createCustomToken(
    uid,
    {
      remembered_device: true,
      remembered_browser: true,
      installation_id: installationId,
    },
  );

  logger.info(
    "Remembered-browser sign-in completed.",
    {
      action: "sign_in",
      remembered: true,
      networkChanged: false,
    },
  );

  sendJson(response, 200, {
    remembered: true,
    customToken,
    signInMethod: "password_remembered_browser",
    networkChanged,
    expiresAt:
      new Date(
        timestampToMillis(account.expiresAt),
      ).toISOString(),
  });
}

const rememberedDeviceGateway = onRequest(
  requestOptions,
  async (request, response) => {
    try {
      if (request.method !== "POST") {
        response.set("Allow", "POST");
        sendJson(response, 405, {
          error: "METHOD_NOT_ALLOWED",
        });
        return;
      }

      requireAllowedOrigin(request);
      const body = readRequestBody(request);
      const action = String(body.action || "").trim();

      if (action === "sign_in") {
        await requireAppCheck(request);
        await handleRememberedBrowserSignIn({
          request,
          response,
          body,
        });
        return;
      }

      if (
        action === "register" ||
        action === "refresh"
      ) {
        await handleRegisterOrRefresh({
          request,
          response,
          body,
          refreshOnly: action === "refresh",
        });
        return;
      }

      throw httpError(
        400,
        "UNKNOWN_ACTION",
        "The remembered browser action is invalid.",
      );
    } catch (error) {
      const status = Number(error?.status || 500);
      const publicCode = String(
        error?.publicCode || "INTERNAL_ERROR",
      );

      const logContext = {
        action: String(
          request.body?.action || "unknown",
        ).slice(0, 40),
        status,
        errorCode: String(
          error?.code || publicCode,
        ).slice(0, 100),
      };

      if (status >= 500) {
        logger.error(
          "Remembered-browser request failed.",
          logContext,
        );
      } else {
        logger.warn(
          "Remembered-browser request rejected.",
          logContext,
        );
      }

      sendJson(response, status, {
        error: publicCode,
      });
    }
  },
);

async function listBrowserSessionsForUid(uid) {
  const snapshot = await getFirestore()
    .collection(BROWSER_SESSIONS_COLLECTION)
    .where("accountUids", "array-contains", uid)
    .limit(MAX_BROWSER_SESSIONS_PER_ACCOUNT)
    .get();

  return snapshot.docs;
}

async function revokeRememberedBrowsersForInstallation({
  uid,
  installationId,
  reason = "trust_removed",
}) {
  const normalizedInstallationId =
    normalizeInstallationId(installationId);

  if (!uid || !normalizedInstallationId) {
    return 0;
  }

  const documents = await listBrowserSessionsForUid(uid);
  const db = getFirestore();
  let revokedCount = 0;

  for (const document of documents) {
    const data = document.data() || {};
    const accounts = {
      ...(data.accounts || {}),
    };
    const account = accounts[uid] || {};

    if (
      account.installationId !==
        normalizedInstallationId ||
      account.status !== "active"
    ) {
      continue;
    }

    accounts[uid] = {
      ...account,
      status: "revoked",
      revokedReason: String(reason || "revoked")
        .slice(0, 80),
      revokedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    await db.collection(BROWSER_SESSIONS_COLLECTION)
      .doc(document.id)
      .set({
        accounts,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    revokedCount += 1;
  }

  return revokedCount;
}

async function revokeAllRememberedBrowsersForUser(
  uid,
  reason = "all_trust_removed",
) {
  if (!uid) {
    return 0;
  }

  const documents = await listBrowserSessionsForUid(uid);
  const db = getFirestore();
  let revokedCount = 0;

  for (const document of documents) {
    const data = document.data() || {};
    const accounts = {
      ...(data.accounts || {}),
    };
    const account = accounts[uid] || {};

    if (account.status !== "active") {
      continue;
    }

    accounts[uid] = {
      ...account,
      status: "revoked",
      revokedReason: String(reason || "revoked")
        .slice(0, 80),
      revokedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    await db.collection(BROWSER_SESSIONS_COLLECTION)
      .doc(document.id)
      .set({
        accounts,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    revokedCount += 1;
  }

  return revokedCount;
}

const cleanupExpiredRememberedBrowsers = onSchedule(
  {
    schedule: "every day 04:15",
    timeZone: "Europe/Bucharest",
    region: REGION,
    timeoutSeconds: 120,
    memory: "256MiB",
  },
  async () => {
    const now = Timestamp.now();
    let deletedBrowserSessions = 0;
    let deletedRateLimits = 0;

    for (let pass = 0; pass < 10; pass += 1) {
      const snapshot = await getFirestore()
        .collection(BROWSER_SESSIONS_COLLECTION)
        .where("expiresAt", "<=", now)
        .limit(CLEANUP_BATCH_SIZE)
        .get();

      if (snapshot.empty) {
        break;
      }

      const batch = getFirestore().batch();
      snapshot.docs.forEach((entry) =>
        batch.delete(entry.ref),
      );
      await batch.commit();
      deletedBrowserSessions += snapshot.size;

      if (snapshot.size < CLEANUP_BATCH_SIZE) {
        break;
      }
    }

    for (let pass = 0; pass < 10; pass += 1) {
      const snapshot = await getFirestore()
        .collection(RATE_LIMITS_COLLECTION)
        .where("deleteAfter", "<=", now)
        .limit(CLEANUP_BATCH_SIZE)
        .get();

      if (snapshot.empty) {
        break;
      }

      const batch = getFirestore().batch();
      snapshot.docs.forEach((entry) =>
        batch.delete(entry.ref),
      );
      await batch.commit();
      deletedRateLimits += snapshot.size;

      if (snapshot.size < CLEANUP_BATCH_SIZE) {
        break;
      }
    }

    logger.info("Remembered-browser records cleaned.", {
      deletedBrowserSessions,
      deletedRateLimits,
    });
  },
);

module.exports = {
  cleanupExpiredRememberedBrowsers,
  rememberedDeviceGateway,
  revokeAllRememberedBrowsersForUser,
  revokeRememberedBrowsersForInstallation,
};
