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
} from "./security_alerts.bootstrap.js";

const REMEMBERED_BROWSER_ENDPOINT =
  "/api/remembered-device";
const REMEMBERED_BROWSER_REQUEST_TIMEOUT_MS = 15_000;
const APP_CHECK_REQUEST_TIMEOUT_MS = 5_000;
const AUTH_TOKEN_REQUEST_TIMEOUT_MS = 5_000;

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
  let timeoutId = null;

  try {
    const timeout = new Promise((_, reject) => {
      timeoutId = window.setTimeout(
        () => reject(
          new Error("APP_CHECK_TIMEOUT"),
        ),
        APP_CHECK_REQUEST_TIMEOUT_MS,
      );
    });
    const result = await Promise.race([
      getToken(appCheck, false),
      timeout,
    ]);

    return String(result?.token || "");
  } catch (error) {
    const gatewayError = createGatewayError(
      0,
      { error: "APP_CHECK_UNAVAILABLE" },
    );
    gatewayError.cause = error;
    throw gatewayError;
  } finally {
    if (timeoutId) {
      window.clearTimeout(timeoutId);
    }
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

  if (!options.user) {
    const appCheckToken =
      await getAppCheckHeader();

    if (appCheckToken) {
      headers["X-Firebase-AppCheck"] =
        appCheckToken;
    }
  }

  if (options.user) {
    let timeoutId = null;

    try {
      const timeout = new Promise((_, reject) => {
        timeoutId = window.setTimeout(
          () => reject(
            new Error("AUTH_TOKEN_TIMEOUT"),
          ),
          AUTH_TOKEN_REQUEST_TIMEOUT_MS,
        );
      });
      const idToken = await Promise.race([
        options.user.getIdToken(false),
        timeout,
      ]);

      headers.Authorization = `Bearer ${idToken}`;
    } catch (error) {
      const gatewayError = createGatewayError(
        0,
        { error: "AUTH_TOKEN_UNAVAILABLE" },
      );
      gatewayError.cause = error;
      throw gatewayError;
    } finally {
      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }
    }
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(
    () => controller.abort(),
    REMEMBERED_BROWSER_REQUEST_TIMEOUT_MS,
  );
  let response;

  try {
    response = await fetch(
      REMEMBERED_BROWSER_ENDPOINT,
      {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        signal: controller.signal,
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
      {
        error:
          error?.name === "AbortError"
            ? "REQUEST_TIMEOUT"
            : "NETWORK_UNAVAILABLE",
      },
    );
    gatewayError.cause = error;
    throw gatewayError;
  } finally {
    window.clearTimeout(timeoutId);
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

async function getCurrentSecurityContext(user) {
  if (!user?.uid) {
    throw new Error(
      "REMEMBERED_BROWSER_AUTH_REQUIRED",
    );
  }

  const storedContext =
    getStoredSecuritySessionContext(user);
  const tokenResult = await user.getIdTokenResult(false);
  const claimedSessionId = String(
    tokenResult?.claims?.vibelinkSessionId || "",
  ).trim();
  const installationId = getSecurityInstallationId();

  if (!installationId) {
    throw new Error(
      "REMEMBERED_BROWSER_SESSION_CONTEXT_MISSING",
    );
  }

  return {
    sessionId: String(
      claimedSessionId || storedContext?.sessionId || "",
    ),
    installationId,
  };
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
  const context = await getCurrentSecurityContext(user);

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
  const context = await getCurrentSecurityContext(user);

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
