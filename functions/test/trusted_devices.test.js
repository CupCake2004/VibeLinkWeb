"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..", "..");

function readProjectFile(relativePath) {
  return fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
}

const trustedFrontendPath =
  "frontend/advanced_settings/password_security/trusted_devices/trusted_devices.script.js";
const trustedHtmlPath =
  "frontend/advanced_settings/password_security/trusted_devices/trusted_devices.html";
const trustedStylePath =
  "frontend/advanced_settings/password_security/trusted_devices/trusted_devices.style.css";

test("Trusted Devices is registered in Settings and exported by Firebase", () => {
  const settingsSource = readProjectFile("frontend/settings/settings.script.js");
  const indexSource = readProjectFile("functions/index.js");

  assert.match(settingsSource, /"trusted_devices"/);
  assert.match(settingsSource, /trusted_devices:\s*Object\.freeze\(\{/);
  assert.match(settingsSource, /init:\s*"initTrustedDevices"/);
  assert.match(settingsSource, /destroy:\s*"destroyTrustedDevices"/);

  for (const functionName of [
    "getTrustedDevices",
    "trustCurrentDevice",
    "removeTrustedDevice",
    "removeAllTrustedDevices",
  ]) {
    assert.match(
      indexSource,
      new RegExp(`exports\\.${functionName}\\s*=\\s*${functionName}`),
    );
  }
});

test("Trusted Devices validates the exact active session installation", () => {
  const backendSource = readProjectFile("functions/trusted_devices.functions.js");

  assert.match(backendSource, /isExactInstallationSession/);
  assert.match(backendSource, /sessionSnapshot\.data\(\)\?\.status\s*===\s*"revoked"/);
  assert.match(backendSource, /The current session belongs to another installation/);
  assert.doesNotMatch(backendSource, /presence/i);
  assert.doesNotMatch(backendSource, /signOut\s*\(/);
  assert.doesNotMatch(backendSource, /revokeLoginSession/);
});

test("trusting a device requires password reauthentication and an atomic reported-device guard", () => {
  const backendSource = readProjectFile("functions/trusted_devices.functions.js");
  const frontendSource = readProjectFile(trustedFrontendPath);

  assert.match(frontendSource, /reauthenticateWithCredential/);
  assert.match(frontendSource, /EmailAuthProvider\s*\.credential/);
  assert.match(backendSource, /requireRecentAuthentication/);
  assert.match(backendSource, /runTransaction/);

  const transactionStart = backendSource.indexOf(".runTransaction(");
  const reportedGuard = backendSource.indexOf("if (installation.reported)", transactionStart);
  const trustedWrite = backendSource.indexOf("trusted: true", transactionStart);

  assert.ok(transactionStart >= 0);
  assert.ok(reportedGuard > transactionStart);
  assert.ok(trustedWrite > reportedGuard);
});

test("removing device trust never revokes active login sessions", () => {
  const backendSource = readProjectFile("functions/trusted_devices.functions.js");
  const removeStart = backendSource.indexOf("const removeTrustedDevice");
  const removeAllStart = backendSource.indexOf("const removeAllTrustedDevices");
  const removeSource = backendSource.slice(removeStart, removeAllStart);
  const removeAllSource = backendSource.slice(removeAllStart);

  assert.match(removeSource, /trusted:\s*false/);
  assert.match(removeAllSource, /trusted:\s*false/);
  assert.doesNotMatch(removeSource, /status:\s*"revoked"/);
  assert.doesNotMatch(removeAllSource, /status:\s*"revoked"/);
});

test("Trusted Devices uses preload cache and resynchronizes only after password reauthentication", () => {
  const frontendSource = readProjectFile(trustedFrontendPath);
  const bootstrapSource = readProjectFile("frontend/security_alerts.bootstrap.js");

  assert.match(frontendSource, /getStoredSecuritySessionContext/);
  assert.match(frontendSource, /readPreloadedTrustedDevices/);
  assert.match(frontendSource, /preloadTrustedDevices/);
  assert.match(frontendSource, /setSecuritySessionReplacementInProgress/);
  assert.match(frontendSource, /syncSecuritySession/);
  assert.match(bootstrapSource, /TRUSTED_DEVICES_PRELOAD_STORAGE_KEY/);
  assert.match(bootstrapSource, /preloadTrustedDevices\([\s\S]*result\.sessionId/);

  const reauthentication = frontendSource.indexOf("await reauthenticateWithCredential(");
  const replacementGuard = frontendSource.lastIndexOf(
    "setSecuritySessionReplacementInProgress(",
    reauthentication,
  );
  const forcedSessionSync = frontendSource.indexOf(
    "await syncSecuritySession(",
    reauthentication,
  );
  const trustCall = frontendSource.indexOf(
    "await registerRememberedDevice(",
    reauthentication,
  );

  assert.ok(replacementGuard >= 0);
  assert.ok(replacementGuard < reauthentication);
  assert.ok(forcedSessionSync > reauthentication);
  assert.ok(trustCall > forcedSessionSync);
  assert.match(
    frontendSource.slice(forcedSessionSync, trustCall),
    /force:\s*true/,
  );
});

test("Trusted Devices actions update the cached UI before background refresh", () => {
  const frontendSource = readProjectFile(trustedFrontendPath);

  assert.match(frontendSource, /applyTrustedDevice/);
  assert.match(frontendSource, /applyRemovedDeviceTrust/);
  assert.match(frontendSource, /applyRemovedAllDeviceTrust/);
  assert.match(frontendSource, /updatePreloadedTrustedDevices/);
  assert.match(frontendSource, /void this\s*\.loadTrustedDevices/);
});

test("Trusted Devices keeps dynamic labels stable after translations rerun", () => {
  const frontendSource = readProjectFile(trustedFrontendPath);

  assert.match(frontendSource, /statusLabel\.dataset\.i18n\s*=\s*statusKey/);
  assert.match(frontendSource, /\.currentType\s*\.dataset\s*\.i18n\s*=\s*deviceTypeKey/);
  assert.match(frontendSource, /helpLabel\.dataset\.i18n\s*=\s*helpKey/);
  assert.match(frontendSource, /actionLabel\.dataset\.i18n\s*=\s*actionKey/);
  assert.match(
    frontendSource,
    /rememberedSignInEnabled[\s\S]*trusted_devices_remove_current_button/,
  );
});

test("Trusted Devices infers a computer when Windows metadata has no device type", () => {
  const frontendSource = readProjectFile(trustedFrontendPath);

  assert.match(frontendSource, /inferDeviceType\s*\(/);
  assert.match(frontendSource, /windows\|macos\|mac os\|linux\|chrome os\|cros/);
  assert.match(
    frontendSource,
    /this\.inferDeviceType\(\s*value,\s*\)/,
  );
});

test("Trusted Devices synchronizes trust changes across signed-in devices", () => {
  const frontendSource = readProjectFile(trustedFrontendPath);
  const backendSource = readProjectFile("functions/trusted_devices.functions.js");
  const rulesSource = readProjectFile("firestore.rules");

  assert.match(frontendSource, /startRealtimeTrustState/);
  assert.match(frontendSource, /trustedDevicesRevision/);
  assert.match(frontendSource, /onSnapshot/);
  assert.match(backendSource, /trustedDevicesRevision:\s*FieldValue\.increment\(1\)/);
  assert.match(backendSource, /trustedDevicesUpdatedAt/);
  assert.match(
    rulesSource,
    /match \/user_security_alerts\/\{userId\}[\s\S]*allow get:[\s\S]*isOwner\(userId\)/,
  );
});

test("Trusted Devices dialog keeps the page color and matches the login password field", () => {
  const htmlSource = readProjectFile(trustedHtmlPath);
  const styleSource = readProjectFile(trustedStylePath);

  assert.doesNotMatch(htmlSource, /trusted-devices__current-accent/);
  assert.doesNotMatch(htmlSource, /trusted-devices__session-note/);
  assert.match(htmlSource, /placeholder="Enter your password"/);
  assert.match(
    styleSource,
    /\.trusted-devices-dialog__backdrop[\s\S]*background:\s*transparent/,
  );
  assert.match(styleSource, /backdrop-filter:\s*blur\(4px\)/);
  assert.match(
    styleSource,
    /\.trusted-devices-dialog__input-wrap > i[\s\S]*margin-left:\s*15px/,
  );
});

test("Trusted Devices tooltip matches the shared hover behavior", () => {
  const htmlSource = readProjectFile(trustedHtmlPath);
  const styleSource = readProjectFile(trustedStylePath);

  assert.match(htmlSource, /fa-solid fa-circle-info/);
  assert.match(htmlSource, /advanced-settings-tooltip__bubble/);
  assert.match(
    styleSource,
    /\.trusted-devices__info-wrapper:hover\s+\.trusted-devices__info-tooltip/,
  );
  assert.match(styleSource, /right:\s*calc\(100% \+ 10px\)/);
  assert.match(styleSource, /\.trusted-devices__info-tooltip::after/);
});

test("every concrete Trusted Devices translation exists in English and Romanian", () => {
  const htmlSource = readProjectFile(trustedHtmlPath);
  const frontendSource = readProjectFile(trustedFrontendPath);
  const languageSource = readProjectFile("frontend/themes/language_manager.script.js");
  const source = `${htmlSource}\n${frontendSource}`;
  const keys = new Set(
    [...source.matchAll(/trusted_devices_[a-z0-9_]+/g)]
      .map((match) => match[0])
      .filter((key) => key !== "trusted_devices_device_"),
  );

  assert.equal(keys.size, 101);

  for (const key of keys) {
    const matches = languageSource.match(
      new RegExp(`"${key}"\\s*:`, "g"),
    ) || [];

    assert.equal(matches.length, 2, `${key} must exist once per language`);
  }
});

test("Trusted Devices creates Security Alerts for trust changes", () => {
  const backendSource = readProjectFile("functions/trusted_devices.functions.js");
  const engineSource = readProjectFile("functions/security_alert_engine.js");

  assert.match(backendSource, /SECURITY_ALERT_TYPES\s*\.TRUSTED_DEVICE_ADDED/);
  assert.match(backendSource, /SECURITY_ALERT_TYPES\s*\.TRUSTED_DEVICE_REMOVED/);
  assert.match(engineSource, /TRUSTED_DEVICE_ADDED:\s*"trusted_device_added"/);
  assert.match(engineSource, /TRUSTED_DEVICE_REMOVED:\s*"trusted_device_removed"/);
});
