"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..", "..");

function readProjectFile(relativePath) {
  return fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
}

test("Security Checkup is exported by the Firebase entrypoint", () => {
  const indexSource = readProjectFile("functions/index.js");

  assert.match(
    indexSource,
    /exports\.getSecurityCheckup\s*=\s*getSecurityCheckup/,
  );
});

test("Security Checkup reads stored session context without risk sync", () => {
  const checkupSource = readProjectFile(
    "frontend/advanced_settings/password_security/security_checkup/security_checkup.script.js",
  );

  assert.match(checkupSource, /getStoredSecuritySessionContext/);
  assert.doesNotMatch(checkupSource, /syncSecuritySession/);
});

test("Security Checkup refreshes after returning from an action", () => {
  const checkupSource = readProjectFile(
    "frontend/advanced_settings/password_security/security_checkup/security_checkup.script.js",
  );
  const settingsSource = readProjectFile("frontend/settings/settings.script.js");

  assert.match(checkupSource, /vibelink:settings-subpage-resumed/);
  assert.match(settingsSource, /vibelink:settings-subpage-resumed/);
  assert.match(checkupSource, /preserveContent:\s*Boolean\(this\.report\)/);
});

test("Security Checkup refreshes trusted-device state across devices", () => {
  const checkupSource = readProjectFile(
    "frontend/advanced_settings/password_security/security_checkup/security_checkup.script.js",
  );

  assert.match(checkupSource, /startRealtimeTrustState/);
  assert.match(checkupSource, /trustedDevicesRevision/);
  assert.match(checkupSource, /onSnapshot/);
  assert.match(checkupSource, /loadPageData\(\{/);
});

test("Security Checkup preloads after authentication and restores cached data", () => {
  const bootstrapSource = readProjectFile(
    "frontend/security_alerts.bootstrap.js",
  );
  const checkupSource = readProjectFile(
    "frontend/advanced_settings/password_security/security_checkup/security_checkup.script.js",
  );

  assert.match(
    bootstrapSource,
    /SECURITY_CHECKUP_PRELOAD_STORAGE_KEY/,
  );
  assert.match(
    bootstrapSource,
    /preloadSecurityCheckup\([\s\S]*result\.sessionId/,
  );
  assert.match(
    checkupSource,
    /readPreloadedSecurityCheckup/,
  );
  assert.match(
    checkupSource,
    /restorePreloadedReport/,
  );
  assert.doesNotMatch(
    checkupSource,
    /httpsCallable/,
  );
});

test("registered Security Checkup always presents all seven controls", () => {
  const checkupSource = readProjectFile(
    "frontend/advanced_settings/password_security/security_checkup/security_checkup.script.js",
  );
  const backendSource = readProjectFile(
    "functions/security_checkup.functions.js",
  );
  const checkIds = [
    "account_saved",
    "email_verified",
    "two_step_enabled",
    "no_critical_alerts",
    "current_installation_recognized",
    "external_alert_channel",
    "active_sessions_reviewed",
  ];

  for (const checkId of checkIds) {
    assert.match(checkupSource, new RegExp(`${checkId}:`));
    assert.match(backendSource, new RegExp(`"${checkId}"`));
  }

  assert.match(
    checkupSource,
    /Object\.keys\(CHECK_PRESENTATION\)\.map/,
  );
  assert.match(
    checkupSource,
    /const visibleChecks =\s*this\.report\.checks/,
  );
  assert.match(
    checkupSource,
    /"blocked",\s*"unavailable"/,
  );
});

test("Security Checkup action destinations exist in the settings route tree", () => {
  const checkupSource = readProjectFile(
    "frontend/advanced_settings/password_security/security_checkup/security_checkup.script.js",
  );
  const settingsSource = readProjectFile(
    "frontend/settings/settings.script.js",
  );

  for (const route of [
    "email_address",
    "two_step_verification",
    "security_alerts",
    "login_activity",
  ]) {
    assert.match(checkupSource, new RegExp(`page: "${route}"`));
    assert.match(settingsSource, new RegExp(`"${route}"`));
  }
});

test("Security Checkup uses the shared accent tooltip and a relative status time", () => {
  const checkupSource = readProjectFile(
    "frontend/advanced_settings/password_security/security_checkup/security_checkup.script.js",
  );
  const styleSource = readProjectFile(
    "frontend/advanced_settings/password_security/security_checkup/security_checkup.style.css",
  );
  const htmlSource = readProjectFile(
    "frontend/advanced_settings/password_security/security_checkup/security_checkup.html",
  );

  assert.match(checkupSource, /Intl\.RelativeTimeFormat/);
  assert.match(styleSource, /\.security-checkup__info-tooltip::after/);
  assert.match(
    styleSource,
    /\.security-checkup__info-wrapper:hover\s+\.security-checkup__info-tooltip/,
  );
  assert.match(styleSource, /right:\s*calc\(100% \+ 10px\)/);
  assert.match(styleSource, /color:\s*var\(--checkup-accent\)/);
  assert.match(htmlSource, /security-checkup__summary-updated/);
  assert.match(htmlSource, /fa-solid fa-info/);
  assert.doesNotMatch(htmlSource, /fa-solid fa-circle-info/);
  assert.match(htmlSource, /data-i18n="security_checkup_info_tooltip"/);
  assert.doesNotMatch(htmlSource, /security-checkup__last-checked-icon/);
});
