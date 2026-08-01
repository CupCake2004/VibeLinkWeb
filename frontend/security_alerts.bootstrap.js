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
  getMessaging,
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
const PENDING_SECURITY_ACTIONS_KEY = "vibelink_pending_security_actions";
const SECURITY_SESSION_SYNC_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const SECURITY_SESSION_HEARTBEAT_MS = 15 * 1000;
const PENDING_SECURITY_ACTION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const SECURITY_PRELOAD_MAX_AGE_MS = 5 * 60 * 1000;

const functions = getFunctions(app, SECURITY_ALERT_REGION);

const ensureLoginActivitySession = httpsCallable(
  functions,
  "ensureLoginActivitySession",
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
let securityOverviewPreloadPromise = null;
let securityOverviewPreloadUid = "";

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
  try {
    const stored = String(
      window.localStorage.getItem(SECURITY_INSTALLATION_STORAGE_KEY) || "",
    ).trim();

    if (/^[A-Za-z0-9_-]{20,100}$/.test(stored)) {
      return stored;
    }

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

function readSecurityPreload(storageKey, uid) {
  try {
    const cached = JSON.parse(
      window.sessionStorage.getItem(storageKey) || "null",
    );
    const cachedAt = Number(cached?.cachedAt || 0);

    if (
      cached?.uid !== uid ||
      !Number.isFinite(cachedAt) ||
      Date.now() - cachedAt > SECURITY_PRELOAD_MAX_AGE_MS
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
) {
  if (!user?.uid || !currentSessionId) {
    return null;
  }

  if (
    loginActivityPreloadPromise &&
    loginActivityPreloadUid === user.uid
  ) {
    return loginActivityPreloadPromise;
  }

  loginActivityPreloadUid = user.uid;
  loginActivityPreloadPromise = getDocs(
    query(
      collection(
        db,
        "user_login_activity",
        user.uid,
        "login_session_entries",
      ),
      orderBy("signedInAt", "desc"),
      limit(30),
    ),
  )
    .then(async (snapshot) => {
      const snapshots = [...snapshot.docs];

      if (!snapshots.some((entry) => entry.id === currentSessionId)) {
        const currentSnapshot = await getDoc(
          doc(
            db,
            "user_login_activity",
            user.uid,
            "login_session_entries",
            currentSessionId,
          ),
        );

        if (currentSnapshot.exists()) {
          snapshots.push(currentSnapshot);
        }
      }

      const data = {
        currentSessionId,
        sessions: snapshots
          .map(serializePreloadedSession)
          .filter((session) => session.status !== "revoked"),
      };

      updatePreloadedLoginActivity(user.uid, data);
      return data;
    })
    .finally(() => {
      loginActivityPreloadPromise = null;
      loginActivityPreloadUid = "";
    });

  return loginActivityPreloadPromise;
}

export function readPreloadedSecurityAlertOverview(uid) {
  return readSecurityPreload(
    SECURITY_ALERT_OVERVIEW_PRELOAD_STORAGE_KEY,
    uid,
  );
}

export function updatePreloadedSecurityAlertOverview(uid, data) {
  if (uid && data) {
    storeSecurityPreload(
      SECURITY_ALERT_OVERVIEW_PRELOAD_STORAGE_KEY,
      uid,
      data,
    );
  }
}

export async function preloadSecurityAlertOverview(
  user = auth.currentUser,
) {
  if (!user?.uid) {
    return null;
  }

  if (
    securityOverviewPreloadPromise &&
    securityOverviewPreloadUid === user.uid
  ) {
    return securityOverviewPreloadPromise;
  }

  securityOverviewPreloadUid = user.uid;
  securityOverviewPreloadPromise = getSecurityAlertOverview()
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

function clearSecurityPreloadCaches() {
  try {
    window.sessionStorage.removeItem(LOGIN_ACTIVITY_PRELOAD_STORAGE_KEY);
    window.sessionStorage.removeItem(
      SECURITY_ALERT_OVERVIEW_PRELOAD_STORAGE_KEY,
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

async function signOutRevokedSecuritySession(user) {
  if (
    securitySessionReplacementInProgress ||
    auth.currentUser?.uid !== user?.uid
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
        void signOutRevokedSecuritySession(user);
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

    void syncSecuritySession(user)
      .then((result) => Promise.allSettled([
        flushPendingSecurityActions(user),
        preloadLoginActivity(user, result.sessionId),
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
  authUnsubscribe = null;
  foregroundMessageUnsubscribe = null;
}
