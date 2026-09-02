import {
  app,
  auth,
  db,
} from "./login/firebase-config.js";

import {
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

import {
  getFunctions,
  httpsCallable,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";

import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-messaging.js";

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

const SECURITY_ALERT_REGION = "us-central1";
const SECURITY_INSTALLATION_STORAGE_KEY = "vibelink_security_installation_id";
const SECURITY_SESSION_SYNC_STORAGE_KEY = "vibelink_security_session_sync";
const LOGIN_ACTIVITY_STORAGE_KEY = "vibelink_login_activity_session";
const LOGIN_ACTIVITY_PRELOAD_STORAGE_KEY =
  "vibelink_login_activity_preload";
const SECURITY_ALERT_OVERVIEW_PRELOAD_STORAGE_KEY =
  "vibelink_security_alert_overview_preload";
const SECURITY_CHECKUP_PRELOAD_STORAGE_KEY =
  "vibelink_security_checkup_preload";
const TRUSTED_DEVICES_PRELOAD_STORAGE_KEY =
  "vibelink_trusted_devices_preload";
const TWO_STEP_VERIFICATION_PRELOAD_STORAGE_KEY =
  "vibelink_two_step_verification_preload";
const RECOVERY_METHODS_PRELOAD_STORAGE_KEY =
  "vibelink_recovery_methods_preload";
const RECOVERY_CONTACTS_PRELOAD_STORAGE_KEY =
  "vibelink_recovery_contacts_preload";
const PENDING_SECURITY_ACTIONS_KEY = "vibelink_pending_security_actions";
const SECURITY_PUSH_STORAGE_KEY = "vibelink_security_push_endpoint";
const SECURITY_SESSION_SYNC_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const SECURITY_SESSION_HEARTBEAT_MS = 15 * 1000;
const PENDING_SECURITY_ACTION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const SECURITY_PRELOAD_MAX_AGE_MS = 5 * 60 * 1000;
const SECURITY_PUSH_CONFIRMATION_MAX_AGE_MS = 12 * 60 * 60 * 1000;

const functions = getFunctions(app, SECURITY_ALERT_REGION);

const ensureLoginActivitySession = httpsCallable(
  functions,
  "ensureLoginActivitySession",
);

const closeLoginActivitySession = httpsCallable(
  functions,
  "closeLoginActivitySession",
);

const recordSecurityLoginSession = httpsCallable(
  functions,
  "recordSecurityLoginSession",
);

const recordSecurityAction = httpsCallable(
  functions,
  "recordSecurityAction",
);

const getSecurityAlertOverview = httpsCallable(
  functions,
  "getSecurityAlertOverview",
);

const getSecurityCheckupRuntime = httpsCallable(
  functions,
  "getSecurityCheckup",
);

const getTrustedDevicesRuntime = httpsCallable(
  functions,
  "getTrustedDevices",
);

const getTwoStepVerificationOverviewRuntime = httpsCallable(
  functions,
  "getTwoStepVerificationOverview",
);

const getRecoveryMethodsOverviewRuntime = httpsCallable(
  functions,
  "getRecoveryMethodsOverview",
);

const getRecoveryContactsOverviewRuntime = httpsCallable(
  functions,
  "getRecoveryContactsOverview",
);

const getSecurityPushConfigurationRuntime = httpsCallable(
  functions,
  "getSecurityPushConfiguration",
);

const registerSecurityPushEndpointRuntime = httpsCallable(
  functions,
  "registerSecurityPushEndpoint",
);

let authUnsubscribe = null;
let foregroundMessageUnsubscribe = null;
let activeSyncPromise = null;
let activeSyncUid = "";
let heartbeatTimer = null;
let heartbeatUid = "";
let sessionStatusUnsubscribe = null;
let watchedSessionUid = "";
let watchedSessionId = "";
let securitySessionReplacementInProgress = false;
let loginActivityPreloadPromise = null;
let loginActivityPreloadUid = "";
let loginActivityPreloadSessionId = "";
let securityOverviewPreloadPromise = null;
let securityOverviewPreloadUid = "";
let securityCheckupPreloadPromise = null;
let securityCheckupPreloadUid = "";
let trustedDevicesPreloadPromise = null;
let trustedDevicesPreloadUid = "";
let twoStepVerificationPreloadPromise = null;
let twoStepVerificationPreloadUid = "";
let recoveryMethodsPreloadPromise = null;
let recoveryMethodsPreloadUid = "";
let recoveryContactsPreloadPromise = null;
let recoveryContactsPreloadUid = "";
let pushPermissionListenerBound = false;
let activePushRefreshPromise = null;
let cachedPushConfiguration = null;
let pushWorkerRegistrationPromise = null;

export function setSecuritySessionReplacementInProgress(isInProgress) {
  securitySessionReplacementInProgress = Boolean(isInProgress);
}

function createInstallationId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  const randomBytes = new Uint8Array(24);
  globalThis.crypto?.getRandomValues?.(randomBytes);

  const encoded = Array.from(randomBytes)
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");

  return encoded || `${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export function getSecurityInstallationId() {
  const storedInstallationId = readSecurityInstallationId();

  if (storedInstallationId) {
    return storedInstallationId;
  }

  try {
    const installationId = createInstallationId();
    window.localStorage.setItem(
      SECURITY_INSTALLATION_STORAGE_KEY,
      installationId,
    );

    return installationId;
  } catch (error) {
    console.warn("Security installation storage is unavailable.", error);
    return createInstallationId();
  }
}

function readStoredSecurityPushEndpoint() {
  try {
    const value = JSON.parse(
      window.localStorage.getItem(SECURITY_PUSH_STORAGE_KEY) || "null",
    );

    return value && typeof value === "object" ? value : null;
  } catch (error) {
    console.warn("Security push endpoint storage could not be read.", error);
    return null;
  }
}

export function readSecurityInstallationId() {
  try {
    const stored = String(
      window.localStorage.getItem(SECURITY_INSTALLATION_STORAGE_KEY) || "",
    ).trim();

    return /^[A-Za-z0-9_-]{20,100}$/.test(stored) ? stored : "";
  } catch (error) {
    console.warn("Security installation storage is unavailable.", error);
    return "";
  }
}

function storeSecurityPushEndpoint(value) {
  try {
    if (!value) {
      window.localStorage.removeItem(SECURITY_PUSH_STORAGE_KEY);
      return;
    }

    window.localStorage.setItem(
      SECURITY_PUSH_STORAGE_KEY,
      JSON.stringify(value),
    );
  } catch (error) {
    console.warn("Security push endpoint storage could not be updated.", error);
  }
}

function getRuntimePushDeviceSnapshot() {
  const userAgent = navigator.userAgent || "";
  const isMobile = /Mobi|Android|iPhone|iPod/i.test(userAgent);
  const isTablet = /iPad|Tablet/i.test(userAgent);

  return {
    browser: navigator.userAgentData?.brands?.[0]?.brand || "Web browser",
    browserVersion: navigator.userAgentData?.brands?.[0]?.version || "",
    operatingSystem: navigator.userAgentData?.platform ||
      navigator.platform ||
      "Web",
    operatingSystemVersion: "",
    deviceType: isTablet ? "tablet" : isMobile ? "mobile" : "desktop",
  };
}

function getRuntimePushServiceWorkerLocation(configuredPath) {
  const isLocalDevelopmentHost = [
    "localhost",
    "127.0.0.1",
    "::1",
  ].includes(window.location.hostname);
  const frontendPathMatch = window.location.pathname.match(
    /^(.*\/frontend\/)/,
  );

  if (isLocalDevelopmentHost && frontendPathMatch) {
    return {
      path: `${frontendPathMatch[1]}firebase-messaging-sw.js`,
      scope: frontendPathMatch[1],
    };
  }

  return {
    path: configuredPath || "/firebase-messaging-sw.js",
    scope: "/",
  };
}

function cacheSecurityPushConfiguration(configuration) {
  if (
    !configuration?.configured ||
    !configuration?.vapidKey
  ) {
    return null;
  }

  cachedPushConfiguration = {
    configured: true,
    vapidKey: String(configuration.vapidKey),
    serviceWorkerPath: String(
      configuration.serviceWorkerPath || "/firebase-messaging-sw.js",
    ),
  };
  return cachedPushConfiguration;
}

function prepareSecurityPushRuntime(configuration) {
  const usableConfiguration = cacheSecurityPushConfiguration(configuration) ||
    cachedPushConfiguration;

  if (
    !usableConfiguration ||
    !window.isSecureContext ||
    !("serviceWorker" in navigator)
  ) {
    return Promise.resolve(null);
  }

  if (!pushWorkerRegistrationPromise) {
    const workerLocation = getRuntimePushServiceWorkerLocation(
      usableConfiguration.serviceWorkerPath,
    );

    pushWorkerRegistrationPromise = navigator.serviceWorker.register(
      workerLocation.path,
      {
        scope: workerLocation.scope,
        updateViaCache: "none",
      },
    ).then(async (registration) => {
      await navigator.serviceWorker.ready;
      return registration;
    }).catch((error) => {
      pushWorkerRegistrationPromise = null;
      throw error;
    });
  }

  return pushWorkerRegistrationPromise;
}

export async function ensureSecurityPushEndpoint(
  user = auth.currentUser,
  options = {},
) {
  if (
    !user?.uid ||
    activePushRefreshPromise ||
    !window.isSecureContext ||
    typeof Notification === "undefined" ||
    Notification.permission !== "granted" ||
    !("serviceWorker" in navigator) ||
    !(await isSupported())
  ) {
    return activePushRefreshPromise;
  }

  const storedEndpoint = readStoredSecurityPushEndpoint();
  const hasReusableLocalPushPreference =
    storedEndpoint?.uid === user.uid &&
    (
      Boolean(storedEndpoint.endpointId) ||
      storedEndpoint.enabled === true
    );

  if (
    options.force !== true &&
    !hasReusableLocalPushPreference
  ) {
    return null;
  }

  const confirmedAt = Number(storedEndpoint?.confirmedAt || 0);

  if (
    options.force !== true &&
    Number.isFinite(confirmedAt) &&
    Date.now() - confirmedAt >= 0 &&
    Date.now() - confirmedAt < SECURITY_PUSH_CONFIRMATION_MAX_AGE_MS
  ) {
    return storedEndpoint;
  }

  activePushRefreshPromise = (async () => {
    let configuration = cacheSecurityPushConfiguration(options.configuration) ||
      cachedPushConfiguration;

    if (!configuration) {
      const configurationResponse = await getSecurityPushConfigurationRuntime();
      configuration = cacheSecurityPushConfiguration(
        configurationResponse.data || {},
      );
    }

    if (!configuration?.configured || !configuration?.vapidKey) {
      throw new Error("push-unavailable");
    }

    const registration = await prepareSecurityPushRuntime(configuration);
    const messaging = getMessaging(app);
    let registrationToken = "";

    try {
      registrationToken = await getToken(messaging, {
        vapidKey: configuration.vapidKey,
        serviceWorkerRegistration: registration,
      });
    } catch (firstError) {
      await deleteToken(messaging).catch(() => false);
      await registration.pushManager
        .getSubscription()
        .then((subscription) => subscription?.unsubscribe())
        .catch(() => false);
      registrationToken = await getToken(messaging, {
        vapidKey: configuration.vapidKey,
        serviceWorkerRegistration: registration,
      });
    }

    if (!registrationToken) {
      throw new Error("push-unavailable");
    }

    const installationId = getSecurityInstallationId();
    const response = await registerSecurityPushEndpointRuntime({
      registrationToken,
      installationId,
      previousEndpointId:
        storedEndpoint?.uid === user.uid
          ? storedEndpoint.endpointId
          : "",
      language:
        document.documentElement.lang || navigator.language || "en",
      device: getRuntimePushDeviceSnapshot(),
    });
    const detail = {
      active: true,
      enabled: true,
      endpointId: String(response.data?.endpointId || ""),
      uid: user.uid,
      installationId,
      confirmedAt: Date.now(),
      preferences: response.data?.preferences || null,
    };

    storeSecurityPushEndpoint(detail);
    window.dispatchEvent(new CustomEvent(
      "vibelink:security-push-endpoint-changed",
      { detail },
    ));
    return detail;
  })().finally(() => {
    activePushRefreshPromise = null;
  });

  return activePushRefreshPromise;
}

function handleNotificationPermissionGranted() {
  void ensureSecurityPushEndpoint(auth.currentUser, { force: true })
    .catch((error) => {
      console.warn("Security push could not be activated after permission.", error);
    });
}

function readStoredLoginSession(uid) {
  try {
    const stored = JSON.parse(
      window.localStorage.getItem(LOGIN_ACTIVITY_STORAGE_KEY) || "null",
    );

    if (
      stored?.uid === uid &&
      typeof stored.sessionId === "string"
    ) {
      return stored.sessionId;
    }
  } catch (error) {
    console.warn("Stored login session could not be read.", error);
  }

  return "";
}

function storeLoginSession(uid, sessionId) {
  try {
    window.localStorage.setItem(
      LOGIN_ACTIVITY_STORAGE_KEY,
      JSON.stringify({
        uid,
        sessionId,
      }),
    );
  } catch (error) {
    console.warn("Login session could not be stored.", error);
  }
}

export function getStoredSecuritySessionContext(
  user = auth.currentUser,
) {
  return {
    sessionId: user?.uid ? readStoredLoginSession(user.uid) : "",
    installationId: readSecurityInstallationId(),
  };
}

function clearStoredLoginSession() {
  try {
    window.localStorage.removeItem(LOGIN_ACTIVITY_STORAGE_KEY);
  } catch (error) {
    console.warn("Login session could not be cleared.", error);
  }
}

function readSessionSync(uid, sessionId) {
  try {
    const value = JSON.parse(
      window.localStorage.getItem(SECURITY_SESSION_SYNC_STORAGE_KEY) || "null",
    );
    const syncedAt = Number(value?.syncedAt || 0);

    return Boolean(
      value?.uid === uid &&
      value?.sessionId === sessionId &&
      Number.isFinite(syncedAt) &&
      Date.now() - syncedAt < SECURITY_SESSION_SYNC_MAX_AGE_MS
    );
  } catch (error) {
    console.warn("Security session sync state could not be read.", error);
    return false;
  }
}

function storeSessionSync(uid, sessionId) {
  try {
    window.localStorage.setItem(
      SECURITY_SESSION_SYNC_STORAGE_KEY,
      JSON.stringify({
        uid,
        sessionId,
        syncedAt: Date.now(),
      }),
    );
  } catch (error) {
    console.warn("Security session sync state could not be stored.", error);
  }
}

export function clearSecuritySessionSync() {
  try {
    window.localStorage.removeItem(SECURITY_SESSION_SYNC_STORAGE_KEY);
  } catch (error) {
    console.warn("Security session sync state could not be cleared.", error);
  }
}

export async function closeCurrentSecuritySession(user = auth.currentUser) {
  if (!user?.uid) {
    throw new Error("CURRENT_SECURITY_SESSION_USER_MISSING");
  }

  const sessionId = readStoredLoginSession(user.uid);
  const installationId = readSecurityInstallationId();

  if (!sessionId || !installationId) {
    throw new Error("CURRENT_SECURITY_SESSION_CONTEXT_MISSING");
  }

  stopSecuritySessionWatch();
  stopSecuritySessionHeartbeat();

  try {
    const response = await closeLoginActivitySession({
      sessionId,
      installationId,
    });
    const closedSessionId = String(response.data?.sessionId || "");

    if (closedSessionId !== sessionId) {
      throw new Error("CURRENT_SECURITY_SESSION_CONFIRMATION_MISMATCH");
    }

    stopSecuritySessionWatch();
    stopSecuritySessionHeartbeat();
    clearSecuritySessionSync();
    clearStoredLoginSession();
    clearSecurityPreloadCaches();

    return {
      closed: true,
      sessionId,
      installationId,
      alreadyClosed: Boolean(response.data?.alreadyClosed),
    };
  } catch (error) {
    if (auth.currentUser?.uid === user.uid) {
      startSecuritySessionHeartbeat(user);
      startSecuritySessionWatch(user, sessionId);
    }

    throw error;
  }
}

function readSecurityPreload(storageKey, uid, options = {}) {
  try {
    const cached = JSON.parse(
      window.sessionStorage.getItem(storageKey) || "null",
    );
    const cachedAt = Number(cached?.cachedAt || 0);
    const allowStale = Boolean(options.allowStale);

    if (
      cached?.uid !== uid ||
      !Number.isFinite(cachedAt) ||
      (!allowStale && Date.now() - cachedAt > SECURITY_PRELOAD_MAX_AGE_MS)
    ) {
      return null;
    }

    return cached.data || null;
  } catch (error) {
    console.warn("Security preload cache could not be read.", error);
    return null;
  }
}

function storeSecurityPreload(storageKey, uid, data) {
  try {
    window.sessionStorage.setItem(
      storageKey,
      JSON.stringify({
        uid,
        cachedAt: Date.now(),
        data,
      }),
    );
  } catch (error) {
    console.warn("Security preload cache could not be stored.", error);
  }
}

function serializePreloadedSession(documentSnapshot) {
  const data = documentSnapshot.data() || {};
  const serializeTimestamp = (value) => {
    if (!value) {
      return null;
    }

    if (typeof value.toDate === "function") {
      return value.toDate().toISOString();
    }

    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  };

  return {
    sessionId: documentSnapshot.id,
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
    installationId: String(data.installationId || ""),
    signedInAt: serializeTimestamp(data.signedInAt),
    lastSeenAt: serializeTimestamp(data.lastSeenAt),
    revokedAt: serializeTimestamp(data.revokedAt),
  };
}

export function readPreloadedLoginActivity(uid) {
  return readSecurityPreload(LOGIN_ACTIVITY_PRELOAD_STORAGE_KEY, uid);
}

export function updatePreloadedLoginActivity(uid, data) {
  if (uid && data) {
    storeSecurityPreload(LOGIN_ACTIVITY_PRELOAD_STORAGE_KEY, uid, data);
  }
}

export async function preloadLoginActivity(
  user = auth.currentUser,
  currentSessionId = "",
  options = {},
) {
  if (!user?.uid || !currentSessionId) {
    return null;
  }

  if (!options.force) {
    const cached = readPreloadedLoginActivity(user.uid);

    if (cached?.currentSessionId === currentSessionId) {
      return cached;
    }
  }

  if (
    loginActivityPreloadPromise &&
    loginActivityPreloadUid === user.uid &&
    loginActivityPreloadSessionId === currentSessionId
  ) {
    return loginActivityPreloadPromise;
  }

  const requestUid = user.uid;
  const requestSessionId = currentSessionId;
  const requestPromise = getDocs(
    query(
      collection(
        db,
        "user_login_activity",
        requestUid,
        "login_session_entries",
      ),
      orderBy("signedInAt", "desc"),
      limit(30),
    ),
  )
    .then(async (snapshot) => {
      const snapshots = [...snapshot.docs];

      if (!snapshots.some((entry) => entry.id === requestSessionId)) {
        const currentSnapshot = await getDoc(
          doc(
            db,
            "user_login_activity",
            requestUid,
            "login_session_entries",
            requestSessionId,
          ),
        );

        if (currentSnapshot.exists()) {
          snapshots.push(currentSnapshot);
        }
      }

      const data = {
        currentSessionId: requestSessionId,
        sessions: snapshots
          .map(serializePreloadedSession)
          .filter((session) => session.status !== "revoked"),
      };

      if (readStoredLoginSession(requestUid) === requestSessionId) {
        updatePreloadedLoginActivity(requestUid, data);
      }

      return data;
    })
    .finally(() => {
      if (loginActivityPreloadPromise === requestPromise) {
        loginActivityPreloadPromise = null;
        loginActivityPreloadUid = "";
        loginActivityPreloadSessionId = "";
      }
    });

  loginActivityPreloadUid = requestUid;
  loginActivityPreloadSessionId = requestSessionId;
  loginActivityPreloadPromise = requestPromise;

  return requestPromise;
}

export function readPreloadedSecurityAlertOverview(uid, options = {}) {
  return readSecurityPreload(
    SECURITY_ALERT_OVERVIEW_PRELOAD_STORAGE_KEY,
    uid,
    options,
  );
}

export function updatePreloadedSecurityAlertOverview(uid, data) {
  if (uid && data) {
    storeSecurityPreload(
      SECURITY_ALERT_OVERVIEW_PRELOAD_STORAGE_KEY,
      uid,
      data,
    );

    if (data.pushConfiguration) {
      void prepareSecurityPushRuntime(data.pushConfiguration).catch((error) => {
        console.warn("Security push runtime could not be prepared.", error);
      });
    }
  }
}

export async function preloadSecurityAlertOverview(
  user = auth.currentUser,
  options = {},
) {
  if (!user?.uid) {
    return null;
  }

  if (!options.force) {
    const cached = readPreloadedSecurityAlertOverview(user.uid);

    if (cached) {
      return cached;
    }
  }

  if (
    securityOverviewPreloadPromise &&
    securityOverviewPreloadUid === user.uid
  ) {
    return securityOverviewPreloadPromise;
  }

  securityOverviewPreloadUid = user.uid;
  securityOverviewPreloadPromise = getSecurityAlertOverview({
    installationId: getSecurityInstallationId(),
  })
    .then((response) => {
      const data = response.data || {};

      updatePreloadedSecurityAlertOverview(user.uid, data);
      return data;
    })
    .finally(() => {
      securityOverviewPreloadPromise = null;
      securityOverviewPreloadUid = "";
    });

  return securityOverviewPreloadPromise;
}

export function readPreloadedSecurityCheckup(uid) {
  return readSecurityPreload(
    SECURITY_CHECKUP_PRELOAD_STORAGE_KEY,
    uid,
  );
}

export function updatePreloadedSecurityCheckup(uid, data) {
  if (uid && data) {
    storeSecurityPreload(
      SECURITY_CHECKUP_PRELOAD_STORAGE_KEY,
      uid,
      data,
    );
  }
}

export async function preloadSecurityCheckup(
  user = auth.currentUser,
  sessionContext = getStoredSecuritySessionContext(user),
  options = {},
) {
  if (!user?.uid) {
    return null;
  }

  if (!options.force) {
    const cached = readPreloadedSecurityCheckup(user.uid);

    if (cached) {
      return cached;
    }
  }

  if (
    securityCheckupPreloadPromise &&
    securityCheckupPreloadUid === user.uid
  ) {
    return securityCheckupPreloadPromise;
  }

  const requestContext = {
    sessionId: String(sessionContext?.sessionId || ""),
    installationId: String(sessionContext?.installationId || ""),
  };

  securityCheckupPreloadUid = user.uid;
  securityCheckupPreloadPromise = getSecurityCheckupRuntime(
    requestContext,
  )
    .then((response) => {
      const data = response.data || {};

      updatePreloadedSecurityCheckup(user.uid, data);
      return data;
    })
    .finally(() => {
      securityCheckupPreloadPromise = null;
      securityCheckupPreloadUid = "";
    });

  return securityCheckupPreloadPromise;
}

export function readPreloadedTrustedDevices(uid) {
  return readSecurityPreload(
    TRUSTED_DEVICES_PRELOAD_STORAGE_KEY,
    uid,
  );
}

export function updatePreloadedTrustedDevices(uid, data) {
  if (uid && data) {
    storeSecurityPreload(
      TRUSTED_DEVICES_PRELOAD_STORAGE_KEY,
      uid,
      data,
    );
  }
}

export async function preloadTrustedDevices(
  user = auth.currentUser,
  sessionContext = getStoredSecuritySessionContext(user),
  options = {},
) {
  if (!user?.uid || user.isAnonymous) {
    return null;
  }

  if (!options.force) {
    const cached = readPreloadedTrustedDevices(user.uid);

    if (cached) {
      return cached;
    }
  }

  if (
    trustedDevicesPreloadPromise &&
    trustedDevicesPreloadUid === user.uid
  ) {
    return trustedDevicesPreloadPromise;
  }

  const requestContext = {
    currentSessionId: String(
      sessionContext?.currentSessionId ||
      sessionContext?.sessionId ||
      "",
    ),
    installationId: String(sessionContext?.installationId || ""),
  };

  if (!requestContext.currentSessionId || !requestContext.installationId) {
    return null;
  }

  trustedDevicesPreloadUid = user.uid;
  trustedDevicesPreloadPromise = getTrustedDevicesRuntime(
    requestContext,
  )
    .then((response) => {
      const data = response.data || {};

      updatePreloadedTrustedDevices(user.uid, data);
      return data;
    })
    .finally(() => {
      trustedDevicesPreloadPromise = null;
      trustedDevicesPreloadUid = "";
    });

  return trustedDevicesPreloadPromise;
}

export function readPreloadedTwoStepVerification(uid) {
  return readSecurityPreload(
    TWO_STEP_VERIFICATION_PRELOAD_STORAGE_KEY,
    uid,
  );
}

export function updatePreloadedTwoStepVerification(uid, data) {
  if (uid && data) {
    storeSecurityPreload(
      TWO_STEP_VERIFICATION_PRELOAD_STORAGE_KEY,
      uid,
      data,
    );
  }
}

export async function preloadTwoStepVerification(
  user = auth.currentUser,
  options = {},
) {
  if (!user?.uid || user.isAnonymous) {
    return null;
  }

  if (!options.force) {
    const cached = readPreloadedTwoStepVerification(user.uid);

    if (cached) {
      return cached;
    }
  }

  if (
    twoStepVerificationPreloadPromise &&
    twoStepVerificationPreloadUid === user.uid
  ) {
    return twoStepVerificationPreloadPromise;
  }

  twoStepVerificationPreloadUid = user.uid;
  twoStepVerificationPreloadPromise =
    getTwoStepVerificationOverviewRuntime({
      installationId: getSecurityInstallationId(),
    })
      .then((response) => {
        const data = response.data || {};

        updatePreloadedTwoStepVerification(user.uid, data);
        return data;
      })
      .finally(() => {
        twoStepVerificationPreloadPromise = null;
        twoStepVerificationPreloadUid = "";
      });

  return twoStepVerificationPreloadPromise;
}

export function readPreloadedRecoveryMethods(uid, options = {}) {
  return readSecurityPreload(
    RECOVERY_METHODS_PRELOAD_STORAGE_KEY,
    uid,
    options,
  );
}

export function updatePreloadedRecoveryMethods(uid, data) {
  if (uid && data) {
    storeSecurityPreload(
      RECOVERY_METHODS_PRELOAD_STORAGE_KEY,
      uid,
      data,
    );
  }
}

export async function preloadRecoveryMethods(
  user = auth.currentUser,
  options = {},
) {
  if (!user?.uid || user.isAnonymous) {
    return null;
  }

  if (!options.force) {
    const cached = readPreloadedRecoveryMethods(user.uid);

    if (cached) {
      return cached;
    }
  }

  if (
    recoveryMethodsPreloadPromise &&
    recoveryMethodsPreloadUid === user.uid
  ) {
    return recoveryMethodsPreloadPromise;
  }

  const requestUid = user.uid;
  const requestPromise = getRecoveryMethodsOverviewRuntime(
    getStoredSecuritySessionContext(user),
  )
    .then((response) => {
      const data = response.data || {};

      if (auth.currentUser?.uid === requestUid) {
        updatePreloadedRecoveryMethods(requestUid, data);
      }

      return data;
    })
    .finally(() => {
      if (recoveryMethodsPreloadPromise === requestPromise) {
        recoveryMethodsPreloadPromise = null;
        recoveryMethodsPreloadUid = "";
      }
    });

  recoveryMethodsPreloadUid = requestUid;
  recoveryMethodsPreloadPromise = requestPromise;

  return requestPromise;
}

export function readPreloadedRecoveryContacts(uid, options = {}) {
  return readSecurityPreload(
    RECOVERY_CONTACTS_PRELOAD_STORAGE_KEY,
    uid,
    options,
  );
}

export function updatePreloadedRecoveryContacts(uid, data) {
  if (uid && data) {
    storeSecurityPreload(
      RECOVERY_CONTACTS_PRELOAD_STORAGE_KEY,
      uid,
      data,
    );
  }
}

export async function preloadRecoveryContacts(
  user = auth.currentUser,
  options = {},
) {
  if (!user?.uid || user.isAnonymous) {
    return null;
  }

  if (!options.force) {
    const cached = readPreloadedRecoveryContacts(user.uid);

    if (cached) {
      return cached;
    }
  }

  if (
    recoveryContactsPreloadPromise &&
    recoveryContactsPreloadUid === user.uid
  ) {
    return recoveryContactsPreloadPromise;
  }

  const requestUid = user.uid;
  const requestPromise = getRecoveryContactsOverviewRuntime()
    .then((response) => {
      const data = response.data || {};

      if (auth.currentUser?.uid === requestUid) {
        updatePreloadedRecoveryContacts(requestUid, data);
      }

      return data;
    })
    .finally(() => {
      if (recoveryContactsPreloadPromise === requestPromise) {
        recoveryContactsPreloadPromise = null;
        recoveryContactsPreloadUid = "";
      }
    });

  recoveryContactsPreloadUid = requestUid;
  recoveryContactsPreloadPromise = requestPromise;

  return requestPromise;
}

function clearSecurityPreloadCaches() {
  try {
    window.sessionStorage.removeItem(LOGIN_ACTIVITY_PRELOAD_STORAGE_KEY);
    window.sessionStorage.removeItem(
      SECURITY_ALERT_OVERVIEW_PRELOAD_STORAGE_KEY,
    );
    window.sessionStorage.removeItem(
      SECURITY_CHECKUP_PRELOAD_STORAGE_KEY,
    );
    window.sessionStorage.removeItem(
      TRUSTED_DEVICES_PRELOAD_STORAGE_KEY,
    );
    window.sessionStorage.removeItem(
      TWO_STEP_VERIFICATION_PRELOAD_STORAGE_KEY,
    );
    window.sessionStorage.removeItem(
      RECOVERY_METHODS_PRELOAD_STORAGE_KEY,
    );
    window.sessionStorage.removeItem(
      RECOVERY_CONTACTS_PRELOAD_STORAGE_KEY,
    );
  } catch (error) {
    console.warn("Security preload caches could not be cleared.", error);
  }
}

function stopSecuritySessionWatch() {
  sessionStatusUnsubscribe?.();
  sessionStatusUnsubscribe = null;
  watchedSessionUid = "";
  watchedSessionId = "";
}

async function signOutRevokedSecuritySession(
  user,
  expectedSessionId = "",
) {
  const normalizedExpectedSessionId = String(
    expectedSessionId || "",
  ).trim();

  if (
    securitySessionReplacementInProgress ||
    auth.currentUser?.uid !== user?.uid ||
    (
      normalizedExpectedSessionId &&
      (
        watchedSessionUid !== user.uid ||
        watchedSessionId !== normalizedExpectedSessionId
      )
    )
  ) {
    return;
  }

  stopSecuritySessionWatch();
  stopSecuritySessionHeartbeat();
  clearSecuritySessionSync();
  clearStoredLoginSession();

  try {
    await signOut(auth);
  } catch (signOutError) {
    console.error("Revoked login session could not be signed out.", signOutError);
  }
}

function startSecuritySessionWatch(user, sessionId) {
  if (!user?.uid || !sessionId) {
    stopSecuritySessionWatch();
    return;
  }

  if (
    sessionStatusUnsubscribe &&
    watchedSessionUid === user.uid &&
    watchedSessionId === sessionId
  ) {
    return;
  }

  stopSecuritySessionWatch();
  watchedSessionUid = user.uid;
  watchedSessionId = sessionId;
  sessionStatusUnsubscribe = onSnapshot(
    doc(
      db,
      "user_login_activity",
      user.uid,
      "login_session_entries",
      sessionId,
    ),
    (snapshot) => {
      if (
        snapshot.exists() &&
        snapshot.data()?.status === "revoked"
      ) {
        void signOutRevokedSecuritySession(user, sessionId);
      }
    },
    (error) => {
      console.warn(
        "Real-time login session monitoring is unavailable; the heartbeat remains active.",
        error,
      );
      stopSecuritySessionWatch();
    },
  );
}

async function performSecuritySessionSync(user, force) {
  const storedSessionId = readStoredLoginSession(user.uid);
  const installationId = getSecurityInstallationId();
  const sessionResponse = await ensureLoginActivitySession({
    storedSessionId,
    installationId,
  });
  const sessionId = String(sessionResponse.data?.sessionId || "");

  if (!sessionId) {
    throw new Error("SECURITY_SESSION_ID_MISSING");
  }

  storeLoginSession(user.uid, sessionId);

  if (!force && readSessionSync(user.uid, sessionId)) {
    return {
      sessionId,
      installationId,
      alertCreated: false,
      alreadySynchronized: true,
    };
  }

  const securityResponse = await recordSecurityLoginSession({
    sessionId,
    installationId,
  });

  storeSessionSync(user.uid, sessionId);

  const result = {
    sessionId,
    installationId,
    alertCreated: Boolean(securityResponse.data?.alertCreated),
    alertId: String(securityResponse.data?.alertId || ""),
    severity: securityResponse.data?.severity || null,
    decisionReason: String(securityResponse.data?.decisionReason || ""),
    alreadySynchronized: false,
  };

  window.dispatchEvent(
    new CustomEvent("vibelink:security-session-synchronized", {
      detail: result,
    }),
  );

  return result;
}

export async function syncSecuritySession(user = auth.currentUser, options = {}) {
  if (!user?.uid) {
    throw new Error("SECURITY_AUTH_REQUIRED");
  }

  const force = Boolean(options.force);

  if (!force && activeSyncPromise && activeSyncUid === user.uid) {
    return activeSyncPromise;
  }

  activeSyncUid = user.uid;
  activeSyncPromise = performSecuritySessionSync(user, force)
    .then((result) => {
      startSecuritySessionWatch(user, result.sessionId);
      return result;
    })
    .finally(() => {
      activeSyncPromise = null;
      activeSyncUid = "";
    });

  return activeSyncPromise;
}

function isRevokedSessionError(error) {
  const code = String(error?.code || "").toLowerCase();
  const message = String(error?.message || "").toLowerCase();

  return code.includes("user-token-expired") ||
    code.includes("id-token-revoked") ||
    message.includes("session has been revoked");
}

async function handleSecuritySyncFailure(user, error) {
  if (securitySessionReplacementInProgress) {
    console.warn(
      "Security session synchronization paused during current-device restoration.",
      error,
    );
    return;
  }

  if (
    !isRevokedSessionError(error) ||
    auth.currentUser?.uid !== user?.uid
  ) {
    console.error("Security bootstrap synchronization failed.", error);
    return;
  }

  await signOutRevokedSecuritySession(user);
}

async function runSecuritySessionHeartbeat() {
  const user = auth.currentUser;

  if (!user?.uid || user.uid !== heartbeatUid) {
    stopSecuritySessionHeartbeat();
    return;
  }

  try {
    await syncSecuritySession(user);
  } catch (error) {
    await handleSecuritySyncFailure(user, error);
  }
}

function handleSecurityWindowFocus() {
  void runSecuritySessionHeartbeat();
}

function handleSecurityVisibilityChange() {
  if (!document.hidden) {
    void runSecuritySessionHeartbeat();
  }
}

function stopSecuritySessionHeartbeat() {
  if (heartbeatTimer) {
    window.clearInterval(heartbeatTimer);
  }

  heartbeatTimer = null;
  heartbeatUid = "";
  window.removeEventListener("focus", handleSecurityWindowFocus);
  document.removeEventListener(
    "visibilitychange",
    handleSecurityVisibilityChange,
  );
}

function startSecuritySessionHeartbeat(user) {
  if (!user?.uid) {
    stopSecuritySessionHeartbeat();
    return;
  }

  if (heartbeatTimer && heartbeatUid === user.uid) {
    return;
  }

  stopSecuritySessionHeartbeat();
  heartbeatUid = user.uid;
  heartbeatTimer = window.setInterval(
    () => void runSecuritySessionHeartbeat(),
    SECURITY_SESSION_HEARTBEAT_MS,
  );
  window.addEventListener("focus", handleSecurityWindowFocus);
  document.addEventListener(
    "visibilitychange",
    handleSecurityVisibilityChange,
  );
}

async function flushPendingSecurityActions(user) {
  let pendingActions = [];

  try {
    const stored = JSON.parse(
      window.localStorage.getItem(PENDING_SECURITY_ACTIONS_KEY) || "[]",
    );

    pendingActions = Array.isArray(stored) ? stored : [];
  } catch (error) {
    console.warn("Pending security actions could not be read.", error);
    return;
  }

  if (!pendingActions.length) {
    return;
  }

  const supportedTypes = new Set([
    "password_reset_completed",
    "email_verified",
  ]);
  const userEmail = String(user.email || "").trim().toLowerCase();
  const now = Date.now();
  const retainedActions = [];

  for (const action of pendingActions) {
    const createdAt = Number(action?.createdAt || 0);
    const email = String(action?.email || "").trim().toLowerCase();
    const isFresh = Number.isFinite(createdAt) &&
      now - createdAt >= 0 &&
      now - createdAt <= PENDING_SECURITY_ACTION_MAX_AGE_MS;

    if (
      !supportedTypes.has(action?.type) ||
      !action?.sourceEventId ||
      !isFresh
    ) {
      continue;
    }

    if (!userEmail || email !== userEmail) {
      retainedActions.push(action);
      continue;
    }

    try {
      await recordSecurityAction({
        type: action.type,
        sourceEventId: action.sourceEventId,
      });
    } catch (error) {
      console.error("Pending security action could not be recorded.", error);
      retainedActions.push(action);
    }
  }

  try {
    if (retainedActions.length) {
      window.localStorage.setItem(
        PENDING_SECURITY_ACTIONS_KEY,
        JSON.stringify(retainedActions.slice(-10)),
      );
    } else {
      window.localStorage.removeItem(PENDING_SECURITY_ACTIONS_KEY);
    }
  } catch (error) {
    console.warn("Pending security actions could not be updated.", error);
  }
}

export function startSecurityAlertsBootstrap() {
  if (authUnsubscribe) {
    return authUnsubscribe;
  }

  if (!pushPermissionListenerBound) {
    window.addEventListener(
      "vibelink:notification-permission-granted",
      handleNotificationPermissionGranted,
    );
    pushPermissionListenerBound = true;
  }

  authUnsubscribe = onAuthStateChanged(auth, (user) => {
    if (!user) {
      stopSecuritySessionWatch();
      stopSecuritySessionHeartbeat();
      clearSecuritySessionSync();
      clearSecurityPreloadCaches();
      return;
    }

    startSecuritySessionHeartbeat(user);
    void preloadSecurityAlertOverview(user).catch((error) => {
      console.warn("Security alert overview could not be preloaded.", error);
    });

    void preloadRecoveryMethods(user).catch((error) => {
      console.warn("Recovery methods could not be preloaded.", error);
    });

    void preloadRecoveryContacts(user).catch((error) => {
      console.warn("Recovery contacts could not be preloaded.", error);
    });

    void ensureSecurityPushEndpoint(user).catch((error) => {
      console.warn("Security push endpoint could not be refreshed.", error);
    });

    void syncSecuritySession(user)
      .then((result) => Promise.allSettled([
        flushPendingSecurityActions(user),
        preloadLoginActivity(user, result.sessionId),
        preloadSecurityCheckup(
          user,
          {
            sessionId: result.sessionId,
            installationId: result.installationId,
          },
        ),
        preloadTrustedDevices(
          user,
          {
            currentSessionId: result.sessionId,
            installationId: result.installationId,
          },
        ),
        preloadTwoStepVerification(user),
      ]))
      .catch((error) => handleSecuritySyncFailure(user, error));
  });

  void startForegroundSecurityMessages();

  return authUnsubscribe;
}

async function startForegroundSecurityMessages() {
  if (
    foregroundMessageUnsubscribe ||
    !(await isSupported())
  ) {
    return;
  }

  foregroundMessageUnsubscribe = onMessage(
    getMessaging(app),
    (payload) => {
      const detail = {
        alertId: String(payload.data?.alertId || ""),
        severity: String(payload.data?.severity || "low"),
        title: String(
          payload.notification?.title ||
          payload.data?.title ||
          "VibeLink Security",
        ),
        body: String(
          payload.notification?.body ||
          payload.data?.body ||
          "",
        ),
        url: String(
          payload.data?.url ||
          "/app/app.html?openSettings=security_alerts",
        ),
      };

      window.dispatchEvent(
        new CustomEvent(
          "vibelink:security-push-message",
          { detail },
        ),
      );

      if (
        document.hidden &&
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      ) {
        const notification = new Notification(
          detail.title,
          {
            body: detail.body,
            tag: detail.alertId
              ? `security-alert-${detail.alertId}`
              : "security-alert",
          },
        );

        notification.onclick = () => {
          window.focus();
          window.location.assign(detail.url);
          notification.close();
        };
      }
    },
  );
}

export function stopSecurityAlertsBootstrap() {
  stopSecuritySessionWatch();
  stopSecuritySessionHeartbeat();
  authUnsubscribe?.();
  foregroundMessageUnsubscribe?.();
  if (pushPermissionListenerBound) {
    window.removeEventListener(
      "vibelink:notification-permission-granted",
      handleNotificationPermissionGranted,
    );
    pushPermissionListenerBound = false;
  }
  authUnsubscribe = null;
  foregroundMessageUnsubscribe = null;
}
