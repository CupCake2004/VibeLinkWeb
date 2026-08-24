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

const {
  buildVerificationEmail,
  createCodeDigest,
  createTokenDigest,
  digestsEqual,
  maskEmailAddress,
  normalizeVerificationCode,
} = require("../two_step_access.logic");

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

test("email access codes are masked, normalized and compared safely", () => {
  const digest = createCodeDigest({
    uid: "user-1",
    challengeId: "challenge-1",
    salt: "salt-1",
    code: "187008",
  });
  const sameDigest = createCodeDigest({
    uid: "user-1",
    challengeId: "challenge-1",
    salt: "salt-1",
    code: "187008",
  });
  const wrongDigest = createCodeDigest({
    uid: "user-1",
    challengeId: "challenge-1",
    salt: "salt-1",
    code: "187009",
  });

  assert.equal(maskEmailAddress("mihail3@gmail.com"), "m*****3@gmail.com");
  assert.equal(normalizeVerificationCode("187 008"), "187008");
  assert.equal(normalizeVerificationCode("123"), "");
  assert.equal(digestsEqual(digest, sameDigest), true);
  assert.equal(digestsEqual(digest, wrongDigest), false);
  assert.equal(createTokenDigest("proof").length, 64);
});

test("email access messages never expose anything except the requested code", () => {
  const romanian = buildVerificationEmail({
    code: "187008",
    language: "ro",
  });
  const english = buildVerificationEmail({
    code: "187008",
    language: "en",
  });

  assert.match(romanian.subject, /confirmare/i);
  assert.match(romanian.text, /187008/);
  assert.match(english.subject, /confirmation/i);
  assert.match(english.text, /187008/);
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
  assert.match(
    indexSource,
    /exports\.requestTwoStepEmailVerification\s*=\s*requestTwoStepEmailVerification/,
  );
  assert.match(
    indexSource,
    /exports\.verifyTwoStepEmailCode\s*=\s*verifyTwoStepEmailCode/,
  );
  assert.match(
    indexSource,
    /exports\.completeTwoStepAccessVerification\s*=\s*completeTwoStepAccessVerification/,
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

test("two-step settings access is bound to the account installation", () => {
  const pageSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.script.js",
  );
  const backendSource = readProjectFile(
    "functions/two_step_verification.functions.js",
  );

  assert.match(
    pageSource,
    /stored\.installationId\s*===\s*identity\.installationId/,
  );
  assert.match(pageSource, /installationId:\s*getSecurityInstallationId\(\)/);
  assert.match(backendSource, /requireAccessInstallationId/);
  assert.match(backendSource, /createInstallationGrantKey/);
  assert.match(backendSource, /installationIdHash/);
  assert.doesNotMatch(pageSource, /loginStartedAt|lastSignInTime/);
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
    "two_step_access_flow_title",
    "two_step_access_email_sent_body",
    "two_step_access_email_reused_body",
    "two_step_email_code_invalid",
    "two_step_method_flow_body",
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
  assert.match(htmlSource, /data-two-step-state="dashboard"/);
  assert.match(htmlSource, /data-two-step-state="flow"/);
  assert.match(pageSource, /root\.dataset\.twoStepPanel = name/);
  assert.match(pageSource, /element\.inert = !isActivePanel/);
  assert.match(pageSource, /is-entering-\$\{transitionDirection\}/);
  assert.match(styleSource, /\.two-step__panel-viewport\s*\{/);
  assert.match(styleSource, /\.two-step__screen\.is-entering-forward/);
  assert.doesNotMatch(styleSource, /settings-subpage-drawer:has\(\.two-step\)/);
  assert.match(styleSource, /width: min\(100%, 960px\)/);
  assert.match(styleSource, /background: var\(--two-step-accent\)/);
  assert.doesNotMatch(styleSource, /--two-step-accent-secondary/);
});

test("two-step access verifies email before password and exposes only real methods", () => {
  const htmlSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.html",
  );
  const pageSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.script.js",
  );
  const languageSource = readProjectFile(
    "frontend/themes/language_manager.script.js",
  );

  const emailScreenIndex = htmlSource.indexOf(
    'data-two-step-screen="access-email"',
  );
  const passwordScreenIndex = htmlSource.indexOf(
    'data-two-step-screen="reauth"',
  );

  assert.ok(emailScreenIndex >= 0);
  assert.ok(passwordScreenIndex > emailScreenIndex);
  assert.match(pageSource, /requestTwoStepEmailVerificationRuntime/);
  assert.match(pageSource, /verifyTwoStepEmailCodeRuntime/);
  assert.match(pageSource, /completeTwoStepAccessVerificationRuntime/);
  assert.match(pageSource, /this\.showScreen\(\s*"reauth",\s*2\s*,?\s*\)/);
  assert.match(htmlSource, /fa-shield-halved/);
  assert.doesNotMatch(htmlSource, /fa-shield-circle-check/);
  assert.doesNotMatch(languageSource, /"two_step_sms_title": "(?:Text message|Mesaj text|SMS sau WhatsApp)"/);
});

test("two-step access avoids duplicate automatic emails and preserves drawer width", () => {
  const pageSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.script.js",
  );
  const styleSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.style.css",
  );

  assert.match(pageSource, /accessAutoRequestAttempted/);
  assert.match(pageSource, /initialOverview\?\.eligible/);
  assert.doesNotMatch(styleSource, /settings-subpage-drawer:has\(\.two-step\)/);
  assert.match(styleSource, /\.two-step__flow\s*\{[\s\S]{0,120}min-height:\s*510px/);
  assert.match(
    styleSource,
    /\.two-step__state\s*\{[\s\S]*?min-height:\s*260px/,
  );
  assert.match(
    styleSource,
    /\.two-step__panel-viewport\s*\{[\s\S]*?overflow:\s*visible/,
  );
  assert.match(
    styleSource,
    /data-two-step-flow-context="access"[\s\S]{0,120}\.two-step__flow-header\s*\{[\s\S]{0,120}text-align:\s*center/,
  );
});

test("two-step email delivery distinguishes a new send from a reused challenge", () => {
  const backendSource = readProjectFile(
    "functions/two_step_verification.functions.js",
  );
  const pageSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.script.js",
  );

  assert.match(backendSource, /deliveryAcceptedCount:\s*delivery\.acceptedCount/);
  assert.match(backendSource, /deliveryMessageIdHash:\s*delivery\.messageIdHash/);
  assert.match(backendSource, /Two-step confirmation email accepted by SMTP/);
  assert.match(backendSource, /Two-step confirmation email request reused/);
  assert.match(backendSource, /deliveryState:\s*reservation\.shouldSend/);
  assert.doesNotMatch(
    backendSource,
    /Two-step confirmation email accepted by SMTP[\s\S]{0,320}\b(?:uid|email),/,
  );
  assert.match(pageSource, /result\.sent[\s\S]*two_step_access_email_reused_body/);
});

test("two-step access confirmation keeps only the centered explanation", () => {
  const pageSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.script.js",
  );
  const styleSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.style.css",
  );

  assert.match(pageSource, /twoStepFlowContext\s*=\s*\n?\s*"access"/);
  assert.doesNotMatch(
    pageSource,
    /currentScreen === "access-email"[\s\S]{0,120}\[data-settings-back\]/,
  );
  assert.match(
    styleSource,
    /data-two-step-flow-context="access"[\s\S]*\.two-step__flow-back/,
  );
  assert.match(
    styleSource,
    /data-two-step-flow-context="access"[\s\S]*text-align:\s*center/,
  );
});

test("two-step email confirmation remains valid for 30 days on the same installation", () => {
  const pageSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.script.js",
  );
  const backendSource = readProjectFile(
    "functions/two_step_verification.functions.js",
  );

  assert.match(pageSource, /TWO_STEP_ACCESS_SESSION_PREFIX/);
  assert.match(pageSource, /TWO_STEP_ACCESS_VALIDITY_MS\s*=\s*30\s*\*/);
  assert.match(pageSource, /sessionStorage\.setItem/);
  assert.match(pageSource, /sessionStorage\.getItem/);
  assert.match(pageSource, /getStoredSecuritySessionContext/);
  assert.match(pageSource, /stored\.sessionId\s*===\s*identity\.sessionId/);
  assert.match(
    pageSource,
    /stored\.installationId\s*===\s*identity\.installationId/,
  );
  assert.match(pageSource, /overview\?\.settingsAccess/);
  assert.match(pageSource, /serverAccess\?\.valid/);
  assert.doesNotMatch(pageSource, /lastSignInTime/);
  assert.match(pageSource, /persistSessionAccess\(/);
  assert.match(pageSource, /restoreSessionAccess\(\)/);
  assert.match(backendSource, /TWO_STEP_ACCESS_GRANT_VALIDITY_MS\s*=\s*30\s*\*/);
  assert.match(backendSource, /deviceGrants/);
  assert.match(backendSource, /if \(existingGrant\.valid\)/);
  assert.match(backendSource, /expiresAt:\s*Timestamp\.fromMillis/);
});

test("removing two-step verification reauthenticates before confirmation", () => {
  const htmlSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.html",
  );
  const pageSource = readProjectFile(
    "frontend/advanced_settings/password_security/two_step_verification/two_step_verification.script.js",
  );

  assert.match(
    pageSource,
    /intent === "remove"[\s\S]{0,900}showScreen\(\s*"reauth",\s*1\s*,?\s*\)/,
  );
  assert.match(
    pageSource,
    /flowIntent === "remove"[\s\S]{0,360}showScreen\(\s*"remove",\s*2\s*,?\s*\)/,
  );
  assert.doesNotMatch(htmlSource, /fa-shield-circle-xmark/);
  assert.match(htmlSource, /two-step__screen-icon--danger[\s\S]{0,120}fa-shield-halved/);
});
