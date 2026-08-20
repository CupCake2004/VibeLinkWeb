"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..", "..");

function readProjectFile(relativePath) {
  return fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
}

test("security preloads reuse a five-minute per-user cache", () => {
  const source = readProjectFile("frontend/security_alerts.bootstrap.js");

  assert.match(
    source,
    /export const SECURITY_PRELOAD_MAX_AGE_MS = 5 \* 60 \* 1000/,
  );
  assert.match(
    source,
    /preloadLoginActivity\([\s\S]*?!options\.force[\s\S]*?cached\?\.currentSessionId === currentSessionId[\s\S]*?return cached/,
  );
  assert.match(
    source,
    /preloadSecurityAlertOverview\([\s\S]*?!options\.force[\s\S]*?readPreloadedSecurityAlertOverview\(user\.uid\)[\s\S]*?return cached/,
  );
  assert.match(
    source,
    /preloadRecoveryMethods\([\s\S]*?!options\.force[\s\S]*?readPreloadedRecoveryMethods\(user\.uid\)[\s\S]*?return cached/,
  );
  assert.match(
    source,
    /startSecurityAlertsBootstrap[\s\S]*?preloadRecoveryMethods\(user\)/,
  );
  assert.doesNotMatch(
    source,
    /preloadTwoStepVerification\(user, \{\s*force:\s*true/,
  );
});

test("read-only security screens do not force refresh when reopened", () => {
  const trusted = readProjectFile(
    "frontend/advanced_settings/password_security/trusted_devices/trusted_devices.script.js",
  );
  const checkup = readProjectFile(
    "frontend/advanced_settings/password_security/security_checkup/security_checkup.script.js",
  );
  const twoStep = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.script.js",
  );

  assert.doesNotMatch(trusted, /TRUSTED_DEVICES_AUTO_REFRESH_MS\s*=\s*30000/);
  assert.match(
    trusted,
    /moduleName !==\s*"trusted_devices"[\s\S]*?this\.refreshIfStale\(\)/,
  );
  assert.match(
    trusted,
    /preloadTrustedDevices\([\s\S]*?force:\s*Boolean\(\s*options\.force/,
  );

  assert.doesNotMatch(checkup, /SECURITY_CHECKUP_AUTO_REFRESH_MS\s*=\s*30000/);
  assert.match(
    checkup,
    /moduleName !== "security_checkup"[\s\S]*?this\.refreshIfStale\(\)/,
  );
  assert.match(
    checkup,
    /preloadSecurityCheckup\([\s\S]*?force:\s*Boolean\(\s*options\.force/,
  );

  assert.doesNotMatch(twoStep, /getTwoStepVerificationOverviewRuntime/);
  assert.match(
    twoStep,
    /const loadedOverview\s*=\s*await preloadTwoStepVerification/,
  );
  assert.match(
    twoStep,
    /moduleName\s*===\s*"two_step_verification"[\s\S]*?loadOverview\(\{[\s\S]*?preserveContent:\s*true[\s\S]*?\}\)/,
  );
  assert.match(
    twoStep,
    /this\.stateUnsubscribe &&\s*this\.stateUid === uid/,
  );
});

test("recovery and alert views deduplicate their background requests", () => {
  const recovery = readProjectFile(
    "frontend/advanced_settings/password_security/recovery_methods/recovery_methods.script.js",
  );
  const alerts = readProjectFile(
    "frontend/advanced_settings/password_security/security_alerts/security_alerts.script.js",
  );

  assert.match(recovery, /preloadRecoveryMethods/);
  assert.match(recovery, /readPreloadedRecoveryMethods/);
  assert.match(recovery, /updatePreloadedRecoveryMethods/);
  assert.match(recovery, /if \(this\.loadPromise\)/);
  assert.match(
    recovery,
    /allowStale:\s*true[\s\S]*?preserve:\s*Boolean\(immediateOverview\)/,
  );
  assert.match(
    recovery,
    /this\.stateUnsubscribe &&\s*this\.stateUid === uid/,
  );
  assert.match(
    recovery,
    /recoveryMethodsRevision[\s\S]*?force:\s*true/,
  );

  assert.match(
    alerts,
    /preloadSecurityAlertOverview\([\s\S]*?force:\s*Boolean\(\s*options\.force/,
  );
  assert.match(
    alerts,
    /this\.realtimeUnsubscribe &&\s*this\.realtimeUid === this\.currentUser\.uid/,
  );
  assert.match(
    alerts,
    /this\.preferencesRealtimeUnsubscribe &&\s*this\.preferencesRealtimeUid === this\.currentUser\.uid/,
  );
});
