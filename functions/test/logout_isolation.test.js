"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  isExactInstallationSession,
} = require("../login_activity_logic");

const projectRoot = path.resolve(__dirname, "..", "..");

function readProjectFile(relativePath) {
  return fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
}

test("a login session can only be closed by its exact installation", () => {
  assert.equal(isExactInstallationSession("phone-id", "phone-id"), true);
  assert.equal(isExactInstallationSession("phone-id", "laptop-id"), false);
  assert.equal(isExactInstallationSession("", "phone-id"), false);
  assert.equal(isExactInstallationSession("phone-id", ""), false);
});

test("logout handlers do not mutate account-wide presence", () => {
  const appLogout = readProjectFile("frontend/app/app.script.js");
  const settingsLogout = readProjectFile(
    "frontend/sign_out/sign_out.script.js",
  );
  const profileLogout = readProjectFile(
    "frontend/profil/profil.script.js",
  );

  for (const source of [appLogout, settingsLogout, profileLogout]) {
    assert.doesNotMatch(source, /status\/\$\{[^}]+\.uid\}/);
    assert.doesNotMatch(source, /state\s*:\s*["']offline["']/);
  }
});

test("logout closes the current session before Firebase Auth signOut", () => {
  const appLogout = readProjectFile("frontend/app/app.script.js");
  const settingsLogout = readProjectFile(
    "frontend/sign_out/sign_out.script.js",
  );
  const profileLogout = readProjectFile(
    "frontend/profil/profil.script.js",
  );
  const requiredOrder = /await\s+closeCurrentSecuritySession\([\s\S]*?await\s+signOut\(auth\)/;

  assert.match(appLogout, requiredOrder);
  assert.match(settingsLogout, requiredOrder);
  assert.match(profileLogout, requiredOrder);
});

test("logout busy states preserve button labels and card geometry", () => {
  const appLogout = readProjectFile("frontend/app/app.script.js");
  const settingsLogout = readProjectFile(
    "frontend/sign_out/sign_out.script.js",
  );

  assert.doesNotMatch(appLogout, /triggerButton\.textContent\s*=/);
  assert.doesNotMatch(settingsLogout, /confirmButton\.replaceChildren/);
  assert.doesNotMatch(settingsLogout, /getTranslation\("logout_progress"/);
  assert.match(
    settingsLogout,
    /confirmButton\.setAttribute\("aria-busy", String\(busy\)\)/,
  );
});

test("backend session closure remains independent from presence and push", () => {
  const backend = readProjectFile("functions/login_activity.functions.js");
  const functionStart = backend.indexOf("const closeLoginActivitySession");
  const functionEnd = backend.indexOf(
    "const revokeOtherLoginSessions",
    functionStart,
  );
  const sessionClosureSource = backend.slice(functionStart, functionEnd);

  assert.ok(functionStart >= 0 && functionEnd > functionStart);
  assert.doesNotMatch(sessionClosureSource, /push_endpoints/);
  assert.doesNotMatch(sessionClosureSource, /securityAlertUserRef/);
  assert.doesNotMatch(sessionClosureSource, /status\//);
  assert.doesNotMatch(sessionClosureSource, /revokeOtherLoginSessions/);
});

test("account switching removes only the old realtime presence connection", () => {
  const homeSource = readProjectFile("frontend/home/home.script.js");
  const cleanupStart = homeSource.indexOf("clearRealPresence: async function");
  const setupStart = homeSource.indexOf(
    "setupRealPresence: async function",
    cleanupStart,
  );
  const cleanupSource = homeSource.slice(cleanupStart, setupStart);

  assert.ok(cleanupStart >= 0 && setupStart > cleanupStart);
  assert.match(homeSource, /beforeAuthStateChanged/);
  assert.match(homeSource, /nextUser\?\.uid !== this\.presenceUid/);
  assert.match(cleanupSource, /connectionRef \? remove\(connectionRef\)/);
  assert.match(cleanupSource, /lastOnlineRef[\s\S]*set\(lastOnlineRef/);
  assert.match(cleanupSource, /operation\.cancel\(\)/);
  assert.doesNotMatch(cleanupSource, /remove\(.*status\/\$\{.*uid/);
  assert.doesNotMatch(cleanupSource, /remove\(.*myConnectionsRef/);
});

test("a stale revoked-session callback cannot sign out a replacement session", () => {
  const bootstrapSource = readProjectFile(
    "frontend/security_alerts.bootstrap.js",
  );

  assert.match(
    bootstrapSource,
    /signOutRevokedSecuritySession\(\s*user,\s*expectedSessionId\s*=\s*""/,
  );
  assert.match(
    bootstrapSource,
    /watchedSessionUid\s*!==\s*user\.uid[\s\S]{0,120}watchedSessionId\s*!==\s*normalizedExpectedSessionId/,
  );
  assert.match(
    bootstrapSource,
    /signOutRevokedSecuritySession\(user, sessionId\)/,
  );
});

test("Login Activity never lets a stale preload replace the current installation session", () => {
  const pageSource = readProjectFile(
    "frontend/advanced_settings/password_security/login_activity/login_activity.script.js",
  );
  const bootstrapSource = readProjectFile(
    "frontend/security_alerts.bootstrap.js",
  );

  assert.match(
    pageSource,
    /const storedSessionId = this\.readStoredSessionId\(user\.uid\);[\s\S]{0,180}storedSessionId \|\| this\.currentSessionId/,
  );
  assert.match(
    pageSource,
    /resolveFreshCurrentSessionId[\s\S]{0,700}session\.installationId === installationId/,
  );
  assert.match(
    pageSource,
    /storedSessionId &&[\s\S]{0,180}!cachedSessions\.some[\s\S]{0,160}return false/,
  );
  assert.match(
    bootstrapSource,
    /loginActivityPreloadSessionId === currentSessionId/,
  );
  assert.match(
    bootstrapSource,
    /readStoredLoginSession\(requestUid\) === requestSessionId/,
  );
});
