import {
  signInWithCustomToken,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

import {
  getToken,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-app-check.js";

import {
  appCheck,
  auth,
} from "./login/firebase-config.js";

import {
  getSecurityInstallationId,
  getStoredSecuritySessionContext,
  syncSecuritySession,
} from "./security_alerts.bootstrap.js";

const REMEMBERED_BROWSER_ENDPOINT =
  "/api/remembered-device";

function getLanguage() {
  return String(
    document.documentElement.lang ||
    window.LanguageProvider?.getCurrentLanguage?.() ||
    "en",
  ).toLowerCase().startsWith("ro")
    ? "ro"
    : "en";
}

function createGatewayError(status, payload = {}) {
  const serverCode = String(
    payload.error || "UNKNOWN_ERROR",
  ).trim();
  const error = new Error(serverCode);

  error.code = `remembered-browser/${serverCode
    .toLowerCase()
    .replaceAll("_", "-")}`;
  error.status = Number(status || 0);
  error.details = payload;

  return error;
}

async function getAppCheckHeader() {
  try {
    const result = await getToken(
      appCheck,
      false,
    );

    return String(result?.token || "");
  } catch (error) {
    console.warn(
      "App Check token is unavailable for remembered-browser verification.",
      error,
    );
    return "";
  }
}

async function requestGateway(
  action,
  payload = {},
  options = {},
) {
  const headers = {
    "Content-Type": "application/json",
  };
  const appCheckToken = await getAppCheckHeader();

  if (appCheckToken) {
    headers["X-Firebase-AppCheck"] =
      appCheckToken;
  }

  if (options.user) {
    headers.Authorization = `Bearer ${
      await options.user.getIdToken(true)
    }`;
  }

  let response;

  try {
    response = await fetch(
      REMEMBERED_BROWSER_ENDPOINT,
      {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers,
        body: JSON.stringify({
          action,
          ...payload,
        }),
      },
    );
  } catch (error) {
    const gatewayError = createGatewayError(
      0,
      { error: "NETWORK_UNAVAILABLE" },
    );
    gatewayError.cause = error;
    throw gatewayError;
  }

  let result = {};

  try {
    result = await response.json();
  } catch {
    result = {};
  }

  if (!response.ok) {
    throw createGatewayError(
      response.status,
      result,
    );
  }

  return result;
}

async function requireCurrentSecurityContext(user) {
  if (!user?.uid) {
    throw new Error(
      "REMEMBERED_BROWSER_AUTH_REQUIRED",
    );
  }

  let context = getStoredSecuritySessionContext(user);

  if (!context.sessionId || !context.installationId) {
    const synchronized = await syncSecuritySession(
      user,
      { force: true },
    );

    context = {
      sessionId: String(
        synchronized?.sessionId || "",
      ),
      installationId:
        getSecurityInstallationId(),
    };
  }

  if (!context.sessionId || !context.installationId) {
    throw new Error(
      "REMEMBERED_BROWSER_SESSION_CONTEXT_MISSING",
    );
  }

  return context;
}

export async function getRememberedDeviceCapability() {
  return {
    supported: Boolean(window.isSecureContext),
    platformAuthenticator: false,
  };
}

export async function prepareRememberedDeviceRuntime() {
  return getRememberedDeviceCapability();
}

export async function registerRememberedDevice(
  user = auth.currentUser,
) {
  const context =
    await requireCurrentSecurityContext(user);

  return requestGateway(
    "register",
    {
      currentSessionId: context.sessionId,
      installationId: context.installationId,
      language: getLanguage(),
    },
    { user },
  );
}

export async function refreshRememberedDeviceAfterMfa(
  user = auth.currentUser,
) {
  const context =
    await requireCurrentSecurityContext(user);

  return requestGateway(
    "refresh",
    {
      currentSessionId: context.sessionId,
      installationId: context.installationId,
      language: getLanguage(),
    },
    { user },
  );
}

export async function signInWithRememberedDevice(
  email,
  password,
) {
  const response = await requestGateway(
    "sign_in",
    {
      email: String(email || "").trim(),
      password: String(password || ""),
      installationId:
        getSecurityInstallationId(),
    },
  );

  if (!response.remembered || !response.customToken) {
    return {
      remembered: false,
      reason: response.reason || "not_remembered",
      requiresMfa: Boolean(response.requiresMfa),
    };
  }

  const result = await signInWithCustomToken(
    auth,
    response.customToken,
  );

  return {
    remembered: true,
    result,
    networkChanged:
      Boolean(response.networkChanged),
  };
}
