"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  createStoredFactorSnapshot,
  diffFactorSnapshots,
  maskPhoneNumber,
  normalizeAdminFactors,
  snapshotsEqual,
} = require("../two_step_verification.logic");

const projectRoot = path.resolve(__dirname, "..", "..");

function readProjectFile(relativePath) {
  return fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
}

test("two-step factor snapshots never store phone numbers or setup secrets", () => {
  const factors = normalizeAdminFactors({
    multiFactor: {
      enrolledFactors: [
        {
          uid: "phone-factor-1",
          factorId: "phone",
          phoneNumber: "+40722123456",
          displayName: "My phone",
        },
        {
          uid: "totp-factor-1",
          factorId: "totp",
          displayName: "Authenticator app",
          secretKey: "must-never-be-stored",
        },
      ],
    },
  });
  const stored = createStoredFactorSnapshot(factors);
  const serialized = JSON.stringify(stored);

  assert.equal(factors[0].phoneNumber, "+••••••••456");
  assert.doesNotMatch(serialized, /40722123456/);
  assert.doesNotMatch(serialized, /must-never-be-stored/);
  assert.deepEqual(
    stored.map((factor) => Object.keys(factor).sort()),
    [
      ["fingerprint", "type"],
      ["fingerprint", "type"],
    ],
  );
});

test("factor reconciliation detects independent additions and removals", () => {
  const original = createStoredFactorSnapshot([
    { uid: "factor-a", factorId: "totp", type: "totp" },
  ]);
  const replacement = createStoredFactorSnapshot([
    { uid: "factor-b", factorId: "phone", type: "phone" },
  ]);
  const diff = diffFactorSnapshots(original, replacement);

  assert.equal(diff.added.length, 1);
  assert.equal(diff.added[0].type, "phone");
  assert.equal(diff.removed.length, 1);
  assert.equal(diff.removed[0].type, "totp");
  assert.equal(snapshotsEqual(original, replacement), false);
  assert.equal(snapshotsEqual(original, [...original]), true);
});

test("phone masking reveals only the final three digits", () => {
  const masked = maskPhoneNumber("+40 722 123 456");

  assert.equal(masked.endsWith("456"), true);
  assert.equal(masked.startsWith("+"), true);
  assert.doesNotMatch(masked, /722|123/);
});

test("two-step callables and Settings lifecycle are exported", () => {
  const indexSource = readProjectFile("functions/index.js");
  const settingsSource = readProjectFile("frontend/settings/settings.script.js");

  assert.match(
    indexSource,
    /exports\.getTwoStepVerificationOverview\s*=\s*getTwoStepVerificationOverview/,
  );
  assert.match(
    indexSource,
    /exports\.reconcileTwoStepVerificationState\s*=\s*reconcileTwoStepVerificationState/,
  );
  assert.match(settingsSource, /initTwoStepVerification/);
  assert.match(settingsSource, /destroyTwoStepVerification/);
});

test("two-step changes preserve security sessions and account presence", () => {
  const frontendSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.script.js",
  );
  const firebaseSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.firebase.js",
  );
  const backendSource = readProjectFile(
    "functions/two_step_verification.functions.js",
  );
  const combined = `${frontendSource}\n${firebaseSource}\n${backendSource}`;

  assert.match(frontendSource, /setSecuritySessionReplacementInProgress/);
  assert.match(frontendSource, /syncSecuritySession/);
  assert.match(firebaseSource, /auth\/user-token-expired/);
  assert.match(firebaseSource, /tokenExpired/);
  assert.doesNotMatch(combined, /presence|onlineUsers|revokeLoginSession|signOut\(/i);
});

test("login handles the Firebase multi-factor-required branch", () => {
  const loginSource = readProjectFile("frontend/login/script.js");
  const challengeSource = readProjectFile(
    "frontend/login/mfa_challenge.script.js",
  );

  assert.match(loginSource, /auth\/multi-factor-auth-required/);
  assert.match(loginSource, /mfaChallengeController\s*\.start/);
  assert.match(challengeSource, /getMultiFactorResolver/);
  assert.match(challengeSource, /TotpMultiFactorGenerator\.assertionForSignIn/);
  assert.match(challengeSource, /PhoneMultiFactorGenerator\.assertion/);
});

test("two-step UI preloads and listens for cross-device revisions", () => {
  const bootstrapSource = readProjectFile(
    "frontend/security_alerts.bootstrap.js",
  );
  const pageSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.script.js",
  );

  assert.match(bootstrapSource, /preloadTwoStepVerification/);
  assert.match(bootstrapSource, /TWO_STEP_VERIFICATION_PRELOAD_STORAGE_KEY/);
  assert.match(pageSource, /twoStepRevision/);
  assert.match(pageSource, /onSnapshot/);
});

test("two-step UI keeps exactly one active method and has no add-method screen", () => {
  const htmlSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.html",
  );
  const pageSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.script.js",
  );
  const backendSource = readProjectFile(
    "functions/two_step_verification.functions.js",
  );

  assert.match(htmlSource, /data-two-step-mode="setup"/);
  assert.match(htmlSource, /data-two-step-mode="active"/);
  assert.match(htmlSource, /data-two-step-action="setup-totp"/);
  assert.match(htmlSource, /data-two-step-action="setup-phone"/);
  assert.match(htmlSource, /data-two-step-action="remove-active"/);
  assert.doesNotMatch(htmlSource, /data-two-step-action="add"/);
  assert.doesNotMatch(htmlSource, /data-two-step-screen="choose"/);
  assert.doesNotMatch(pageSource, /choose-totp|choose-phone|renderMethods/);
  assert.match(pageSource, /const MAX_FACTOR_COUNT = 1;/);
  assert.match(backendSource, /const MAX_FACTOR_COUNT = 1;/);
  assert.match(pageSource, /two_step_single_method_error/);
});

test("two-step single-method experience is translated in English and Romanian", () => {
  const languageSource = readProjectFile(
    "frontend/themes/language_manager.script.js",
  );
  const requiredKeys = [
    "two_step_intro_title",
    "two_step_single_method_note",
    "two_step_current_method_label",
    "two_step_turn_off",
    "two_step_single_method_error",
    "two_step_totp_flow_title",
    "two_step_sms_flow_title",
  ];

  requiredKeys.forEach((key) => {
    const occurrences = languageSource.match(
      new RegExp(`"${key}"`, "g"),
    ) || [];

    assert.equal(occurrences.length, 2, `${key} must exist in both languages`);
  });
});

test("two-step setup uses themed compact choices and an in-page sliding flow", () => {
  const htmlSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.html",
  );
  const pageSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.script.js",
  );
  const styleSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.style.css",
  );

  assert.match(htmlSource, /data-two-step-panels/);
  assert.match(htmlSource, /data-two-step-panel-track/);
  assert.match(pageSource, /root\.dataset\.twoStepPanel = name/);
  assert.match(pageSource, /element\.inert = !isActivePanel/);
  assert.match(pageSource, /is-entering-\$\{transitionDirection\}/);
  assert.match(styleSource, /\.two-step__panel-track\s*\{/);
  assert.match(styleSource, /translateX\(-50%\)/);
  assert.match(styleSource, /\.settings-subpage-drawer:has\(\.two-step\)::\-webkit-scrollbar/);
  assert.match(styleSource, /width: min\(100%, 620px\)/);
  assert.match(styleSource, /background: var\(--two-step-accent\)/);
  assert.doesNotMatch(styleSource, /--two-step-accent-secondary/);
});
