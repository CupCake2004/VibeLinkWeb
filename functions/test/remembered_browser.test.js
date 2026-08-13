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
