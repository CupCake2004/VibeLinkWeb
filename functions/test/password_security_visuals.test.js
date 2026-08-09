"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..", "..");

function readProjectFile(relativePath) {
  return fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
}

test("Trusted Devices uses the login-style password surface and supported shield icons", () => {
  const frontendSource = readProjectFile(
    "frontend/advanced_settings/password_security/trusted_devices/trusted_devices.script.js",
  );
  const styleSource = readProjectFile(
    "frontend/advanced_settings/password_security/trusted_devices/trusted_devices.style.css",
  );

  assert.match(styleSource, /--trusted-input:\s*rgba\(255, 255, 255, 0\.5\)/);
  assert.match(
    styleSource,
    /\.trusted-devices-dialog__input-wrap input[\s\S]*font-size:\s*16px/,
  );
  assert.match(
    styleSource,
    /\.trusted-devices-dialog__input-wrap input::placeholder[\s\S]*opacity:\s*1/,
  );
  assert.doesNotMatch(frontendSource, /fa-shield-(?:xmark|virus)/);
});

test("Trusted Devices hides a submitted dialog immediately and restores it on failure", () => {
  const frontendSource = readProjectFile(
    "frontend/advanced_settings/password_security/trusted_devices/trusted_devices.script.js",
  );

  assert.match(frontendSource, /hideDialogForSubmission\(\)[\s\S]*\.hidden\s*=\s*true/);
  assert.match(
    frontendSource,
    /restoreDialogAfterSubmissionFailure\(\)[\s\S]*\.hidden\s*=\s*false/,
  );
  assert.equal(
    (frontendSource.match(/this\.hideDialogForSubmission\(\);/g) || []).length,
    3,
  );
  assert.equal(
    (frontendSource.match(/this\.restoreDialogAfterSubmissionFailure\(\);/g) || []).length,
    3,
  );
});

test("Password-security screens use responsive mosaic card layouts", () => {
  const checkupStyle = readProjectFile(
    "frontend/advanced_settings/password_security/security_checkup/security_checkup.style.css",
  );
  const alertsStyle = readProjectFile(
    "frontend/advanced_settings/password_security/security_alerts/security_alerts.style.css",
  );
  const activityHtml = readProjectFile(
    "frontend/advanced_settings/password_security/login_activity/login_activity.html",
  );
  const activityStyle = readProjectFile(
    "frontend/advanced_settings/password_security/login_activity/login_activity.style.css",
  );
  const passwordStyle = readProjectFile(
    "frontend/advanced_settings/password_security/change_password/change_password.style.css",
  );

  assert.match(
    checkupStyle,
    /#security-checkup-registered-content[\s\S]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/,
  );
  assert.match(
    alertsStyle,
    /\.security-alerts__dashboard[\s\S]*grid-template-columns:\s*minmax\(360px, 0\.9fr\) minmax\(0, 1\.1fr\)/,
  );
  assert.match(activityHtml, /login-activity__section--current/);
  assert.match(activityHtml, /login-activity__section--recent/);
  assert.match(
    activityStyle,
    /\.login-activity__content[\s\S]*grid-template-columns:\s*minmax\(285px, 0\.82fr\) minmax\(0, 1\.18fr\)/,
  );
  assert.match(
    passwordStyle,
    /\.change-password__field-grid[\s\S]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/,
  );

  for (const styleSource of [
    checkupStyle,
    alertsStyle,
    activityStyle,
    passwordStyle,
  ]) {
    assert.match(styleSource, /@media \(max-width:\s*(?:760|780|820)px\)/);
    assert.match(styleSource, /grid-template-columns:\s*1fr/);
  }
});
