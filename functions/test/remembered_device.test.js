"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..", "..");

function readProjectFile(relativePath) {
  return fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
}

const {
  REMEMBERED_DEVICE_CREDENTIAL_TTL_MS,
  buildRateLimitDocumentId,
  hashCredentialId,
  hasRealSecondFactor,
  isChallengeUsable,
  isCredentialUsable,
  normalizeTransports,
  resolveWebAuthnConfiguration,
} = require("../remembered_device.logic");

test("remembered-device origins are restricted to deployed VibeLink hosts", () => {
  assert.deepEqual(
    resolveWebAuthnConfiguration("https://vibelink3-888ba.web.app/path"),
    {
      origin: "https://vibelink3-888ba.web.app",
      rpId: "vibelink3-888ba.web.app",
    },
  );
  assert.equal(resolveWebAuthnConfiguration("http://127.0.0.1:5501"), null);
  assert.equal(resolveWebAuthnConfiguration("https://evil.example"), null);
});

test("credential identifiers are stored under deterministic hashes", () => {
  const id = "QWERTYuiop_1234567890-passkey";
  assert.equal(hashCredentialId(id), hashCredentialId(id));
  assert.equal(hashCredentialId(id).length, 64);
  assert.notEqual(hashCredentialId(id), id);
});

test("only active and unexpired credentials are usable", () => {
  const now = Date.now();
  assert.equal(isCredentialUsable({
    status: "active",
    expiresAt: new Date(now + REMEMBERED_DEVICE_CREDENTIAL_TTL_MS),
  }, now), true);
  assert.equal(isCredentialUsable({
    status: "revoked",
    expiresAt: new Date(now + REMEMBERED_DEVICE_CREDENTIAL_TTL_MS),
  }, now), false);
  assert.equal(isCredentialUsable({
    status: "active",
    expiresAt: new Date(now - 1),
  }, now), false);
});

test("a WebAuthn challenge is one-time, scoped and attempt limited", () => {
  const challenge = {
    type: "authentication",
    uid: "user-1",
    installationId: "installation-1",
    attempts: 0,
    expiresAt: new Date(Date.now() + 60_000),
  };
  assert.equal(isChallengeUsable(challenge, {
    expectedType: "authentication",
    installationId: "installation-1",
  }), true);
  assert.equal(isChallengeUsable({ ...challenge, usedAt: new Date() }, {
    expectedType: "authentication",
    installationId: "installation-1",
  }), false);
  assert.equal(isChallengeUsable(challenge, {
    expectedType: "registration",
    installationId: "installation-1",
  }), false);
});

test("registration requires proof of an actual Firebase second factor", () => {
  assert.equal(hasRealSecondFactor({
    firebase: { sign_in_second_factor: "totp-factor" },
  }), true);
  assert.equal(hasRealSecondFactor({ auth_time: 123 }), false);
});

test("rate-limit records do not expose the network hash", () => {
  const networkHash = "network-secret-fingerprint";
  const id = buildRateLimitDocumentId(networkHash, 1_700_000_000_000);
  assert.equal(id.length, 64);
  assert.equal(id.includes(networkHash), false);
});

test("credential transports are normalized and allow-listed", () => {
  assert.deepEqual(
    normalizeTransports(["internal", "usb", "internal", "unknown"]),
    ["internal", "usb"],
  );
});

test("remembered-device callables are exported and protected by App Check", () => {
  const backend = readProjectFile("functions/remembered_device.functions.js");
  const index = readProjectFile("functions/index.js");

  assert.match(backend, /REMEMBERED_DEVICE_ENFORCE_APP_CHECK/);
  assert.match(backend, /enforceAppCheck:\s*REMEMBERED_DEVICE_ENFORCE_APP_CHECK/);
  assert.match(backend, /requireRealMfa/);
  assert.match(backend, /createCustomToken/);

  for (const name of [
    "beginRememberedDeviceRegistration",
    "completeRememberedDeviceRegistration",
    "beginRememberedDeviceSignIn",
    "completeRememberedDeviceSignIn",
    "refreshRememberedDeviceSecurityContext",
    "revokeRememberedDeviceCredential",
    "revokeAllRememberedDeviceCredentials",
    "cleanupExpiredRememberedDevices",
  ]) {
    assert.match(index, new RegExp(`exports\\.${name}\\s*=`));
  }
});

test("login, trusted devices and recovery share one credential lifecycle", () => {
  const login = readProjectFile("frontend/login/script.js");
  const trusted = readProjectFile(
    "frontend/advanced_settings/password_security/trusted_devices/trusted_devices.script.js",
  );
  const recovery = readProjectFile("functions/account_recovery.functions.js");
  const appLogout = readProjectFile("frontend/app/app.script.js");
  const settingsLogout = readProjectFile("frontend/sign_out/sign_out.script.js");

  assert.match(login, /signInWithRememberedDevice/);
  assert.match(login, /registerRememberedDevice/);
  assert.match(trusted, /registerRememberedDevice/);
  assert.match(trusted, /rememberedSignInEnabled/);
  assert.match(recovery, /revokeAllRememberedDeviceCredentialsForUser/);
  assert.doesNotMatch(appLogout, /forgetCurrentRememberedDevice/);
  assert.doesNotMatch(settingsLogout, /forgetCurrentRememberedDevice/);
});

test("logout offers only normal sign-out and never revokes device trust", () => {
  const appHtml = readProjectFile("frontend/app/app.html");
  const settingsHtml = readProjectFile("frontend/sign_out/sign_out.html");
  const appLogout = readProjectFile("frontend/app/app.script.js");
  const settingsLogout = readProjectFile("frontend/sign_out/sign_out.script.js");
  const profileLogout = readProjectFile("frontend/profil/profil.script.js");

  for (const source of [
    appHtml,
    settingsHtml,
    appLogout,
    settingsLogout,
    profileLogout,
  ]) {
    assert.doesNotMatch(source, /forget-device-logout-btn/);
    assert.doesNotMatch(source, /logout_and_forget/);
  }

  assert.match(appLogout, /await closeCurrentSecuritySession/);
  assert.match(settingsLogout, /await closeCurrentSecuritySession/);
  assert.match(profileLogout, /await closeCurrentSecuritySession/);
  assert.doesNotMatch(profileLogout, /localStorage\.clear\(\)/);
  assert.doesNotMatch(profileLogout, /sessionStorage\.clear\(\)/);
});

test("remembered-device records are never directly accessible to clients", () => {
  const rules = readProjectFile("firestore.rules");

  for (const collection of [
    "remembered_device_credentials",
    "remembered_device_challenges",
    "remembered_device_rate_limits",
  ]) {
    assert.match(
      rules,
      new RegExp(`match /${collection}/\\{document=\\*\\*\\}[\\s\\S]*?if false;`),
    );
  }
});
