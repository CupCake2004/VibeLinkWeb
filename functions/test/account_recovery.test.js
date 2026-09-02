"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  ACCOUNT_RECOVERY_STATES,
  createRecoveryCodes,
  createSecureDigest,
  digestsEqual,
  filterRecoveryMethodsForReason,
  maskEmailAddress,
  maskPhoneNumber,
  normalizeEmailCode,
  normalizeRecoveryCode,
  normalizeRecoveryIdentifier,
  normalizeRecoveryReason,
  requiresIdentityVerificationForReason,
  serializeRecoveryMethods,
  serializeIdentityRecoveryMethods,
  shouldResetMfaAfterRecovery,
  validateNewPassword,
} = require("../account_recovery.logic");

const {
  getRecoveryProviderAvailability,
  normalizeE164,
  verifyPersonaWebhookSignature,
} = require("../account_recovery.providers");

const projectRoot = path.resolve(__dirname, "..", "..");

function readProjectFile(relativePath) {
  return fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
}

test("recovery identifiers are normalized without accepting ambiguous input", () => {
  assert.deepEqual(normalizeRecoveryIdentifier(" Mihail@Example.COM "), {
    type: "email",
    value: "mihail@example.com",
  });
  assert.deepEqual(normalizeRecoveryIdentifier("+40 722 123 456"), {
    type: "phone",
    value: "+40722123456",
  });
  assert.deepEqual(normalizeRecoveryIdentifier("@Mihail.Radu"), {
    type: "username",
    value: "mihail.radu",
  });
  assert.equal(normalizeRecoveryIdentifier("not valid input").type, "invalid");
});

test("recovery destinations are masked before they reach the client", () => {
  const email = maskEmailAddress("mihail.radu@example.com");
  const phone = maskPhoneNumber("+40722123456");

  assert.match(email, /^m.+u@example\.com$/);
  assert.doesNotMatch(email, /mihail\.radu/);
  assert.equal(phone.endsWith("456"), true);
  assert.doesNotMatch(phone, /40722123/);
});

test("offline recovery codes have a stable single-use input format", () => {
  const codes = createRecoveryCodes(10);

  assert.equal(codes.length, 10);
  assert.equal(new Set(codes).size, 10);
  codes.forEach((code) => assert.match(code, /^VLNK-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/));
  assert.equal(normalizeRecoveryCode(codes[0]), codes[0].replaceAll("-", ""));
  assert.equal(normalizeEmailCode("187 008"), "187008");
  assert.equal(normalizeEmailCode("123"), "");
});

test("recovery secrets are compared safely and password rules match the UI", () => {
  const digest = createSecureDigest("secret-value", "case", "token");
  const same = createSecureDigest("secret-value", "case", "token");
  const different = createSecureDigest("secret-value", "case", "other");

  assert.equal(digestsEqual(digest, same), true);
  assert.equal(digestsEqual(digest, different), false);
  assert.equal(validateNewPassword("Short1").valid, false);
  assert.equal(validateNewPassword("A-long-password-2026").valid, true);
});

test("only verified, implemented recovery methods are exposed", () => {
  const methods = serializeRecoveryMethods({
    userRecord: {
      email: "mihail@example.com",
      emailVerified: true,
      phoneNumber: "+40722123456",
      multiFactor: { enrolledFactors: [{ factorId: "totp" }] },
    },
    recoveryCodesRemaining: 4,
  });

  assert.deepEqual(methods.map((method) => method.id), ["email", "recovery_code"]);
  assert.doesNotMatch(JSON.stringify(methods), /sms|whatsapp|video_selfie|identity_document/);
  assert.deepEqual(
    filterRecoveryMethodsForReason(methods, "lost_email_or_device").map(
      (method) => method.id,
    ),
    ["recovery_code"],
  );
  assert.deepEqual(
    filterRecoveryMethodsForReason(methods, "lost_authenticator"),
    [],
  );
  assert.deepEqual(
    filterRecoveryMethodsForReason(methods, "account_information_changed"),
    [],
  );
  assert.deepEqual(
    filterRecoveryMethodsForReason(methods, "account_hacked").map(
      (method) => method.id,
    ),
    ["email", "recovery_code"],
  );
  assert.equal(
    normalizeRecoveryReason("lost_email_or_phone"),
    "lost_email_or_device",
  );
  assert.equal(
    requiresIdentityVerificationForReason("lost_authenticator"),
    true,
  );
});

test("MFA is reset only after strong recovery for a compromised or lost factor", () => {
  assert.equal(shouldResetMfaAfterRecovery({
    reason: "lost_authenticator",
    selectedMethod: "recovery_contacts",
  }), true);
  assert.equal(shouldResetMfaAfterRecovery({
    reason: "account_information_changed",
    selectedMethod: "trusted_session",
  }), true);
  assert.equal(shouldResetMfaAfterRecovery({
    reason: "account_hacked",
    selectedMethod: "recovery_contacts",
  }), true);
  assert.equal(shouldResetMfaAfterRecovery({
    reason: "lost_authenticator",
    selectedMethod: "email",
  }), false);
  assert.equal(shouldResetMfaAfterRecovery({
    reason: "forgot_password",
    selectedMethod: "recovery_contacts",
  }), false);
});

test("configured phone and identity adapters are exposed without leaking contact data", () => {
  const adapters = getRecoveryProviderAvailability({
    hasPhone: true,
    hasTrustedSession: true,
    config: {
      twilioEnabled: true,
      twilioAccountSid: `AC${"a".repeat(32)}`,
      twilioServiceSid: `VA${"b".repeat(32)}`,
      twilioAuthToken: "a-secure-test-token",
      whatsappEnabled: true,
      personaEnabled: true,
      personaApiKey: "persona-test-key-value",
      personaEnvironmentId: "env_test123",
      personaSelfieTemplateId: "itmpl_selfie123",
      personaDocumentTemplateId: "itmpl_document123",
      manualReviewEnabled: true,
    },
  });
  const methods = serializeRecoveryMethods({
    userRecord: {
      email: "mihail@example.com",
      emailVerified: true,
      phoneNumber: "+40722123456",
    },
    adapters,
  });
  const identityMethods = serializeIdentityRecoveryMethods(adapters);

  assert.deepEqual(methods.map((method) => method.id), ["email", "sms", "whatsapp"]);
  assert.equal(methods[1].destination.endsWith("456"), true);
  assert.doesNotMatch(JSON.stringify(methods), /40722123/);
  assert.deepEqual(
    identityMethods.filter((method) => method.available).map((method) => method.id),
    ["trusted_session", "video_selfie", "identity_document", "manual_review"],
  );
  assert.equal(normalizeE164("+40 722 123 456"), "+40722123456");
});

test("Persona webhook signatures are timestamped and checked against the raw body", () => {
  const crypto = require("node:crypto");
  const secret = "persona-webhook-secret";
  const timestamp = 1_787_500_000;
  const rawBody = Buffer.from('{"data":{"id":"evt_test"}}');
  const signature = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.`)
    .update(rawBody)
    .digest("hex");

  assert.equal(verifyPersonaWebhookSignature({
    rawBody,
    signatureHeader: `t=${timestamp},v1=${signature}`,
    secret,
    nowSeconds: timestamp + 30,
  }), true);
  assert.equal(verifyPersonaWebhookSignature({
    rawBody: Buffer.from("changed"),
    signatureHeader: `t=${timestamp},v1=${signature}`,
    secret,
    nowSeconds: timestamp + 30,
  }), false);
});

test("the adaptive state model contains identity and mandatory secure-account branches", () => {
  assert.equal(new Set(Object.values(ACCOUNT_RECOVERY_STATES)).size, 22);
  assert.equal(ACCOUNT_RECOVERY_STATES.ACCOUNT_LOOKUP, "account_lookup");
  assert.equal(ACCOUNT_RECOVERY_STATES.IDENTITY_METHOD_SELECTION, "identity_method_selection");
  assert.equal(ACCOUNT_RECOVERY_STATES.REVIEW_PENDING, "review_pending");
  assert.equal(ACCOUNT_RECOVERY_STATES.CONTACT_INFORMATION_REVIEW, "contact_information_review");
  assert.equal(ACCOUNT_RECOVERY_STATES.SESSION_DEVICE_REVIEW, "session_device_review");
  assert.equal(ACCOUNT_RECOVERY_STATES.RECOVERY_COMPLETED, "recovery_completed");
});

test("backend recovery cases hash secrets, rate-limit starts and revoke sessions", () => {
  const source = readProjectFile("functions/account_recovery.functions.js");

  assert.match(source, /ACCOUNT_RECOVERY_RATE_LIMITS/);
  assert.match(source, /RATE_LIMIT_MAX_STARTS/);
  assert.match(source, /caseTokenHash:\s*createCaseTokenHash/);
  assert.match(source, /emailCodeHash:\s*createEmailCodeHash/);
  assert.match(source, /createRecoveryCodeHash/);
  assert.match(source, /transaction\.get\(caseRef\)/);
  assert.match(source, /transaction\.update\(settingsRef/);
  assert.match(source, /transaction\.set\(caseRef/);
  assert.match(source, /requireRecentAuthentication/);
  assert.match(source, /getAuth\(\)\.revokeRefreshTokens/);
  assert.match(source, /revokedReason:\s*"account_recovery"/);
  assert.match(source, /ACCOUNT_RECOVERY_ENFORCE_APP_CHECK/);
  assert.match(source, /codes:\s*storedCodes/);
  assert.match(source, /mergeFields:[\s\S]*?"codes"/);
  assert.match(source, /authUpdate\.multiFactor\s*=\s*\{\s*enrolledFactors:\s*\[\]\s*\}/);
  assert.match(source, /synchronizeMfaResetState/);
  assert.match(source, /TWO_STEP_DISABLED/);
});

test("unlaunched recovery providers stay unavailable in the MVP", () => {
  const backend = readProjectFile("functions/account_recovery.functions.js");
  const environment = readProjectFile("functions/.env.vibelink3-888ba");
  const frontend = readProjectFile("frontend/login/account_recovery.script.js");

  assert.match(backend, /sms:\s*false/);
  assert.match(backend, /whatsapp:\s*false/);
  assert.match(backend, /videoSelfie:\s*false/);
  assert.match(backend, /identityDocument:\s*false/);
  assert.match(environment, /ACCOUNT_RECOVERY_MANUAL_REVIEW_ENABLED=false/);
  assert.match(frontend, /availableDefinitions\s*=\s*definitions\.filter/);
});

test("all recovery callables and cleanup are exported", () => {
  const source = readProjectFile("functions/index.js");
  const names = [
    "startAccountRecovery",
    "updateAccountRecoveryReason",
    "selectAccountRecoveryMethod",
    "verifyAccountRecoveryMethod",
    "completeAccountRecoveryPassword",
    "getAccountRecoveryFollowup",
    "completeAccountRecoveryFollowup",
    "getRecoveryMethodsOverview",
    "regenerateRecoveryCodes",
    "disableRecoveryCodes",
    "cleanupAccountRecoveryCases",
    "selectAccountRecoveryIdentityMethod",
    "getAccountRecoveryCaseStatus",
    "getTrustedSessionRecoveryRequests",
    "decideTrustedSessionRecovery",
    "listAccountRecoveryReviewQueue",
    "reviewAccountRecoveryCase",
  ];

  names.forEach((name) => {
    assert.match(source, new RegExp(`exports\\.${name}\\s*=\\s*${name}`));
  });
});

test("manual recovery review is role-gated and reports the result by email", () => {
  const source = readProjectFile("functions/account_recovery.functions.js");

  assert.match(source, /claims\.accountRecoveryReviewer !== true/);
  assert.match(source, /listAccountRecoveryReviewQueue = onCall/);
  assert.match(source, /\.where\("status", "==", "pending"\)/);
  assert.match(source, /reviewAccountRecoveryCase = onCall\(\s*reviewerCallableOptions/);
  assert.match(source, /sendRecoveryReviewEmail/);
  assert.match(source, /account-recovery-review/);
});

test("login uses five adaptive containers and no Firebase reset-email shortcut", () => {
  const html = readProjectFile("frontend/login/index.html");
  const login = readProjectFile("frontend/login/script.js");
  const recovery = readProjectFile("frontend/login/account_recovery.script.js");
  const containers = html.match(/data-recovery-container=/g) || [];

  assert.equal(containers.length, 5);
  assert.match(recovery, /createAccountRecoveryController/);
  assert.match(recovery, /vibelink_account_recovery_followup/);
  assert.match(recovery, /completeAccountRecoveryFollowup/);
  assert.match(recovery, /onAccountMismatch/);
  assert.match(login, /resumeAfterSignIn/);
  assert.doesNotMatch(login, /sendPasswordResetEmail/);
});

test("password reset and advanced account recovery have separate entry paths", () => {
  const html = readProjectFile("frontend/login/index.html");
  const login = readProjectFile("frontend/login/script.js");
  const recovery = readProjectFile("frontend/login/account_recovery.script.js");
  const backend = readProjectFile("functions/account_recovery.functions.js");

  assert.match(html, /id="account-access-btn"/);
  assert.match(login, /account-access-btn[\s\S]*mode:\s*"account-access"/);
  assert.match(recovery, /entryMode === "account-access"[\s\S]*renderReason\(\)/);
  assert.match(recovery, /methods\.length > 1[\s\S]*recovery_other_direct_method/);
  assert.match(recovery, /recovery_cant_access_methods/);
  assert.match(recovery, /recovery_identity_video_title/);
  assert.match(recovery, /recovery_identity_document_title/);
  assert.match(recovery, /recovery_identity_manual_title/);
  assert.match(backend, /ACCOUNT_RECOVERY_STATES\.IDENTITY_METHOD_SELECTION/);
  assert.match(backend, /requiresIdentityVerificationForReason/);
});

test("preventive Recovery and Access settings are routed and synchronized", () => {
  const settings = readProjectFile("frontend/settings/settings.script.js");
  const page = readProjectFile(
    "frontend/advanced_settings/password_security/recovery_methods/recovery_methods.script.js",
  );
  const backend = readProjectFile("functions/account_recovery.functions.js");

  assert.match(settings, /recovery_methods:[\s\S]*initRecoveryMethods/);
  assert.match(settings, /recovery_methods:[\s\S]*destroyRecoveryMethods/);
  assert.match(page, /recoveryMethodsRevision/);
  assert.match(page, /onSnapshot/);
  assert.match(page, /container\?\.querySelector\?\.\("#recovery-methods"\)/);
  assert.match(
    page,
    /configuredCount = \[emailReady, codesReady, phoneReady, contactsReady\]/,
  );
  assert.match(page, /setSecuritySessionReplacementInProgress/);
  assert.match(page, /syncSecuritySession/);
  assert.match(backend, /recoveryMethodsRevision:\s*FieldValue\.increment\(1\)/);
  assert.match(page, /user\?\.isAnonymous \? "guest" : "error"/);
});

test("Recovery and Access uses the responsive themed grid and shared tooltip", () => {
  const html = readProjectFile(
    "frontend/advanced_settings/password_security/recovery_methods/recovery_methods.html",
  );
  const style = readProjectFile(
    "frontend/advanced_settings/password_security/recovery_methods/recovery_methods.style.css",
  );

  assert.match(html, /advanced-settings-tooltip__button/);
  assert.match(html, /advanced-settings-tooltip__bubble/);
  assert.match(html, /class="fa-solid fa-info"/);
  assert.match(html, /data-recovery-settings-state="guest"/);
  assert.match(html, /data-recovery-settings-action="open-email"/);
  assert.doesNotMatch(html, /fa-circle-info/);
  assert.match(
    style,
    /\.recovery-methods__content\s*\{[\s\S]*?display:\s*grid[\s\S]*?gap:\s*15px/,
  );
  assert.match(
    style,
    /\.recovery-methods__grid\s*\{[\s\S]*?grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/,
  );
  assert.match(
    style,
    /\.recovery-methods__card\s*\{[\s\S]*?background:\s*var\(--recovery-surface\)/,
  );
  assert.match(style, /@media \(max-width:\s*760px\)/);
  assert.doesNotMatch(style, /--recovery-soft:\s*color-mix\([^;]*--input-bg/);
});

test("recovery-code generation avoids duplicate session round trips and overlapping dialogs", () => {
  const page = readProjectFile(
    "frontend/advanced_settings/password_security/recovery_methods/recovery_methods.script.js",
  );
  const protectedActionStart = page.indexOf("async continueProtectedAction");
  const protectedActionEnd = page.indexOf("async submitPassword", protectedActionStart);
  const protectedAction = page.slice(protectedActionStart, protectedActionEnd);
  const openCodesPosition = protectedAction.indexOf("this.openCodesDialog()");
  const hideConfirmationPosition = protectedAction.indexOf("this.elements.dialog.hidden = true");

  assert.doesNotMatch(protectedAction, /getIdToken\(true\)/);
  assert.ok(hideConfirmationPosition >= 0);
  assert.ok(hideConfirmationPosition < openCodesPosition);
  assert.match(page, /Generating codes…/);
  assert.match(page, /sessionRefreshPromise/);
  assert.match(page, /!this\.resolver && !this\.sessionRefreshPromise/);
});

test("recovery-code confirmation has no clipped tinted backdrop", () => {
  const style = readProjectFile(
    "frontend/advanced_settings/password_security/recovery_methods/recovery_methods.style.css",
  );
  const dialogStart = style.indexOf(".recovery-methods__dialog {");
  const dialogEnd = style.indexOf("}", dialogStart);
  const dialogRule = style.slice(dialogStart, dialogEnd);

  assert.match(dialogRule, /background:\s*transparent/);
  assert.match(dialogRule, /backdrop-filter:\s*none/);
});

test("recovery case internals are inaccessible through Firestore clients", () => {
  const rules = readProjectFile("firestore.rules");

  for (const collection of [
    "account_recovery_cases",
    "account_recovery_settings",
    "account_recovery_rate_limits",
    "account_recovery_review_queue",
    "account_identity_index",
  ]) {
    assert.match(
      rules,
      new RegExp(`match /${collection}\\/\\{document=\\*\\*\\} \\{[\\s\\S]*?allow read, write:\\s*if false;`),
    );
  }
});

test("all recovery UI strings are available in English and Romanian", () => {
  const language = readProjectFile("frontend/themes/language_manager.script.js");
  const sources = [
    readProjectFile("frontend/login/account_recovery.script.js"),
    readProjectFile("frontend/advanced_settings/password_security/recovery_methods/recovery_methods.html"),
    readProjectFile("frontend/advanced_settings/password_security/recovery_methods/recovery_methods.script.js"),
  ].join("\n");
  const keys = new Set([
    ...Array.from(
      sources.matchAll(/recovery_(?!_)(?:methods_)?[a-z_]+/g),
      (match) => match[0],
    ),
  ]);

  keys.delete("recovery_methods_overview");
  keys.delete("recovery_followup");
  keys.delete("recovery_code");
  keys.delete("recovery_contacts");

  keys.forEach((key) => {
    const occurrences = language.match(new RegExp(`"${key}"`, "g")) || [];
    assert.ok(occurrences.length >= 2, `Missing EN/RO translation for ${key}`);
  });
});
