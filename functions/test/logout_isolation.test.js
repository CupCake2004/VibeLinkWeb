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

  for (const source of [appLogout, settingsLogout]) {
    assert.doesNotMatch(source, /status\/\$\{[^}]+\.uid\}/);
    assert.doesNotMatch(source, /state\s*:\s*["']offline["']/);
  }
});

test("logout closes the current session before Firebase Auth signOut", () => {
  const appLogout = readProjectFile("frontend/app/app.script.js");
  const settingsLogout = readProjectFile(
    "frontend/sign_out/sign_out.script.js",
  );
  const requiredOrder = /await\s+closeCurrentSecuritySession\([\s\S]*?await\s+signOut\(auth\)/;

  assert.match(appLogout, requiredOrder);
  assert.match(settingsLogout, requiredOrder);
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
