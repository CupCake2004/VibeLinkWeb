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

test("Advanced Settings portals every password-security toast consistently", () => {
  const settingsSource = readProjectFile(
    "frontend/settings/settings.script.js",
  );
  const settingsStyle = readProjectFile(
    "frontend/settings/settings.style.css",
  );

  assert.match(settingsSource, /className\.endsWith\("__toast"\)/);
  assert.match(settingsSource, /portal\.className\s*=\s*"settings-toast-portal"/);
  assert.match(settingsSource, /styleContext\?\.classList\.forEach/);
  assert.match(settingsSource, /portal\.appendChild\(element\)/);
  assert.match(settingsSource, /document\.body\.appendChild\(portal\)/);
  assert.match(
    settingsStyle,
    /\.settings-toast-portal\s*>\s*\[hidden\][\s\S]{0,100}display:\s*none\s*!important/,
  );
  assert.match(
    settingsStyle,
    /\.settings-toast-portal\s*>\s*:is\([\s\S]{0,120}z-index:\s*10100/,
  );
});

test("Recovery Methods uses the canonical tooltip icon and stable Settings stage", () => {
  const recoveryHtml = readProjectFile(
    "frontend/advanced_settings/password_security/recovery_methods/recovery_methods.html",
  );
  const settingsStyle = readProjectFile(
    "frontend/settings/settings.style.css",
  );

  assert.match(recoveryHtml, /advanced-settings-tooltip__button/);
  assert.match(recoveryHtml, /advanced-settings-tooltip__bubble/);
  assert.match(recoveryHtml, /class="fa-solid fa-info"/);
  assert.doesNotMatch(recoveryHtml, /fa-circle-info/);
  assert.match(settingsStyle, /\.settings-subpage-drawer[\s\S]*overflow-anchor:\s*none/);
  assert.match(settingsStyle, /\.settings-subpage-stage[\s\S]*min-width:\s*0/);
});

test("Password and Security gives activity and recovery entries distinct icon colors", () => {
  const overviewHtml = readProjectFile(
    "frontend/advanced_settings/password_security/password_security.html",
  );
  const overviewStyle = readProjectFile(
    "frontend/advanced_settings/password_security/password_security.style.css",
  );

  assert.match(overviewHtml, /password-security__icon--activity/);
  assert.match(overviewHtml, /password-security__icon--recovery-methods/);
  assert.match(overviewHtml, /password-security__icon--recovery-contacts/);
  assert.match(overviewStyle, /\.password-security__icon--activity\s*\{[\s\S]*?#10b981/);
  assert.match(overviewStyle, /\.password-security__icon--recovery-methods\s*\{[\s\S]*?#0ea5e9/);
  assert.match(overviewStyle, /\.password-security__icon--recovery-contacts\s*\{[\s\S]*?#f43f5e/);
});

test("Recovery Contacts follows the canonical header and global theme contract", () => {
  const recoveryContactsHtml = readProjectFile(
    "frontend/advanced_settings/password_security/recovery_contacts/recovery_contacts.html",
  );
  const recoveryContactsStyle = readProjectFile(
    "frontend/advanced_settings/password_security/recovery_contacts/recovery_contacts.style.css",
  );

  assert.match(recoveryContactsHtml, /advanced-settings-tooltip__button/);
  assert.match(recoveryContactsHtml, /advanced-settings-tooltip__bubble/);
  assert.match(recoveryContactsHtml, /class="fa-solid fa-info"/);
  assert.doesNotMatch(recoveryContactsHtml, /fa-circle-info/);
  assert.match(recoveryContactsHtml, /data-i18n="recovery_contacts_setup_body"/);
  assert.match(
    recoveryContactsStyle,
    /\.recovery-contacts\s*\{[\s\S]{0,1800}width:\s*min\(100%, 960px\)/,
  );
  assert.match(
    recoveryContactsStyle,
    /\.recovery-contacts__header\s*\{[\s\S]{0,180}grid-template-columns:\s*42px minmax\(0, 1fr\) 40px/,
  );
  assert.match(recoveryContactsStyle, /--recovery-contacts-muted:/);
  assert.doesNotMatch(recoveryContactsStyle, /var\(--text-secondary/);
  assert.doesNotMatch(recoveryContactsStyle, /#[0-9a-f]{3,8}\b/i);
  assert.doesNotMatch(
    recoveryContactsStyle,
    /\.recovery-contacts button\s*\{\s*color:\s*inherit/,
  );
});

test("Advanced security headers use one tooltip icon treatment", () => {
  const headerFiles = [
    "frontend/advanced_settings/password_security/password_security.html",
    "frontend/advanced_settings/password_security/security_alerts/security_alerts.html",
    "frontend/advanced_settings/password_security/security_checkup/security_checkup.html",
    "frontend/advanced_settings/password_security/recovery_contacts/recovery_contacts.html",
    "frontend/advanced_settings/account_ownership/account_ownership.html",
  ];

  for (const relativePath of headerFiles) {
    const source = readProjectFile(relativePath);
    assert.match(source, /advanced-settings-tooltip__button/);
    assert.match(source, /advanced-settings-tooltip__bubble/);
    assert.match(source, /class="fa-solid fa-info"/);
  }

  const trustedDevicesHtml = readProjectFile(
    "frontend/advanced_settings/password_security/trusted_devices/trusted_devices.html",
  );
  const trustedHeader = trustedDevicesHtml.slice(
    0,
    trustedDevicesHtml.indexOf("trusted-devices-current-help"),
  );
  assert.match(trustedHeader, /class="fa-solid fa-info"/);
  assert.doesNotMatch(trustedHeader, /fa-circle-info/);

  const checkupStyle = readProjectFile(
    "frontend/advanced_settings/password_security/security_checkup/security_checkup.style.css",
  );
  assert.doesNotMatch(checkupStyle, /\n\s*-radius\s*:/);
  assert.doesNotMatch(checkupStyle, /var\(--status-warning/);

  const scopedButtonStyles = [
    "frontend/advanced_settings/password_security/recovery_methods/recovery_methods.style.css",
    "frontend/advanced_settings/password_security/trusted_devices/trusted_devices.style.css",
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.style.css",
  ];
  for (const relativePath of scopedButtonStyles) {
    assert.doesNotMatch(
      readProjectFile(relativePath),
      /\.[\w-]+ button\s*\{\s*color:\s*inherit/,
    );
  }
});

test("Security Alerts and Two-Step keep stable geometry while runtime state hydrates", () => {
  const alertsSource = readProjectFile(
    "frontend/advanced_settings/password_security/security_alerts/security_alerts.script.js",
  );
  const alertsStyle = readProjectFile(
    "frontend/advanced_settings/password_security/security_alerts/security_alerts.style.css",
  );
  const twoStepSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.script.js",
  );
  const twoStepStyle = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.style.css",
  );

  assert.match(
    alertsSource,
    /storedEndpointMatchesInstallation[\s\S]{0,650}localPushIsActive/,
  );
  assert.match(
    alertsStyle,
    /\.security-alerts__history-shell[\s\S]{0,160}min-height:\s*388px/,
  );
  assert.match(
    alertsStyle,
    /\.security-alerts__preference-copy span[\s\S]{0,120}min-height:\s*2\.7em/,
  );
  assert.match(
    twoStepSource,
    /initialCache[\s\S]{0,420}this\.renderOverview\(/,
  );
  assert.match(
    twoStepStyle,
    /\.two-step__panel-viewport\s*\{[\s\S]{0,120}overflow:\s*visible/,
  );
});
