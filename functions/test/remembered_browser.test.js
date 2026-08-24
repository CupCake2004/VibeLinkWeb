"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(
  __dirname,
  "..",
  "..",
);

function readProjectFile(relativePath) {
  return fs.readFileSync(
    path.join(projectRoot, relativePath),
    "utf8",
  );
}

const {
  REMEMBERED_BROWSER_COOKIE_NAME,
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
} = require("../remembered_browser.logic");

test("remembered browser cookies are opaque, secure, and HTTP-only", () => {
  const token = createRememberedBrowserToken();
  const cookie = buildRememberedBrowserCookie(
    token,
  );

  assert.equal(
    REMEMBERED_BROWSER_COOKIE_NAME,
    "__session",
  );
  assert.equal(
    readRememberedBrowserToken(cookie),
    token,
  );
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Strict/);
  assert.match(cookie, /Path=\//);
  assert.match(
    cookie,
    new RegExp(
      `Max-Age=${REMEMBERED_BROWSER_TTL_MS / 1000}`,
    ),
  );
});

test("remembered browser tokens are stored only as keyed hashes", () => {
  const token = createRememberedBrowserToken();
  const first = hashRememberedBrowserToken(
    token,
    "test-secret",
  );
  const second = hashRememberedBrowserToken(
    token,
    "different-secret",
  );

  assert.equal(first.length, 64);
  assert.equal(first.includes(token), false);
  assert.notEqual(first, second);
});

test("remembered browser trust is active only before expiry", () => {
  const now = Date.now();

  assert.equal(
    isRememberedBrowserAccountUsable({
      status: "active",
      expiresAt: new Date(now + 60_000),
    }, now),
    true,
  );
  assert.equal(
    isRememberedBrowserAccountUsable({
      status: "active",
      revokedAt: new Date(now - 60_000),
      expiresAt: new Date(now + 60_000),
    }, now),
    false,
    "revoked trust remains blocked until MFA re-registration clears it",
  );
  assert.equal(
    isRememberedBrowserAccountUsable({
      status: "revoked",
      expiresAt: new Date(now + 60_000),
    }, now),
    false,
  );
  assert.equal(
    isRememberedBrowserAccountUsable({
      status: "active",
      expiresAt: new Date(now - 1),
    }, now),
    false,
  );
});

test("remembered browser inputs and origins are strictly normalized", () => {
  assert.equal(
    normalizeEmail(" User@Example.COM "),
    "user@example.com",
  );
  assert.equal(normalizeEmail("not-an-email"), "");
  assert.equal(
    isAllowedRememberedBrowserOrigin(
      "https://vibelink3-888ba.web.app",
    ),
    true,
  );
  assert.equal(
    isAllowedRememberedBrowserOrigin(
      "https://evil.example",
    ),
    false,
  );
  assert.equal(
    isAllowedRememberedBrowserOrigin(
      "http://127.0.0.1:5501",
    ),
    false,
  );
  assert.equal(
    isAllowedRememberedBrowserOrigin(
      "http://127.0.0.1:5502",
    ),
    false,
  );
});

test("remembered browser rate limits expose neither email nor network", () => {
  const id = buildRememberedBrowserRateLimitId({
    networkHash: "private-network-fingerprint",
    email: "person@example.com",
    now: 1_700_000_000_000,
  });

  assert.equal(id.length, 64);
  assert.equal(id.includes("person"), false);
  assert.equal(id.includes("network"), false);
});

test("remembered browser treats rotating IPv6 privacy addresses as one network", () => {
  assert.equal(
    normalizeRememberedBrowserNetworkAddress(
      "2a02:2f0e:cb0e:b700:1111:2222:3333:4444",
    ),
    "2a02:2f0e:cb0e:b700::/64",
  );
  assert.equal(
    normalizeRememberedBrowserNetworkAddress(
      "2a02:2f0e:cb0e:b700:aaaa:bbbb:cccc:dddd",
    ),
    "2a02:2f0e:cb0e:b700::/64",
  );
  assert.notEqual(
    normalizeRememberedBrowserNetworkAddress(
      "2a02:2f0e:cb0e:b701:aaaa:bbbb:cccc:dddd",
    ),
    "2a02:2f0e:cb0e:b700::/64",
  );
  assert.equal(
    normalizeRememberedBrowserNetworkAddress("203.0.113.42"),
    "203.0.113.42",
  );
});

test("remembered browser records safe fallback reasons without sensitive values", () => {
  const backend = readProjectFile(
    "functions/remembered_browser.functions.js",
  );

  assert.match(backend, /sendRememberedSignInFallback/);
  assert.match(backend, /networkHashVersion:\s*2/);
  assert.match(backend, /revokedAt:\s*FieldValue\.delete\(\)/);
  assert.match(backend, /revokedReason:\s*FieldValue\.delete\(\)/);
  assert.match(
    backend,
    /Remembered-browser sign-in requires standard verification/,
  );
  assert.doesNotMatch(
    backend,
    /logger\.[a-z]+\([^)]*email/is,
  );
});

test("login keeps email and password visible while browser trust stays invisible", () => {
  const html = readProjectFile(
    "frontend/login/index.html",
  );
  const login = readProjectFile(
    "frontend/login/script.js",
  );
  const runtime = readProjectFile(
    "frontend/remembered_device.runtime.js",
  );

  assert.doesNotMatch(
    html,
    /remembered-device-login-btn/,
  );
  assert.doesNotMatch(
    html,
    /Continue with this device/,
  );
  assert.match(
    login,
    /signInWithRememberedDevice\(\s*email,\s*password/,
  );
  assert.match(
    login,
    /signInWithEmailAndPassword/,
  );
  assert.match(runtime, /credentials: "same-origin"/);
  assert.doesNotMatch(runtime, /localStorage\.setItem/);
  assert.doesNotMatch(runtime, /sessionStorage\.setItem/);
});

test("MFA completion always offers browser trust when its status refresh is unavailable", () => {
  const login = readProjectFile(
    "frontend/login/script.js",
  );
  const offerStart = login.indexOf(
    "async function offerRememberedDevice",
  );
  const offerEnd = login.indexOf(
    "async function completeEmailLoginResult",
    offerStart,
  );
  const offerSource = login.slice(
    offerStart,
    offerEnd,
  );

  assert.match(offerSource, /refreshRememberedDeviceAfterMfa/);
  assert.match(offerSource, /catch[\s\S]*showView\("rememberDevice"\)/);
  assert.doesNotMatch(offerSource, /catch[\s\S]*redirectToApp\(\)/);
});

test("lifecycle recovery refreshes remembered-browser context before redirect", () => {
  const login = readProjectFile(
    "frontend/login/script.js",
  );

  assert.match(
    login,
    /refreshRememberedBrowserAfterLifecycleResume/,
  );
  assert.match(
    login,
    /await reactivateAccountRuntime[\s\S]*await refreshRememberedBrowserAfterLifecycleResume[\s\S]*queueAppToast/,
  );
  assert.match(
    login,
    /await cancelAccountDeletion[\s\S]*await refreshRememberedBrowserAfterLifecycleResume[\s\S]*queueAppToast/,
  );
});

test("remembered-browser registration preserves MFA token context and validates the active installation session", () => {
  const runtime = readProjectFile(
    "frontend/remembered_device.runtime.js",
  );
  const backend = readProjectFile(
    "functions/remembered_browser.functions.js",
  );

  assert.match(runtime, /options\.user\.getIdToken\(false\)/);
  assert.match(runtime, /user\.getIdTokenResult\(false\)/);
  assert.match(runtime, /claims\?\.vibelinkSessionId/);
  assert.match(
    runtime,
    /claimedSessionId \|\| storedContext\?\.sessionId/,
  );
  assert.doesNotMatch(runtime, /syncSecuritySession/);
  assert.match(runtime, /AUTH_TOKEN_REQUEST_TIMEOUT_MS/);
  assert.match(backend, /decoded\.vibelinkSessionId/);
  assert.match(
    backend,
    /claimedSessionId[\s\S]*requestedSessionId[\s\S]*claimedSessionId !== requestedSessionId/,
  );
  assert.match(
    backend,
    /claimedSessionId \|\| requestedSessionId/,
  );
  assert.match(backend, /allowInstallationBinding:\s*true/);
  assert.match(backend, /isExactInstallationSession/);
});

test("authenticated browser registration bypasses web attestation while public sign-in remains protected", () => {
  const runtime = readProjectFile(
    "frontend/remembered_device.runtime.js",
  );
  const backend = readProjectFile(
    "functions/remembered_browser.functions.js",
  );

  assert.match(
    runtime,
    /if \(!options\.user\)[\s\S]*getAppCheckHeader/,
  );
  assert.match(runtime, /new AbortController\(\)/);
  assert.match(runtime, /REQUEST_TIMEOUT/);
  assert.match(
    backend,
    /REMEMBERED_DEVICE_ENFORCE_APP_CHECK[\s\S]*default:\s*true/,
  );
  assert.match(
    backend,
    /action === "sign_in"[\s\S]*await requireAppCheck\(request\)/,
  );
  assert.match(backend, /requireAuthenticatedUser/);
  assert.match(backend, /hasRealSecondFactor/);
  assert.match(backend, /isExactInstallationSession/);
});

test("remembered-browser success redirects and is shown by the app toast runtime", () => {
  const login = readProjectFile(
    "frontend/login/script.js",
  );
  const notifications = readProjectFile(
    "frontend/notifications/notification_runtime.script.js",
  );
  const styles = readProjectFile(
    "frontend/login/style.css",
  );

  const confirmationStart = login.indexOf(
    "async function handleRememberDeviceConfirmation",
  );
  const confirmationEnd = login.indexOf(
    "function skipRememberedDevice",
    confirmationStart,
  );
  const confirmationSource = login.slice(
    confirmationStart,
    confirmationEnd,
  );

  assert.match(
    confirmationSource,
    /await registerRememberedDevice[\s\S]*registration\?\.remembered[\s\S]*queueAppToast[\s\S]*redirectToApp\(\)/,
  );
  assert.match(
    confirmationSource,
    /isRememberingDevice[\s\S]*aria-busy[\s\S]*fa-spinner fa-spin/,
  );
  assert.match(
    notifications,
    /showPendingAppToast\(\)/,
  );
  assert.match(
    notifications,
    /window\.sessionStorage\.removeItem/,
  );
  assert.match(
    styles,
    /\.remember-device-actions\s*\{[\s\S]*margin-top:\s*12px/,
  );
  assert.match(
    login,
    /function isRememberedDeviceCancellation/,
  );
});

test("email verification keeps the authenticated session and continues to the app", () => {
  const login = readProjectFile(
    "frontend/login/script.js",
  );
  const completionStart = login.indexOf(
    "async function completeVerification",
  );
  const completionEnd = login.indexOf(
    "async function checkVerificationState",
    completionStart,
  );
  const completionSource = login.slice(
    completionStart,
    completionEnd,
  );

  assert.doesNotMatch(completionSource, /signOut\(auth\)/);
  assert.match(completionSource, /redirectToApp\(\)/);
});

test("gateway verifies the first factor without storing or logging passwords", () => {
  const backend = readProjectFile(
    "functions/remembered_browser.functions.js",
  );
  const index = readProjectFile(
    "functions/index.js",
  );
  const firebase = JSON.parse(
    readProjectFile("firebase.json"),
  );

  assert.match(
    backend,
    /accounts:signInWithPassword/,
  );
  assert.match(
    backend,
    /mfaPendingCredential/,
  );
  assert.match(backend, /createCustomToken/);
  assert.match(backend, /requireAppCheck/);
  assert.match(backend, /network_changed/);
  assert.doesNotMatch(
    backend,
    /logger\.[a-z]+\([^)]*password/is,
  );
  assert.match(
    index,
    /exports\.rememberedDeviceGateway\s*=/,
  );
  assert.equal(
    firebase.hosting.rewrites[0].source,
    "/api/remembered-device",
  );
});

test("browser trust is revoked by Trusted Devices and account recovery", () => {
  const trusted = readProjectFile(
    "functions/trusted_devices.functions.js",
  );
  const recovery = readProjectFile(
    "functions/account_recovery.functions.js",
  );
  const rules = readProjectFile("firestore.rules");

  assert.match(
    trusted,
    /revokeRememberedBrowsersForInstallation/,
  );
  assert.match(
    trusted,
    /revokeAllRememberedBrowsersForUser/,
  );
  assert.match(
    recovery,
    /revokeAllRememberedBrowsersForUser/,
  );

  for (const collection of [
    "remembered_browser_sessions",
    "remembered_browser_rate_limits",
  ]) {
    assert.match(
      rules,
      new RegExp(
        `match /${collection}/\\{document=\\*\\*\\}[\\s\\S]*?if false;`,
      ),
    );
  }
});
