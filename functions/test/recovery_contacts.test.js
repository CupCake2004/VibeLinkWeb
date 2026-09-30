"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  MAX_RECOVERY_CONTACTS,
  REQUIRED_RECOVERY_APPROVALS,
  RECOVERY_CONTACT_COOLDOWN_MS,
  RECOVERY_CONTACT_DECISIONS,
  RECOVERY_CONTACT_STATUSES,
  createProfileUsernameCandidates,
  createRecoveryContactId,
  createUsernameBase,
  isLegacyHashedProfileUsername,
  isUsableRecoveryContact,
  normalizeEmail,
  normalizeRecoveryContactIdentifier,
  normalizeUid,
  normalizeUsername,
  summarizeRecoveryContactDecisions,
} = require("../recovery_contacts.logic");

const projectRoot = path.resolve(__dirname, "..", "..");

function readProjectFile(relativePath) {
  return fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
}

test("recovery contacts use exact normalized VibeLink identities", () => {
  assert.equal(normalizeUsername(" @Mihail.Radu "), "mihail.radu");
  assert.equal(normalizeUsername("two words"), "");
  assert.equal(normalizeUsername("ab"), "");
  assert.equal(normalizeEmail(" Contact@Example.COM "), "contact@example.com");
  assert.equal(normalizeEmail("not-an-email"), "");
  assert.deepEqual(
    normalizeRecoveryContactIdentifier(" Contact@Example.COM "),
    { type: "email", value: "contact@example.com" },
  );
  assert.deepEqual(
    normalizeRecoveryContactIdentifier(" @Mihail.Radu "),
    { type: "username", value: "mihail.radu" },
  );
  assert.equal(normalizeRecoveryContactIdentifier("two words"), null);
  assert.equal(normalizeUid(" owner_uid_123 "), "owner_uid_123");
  assert.equal(normalizeUid("uid with spaces"), "");

  const relationshipId = createRecoveryContactId(
    "owner_uid_123",
    "contact_uid_456",
  );
  assert.match(relationshipId, /^[a-f0-9]{64}$/);
  assert.equal(
    relationshipId,
    createRecoveryContactId("owner_uid_123", "contact_uid_456"),
  );
  assert.equal(createRecoveryContactId("owner_uid_123", "owner_uid_123"), "");
});

test("profile usernames are canonical, stable and collision-safe", () => {
  assert.equal(createUsernameBase(" Mihail Rădu "), "mihailradu");
  assert.equal(createUsernameBase("@@Tudor__Mihai"), "tudor.mihai");
  assert.equal(createUsernameBase("ab"), "");

  const candidates = createProfileUsernameCandidates({
    displayName: "Mihail Rădu",
    email: "mihail@example.com",
    uid: "profile_uid_123456789",
  });

  assert.equal(candidates[0], "mihailradu");
  assert.ok(candidates.length >= 6);
  assert.equal(new Set(candidates).size, candidates.length);
  candidates.forEach((username) => {
    assert.match(username, /^[a-z0-9._]{3,30}$/);
  });
  assert.match(candidates[1], /^mihailradu\d{2}$/);
  assert.match(candidates[2], /^mihailradu\d{4}$/);
  assert.doesNotMatch(candidates.slice(1).join(" "), /\.[a-f0-9]{8,16}(?:\s|$)/);
  assert.equal(isLegacyHashedProfileUsername("mihailradu.3f95892f"), true);
  assert.equal(isLegacyHashedProfileUsername("user.3f95892f12345678"), true);
  assert.equal(isLegacyHashedProfileUsername("mihailradu13"), false);
  assert.equal(
    createProfileUsernameCandidates({
      displayName: "Mihail Rădu",
      preferredUsername: "mihailradu.3f95892f",
      uid: "profile_uid_123456789",
    })[0],
    "mihailradu",
  );
  assert.deepEqual(
    candidates,
    createProfileUsernameCandidates({
      displayName: "Mihail Rădu",
      email: "mihail@example.com",
      uid: "profile_uid_123456789",
    }),
  );
});

test("a newly accepted contact cannot approve recovery during the safety wait", () => {
  const now = Date.now();
  const relationship = {
    status: RECOVERY_CONTACT_STATUSES.ACTIVE,
    ownerUid: "owner_uid_123",
    contactUid: "contact_uid_456",
  };

  assert.equal(isUsableRecoveryContact({
    ...relationship,
    eligibleAt: now + RECOVERY_CONTACT_COOLDOWN_MS,
  }, now), false);
  assert.equal(isUsableRecoveryContact({
    ...relationship,
    eligibleAt: now - 1,
  }, now), true);
});

test("two independent approvals complete a three-contact recovery request", () => {
  assert.equal(MAX_RECOVERY_CONTACTS, 3);
  assert.equal(REQUIRED_RECOVERY_APPROVALS, 2);

  const pending = summarizeRecoveryContactDecisions({
    contact_a_123: RECOVERY_CONTACT_DECISIONS.APPROVED,
    contact_b_456: RECOVERY_CONTACT_DECISIONS.PENDING,
    contact_c_789: RECOVERY_CONTACT_DECISIONS.PENDING,
  }, 3);
  assert.equal(pending.completed, false);
  assert.equal(pending.impossible, false);

  const approved = summarizeRecoveryContactDecisions({
    contact_a_123: RECOVERY_CONTACT_DECISIONS.APPROVED,
    contact_b_456: RECOVERY_CONTACT_DECISIONS.APPROVED,
    contact_c_789: RECOVERY_CONTACT_DECISIONS.REJECTED,
  }, 3);
  assert.equal(approved.completed, true);
  assert.equal(approved.approved, 2);

  const rejected = summarizeRecoveryContactDecisions({
    contact_a_123: RECOVERY_CONTACT_DECISIONS.REJECTED,
    contact_b_456: RECOVERY_CONTACT_DECISIONS.REJECTED,
    contact_c_789: RECOVERY_CONTACT_DECISIONS.PENDING,
  }, 3);
  assert.equal(rejected.completed, false);
  assert.equal(rejected.impossible, true);
});

test("recovery-contact records are server-only, expiring and deletion-aware", () => {
  const rules = readProjectFile("firestore.rules");
  const indexes = readProjectFile("firestore.indexes.json");
  const deletion = readProjectFile("functions/account_deletion.functions.js");

  for (const collection of [
    "account_recovery_contacts",
    "account_recovery_contact_approvals",
    "account_recovery_contact_rate_limits",
  ]) {
    assert.match(
      rules,
      new RegExp(`match /${collection}\\/\\{document=\\*\\*\\} \\{[\\s\\S]*?allow read, write:\\s*if false;`),
    );
    assert.match(deletion, new RegExp(`"${collection}"`));
  }

  assert.match(indexes, /"collectionGroup": "account_recovery_contact_approvals"/);
  assert.match(indexes, /"collectionGroup": "account_recovery_contact_rate_limits"/);
  assert.match(indexes, /"fieldPath": "deleteAfter"/);
});

test("recovery-contact callables are exported and protected actions require recent auth", () => {
  const backend = readProjectFile("functions/recovery_contacts.functions.js");
  const entrypoint = readProjectFile("functions/index.js");

  for (const callable of [
    "ensureProfileUsername",
    "getRecoveryContactsOverview",
    "inviteRecoveryContact",
    "respondToRecoveryContactInvite",
    "removeRecoveryContact",
    "decideRecoveryContactApproval",
  ]) {
    assert.match(entrypoint, new RegExp(`\\b${callable}\\b`));
  }

  assert.match(backend, /requireRecentAuthentication\(request\)/);
  assert.match(backend, /getUserByEmail\(identifier\.value\)/);
  assert.match(backend, /collection\(IDENTITY_INDEX_COLLECTION\)/);
  assert.match(backend, /ensureCanonicalProfileUsername/);
  assert.match(backend, /claimDailyLimit\([\s\S]*?"invite_lookup"/);
  assert.match(backend, /claimDailyLimit\(ownerUid, "invite", INVITE_DAILY_LIMIT\)/);
  assert.match(backend, /claimDailyLimit\(contactUid, "decision", DECISION_DAILY_LIMIT\)/);
  assert.doesNotMatch(backend, /console\.log\([^)]*(password|token|email)/i);
});

test("the profile displays only the canonical username used by account lookup", () => {
  const login = readProjectFile("frontend/login/script.js");
  const profile = readProjectFile("frontend/profil/profil.script.js");
  const runtime = readProjectFile("frontend/profile_identity.runtime.js");
  const backend = readProjectFile("functions/recovery_contacts.functions.js");
  const rules = readProjectFile("firestore.rules");

  assert.match(login, /ensureCurrentProfileUsername/);
  assert.match(profile, /normalizeProfileUsername/);
  assert.doesNotMatch(
    profile,
    /!normalizedUsername\s*\|\|\s*normalizedUsername !== storedUsername/,
  );
  assert.doesNotMatch(
    profile,
    /const fallbackUsername\s*=/,
  );
  assert.match(runtime, /httpsCallable\(functions, "ensureProfileUsername"\)/);
  assert.match(runtime, /isLegacyHashedProfileUsername\(normalizedCurrent\)/);
  assert.match(backend, /transaction\.delete\(previousIndexRef\)/);
  assert.match(
    rules,
    /match \/users_profile\/\{userId\}[\s\S]*?request\.resource\.data\.get\('username', ''\)[\s\S]*?resource\.data\.get\('username', ''\)/,
  );
  assert.match(
    rules,
    /match \/account_identity_index\/\{document=\*\*\}[\s\S]*?allow read, write:\s*if false;/,
  );
});

test("Recovery Contacts preserves the current installation during protected MFA reauthentication", () => {
  const frontend = readProjectFile(
    "frontend/advanced_settings/password_security/recovery_contacts/recovery_contacts.script.js",
  );
  const passwordStart = frontend.indexOf("async submitPassword(event)");
  const passwordEnd = frontend.indexOf("async submitMfa(event)", passwordStart);
  const passwordFlow = frontend.slice(passwordStart, passwordEnd);
  const mfaStart = passwordEnd;
  const mfaEnd = frontend.indexOf("handleAction(button)", mfaStart);
  const mfaFlow = frontend.slice(mfaStart, mfaEnd);

  assert.match(frontend, /setSecuritySessionReplacementInProgress/);
  assert.match(frontend, /syncSecuritySession\(user, \{ force: true \}\)/);
  assert.ok(
    passwordFlow.indexOf("setSecuritySessionReplacementInProgress(true)") <
      passwordFlow.indexOf("reauthenticateWithCredential"),
  );
  assert.match(passwordFlow, /refreshSecuritySessionAfterProtectedAction\(\)/);
  assert.match(mfaFlow, /refreshSecuritySessionAfterProtectedAction\(\)/);
  assert.match(
    frontend,
    /sessionRefreshPromise === refreshPromise[\s\S]*setSecuritySessionReplacementInProgress\(false\)/,
  );
});

test("recovery approvals and the case transition are committed atomically", () => {
  const recovery = readProjectFile("functions/account_recovery.functions.js");
  const branchStart = recovery.indexOf("const selectAccountRecoveryIdentityMethod");
  const branchEnd = recovery.indexOf("const listAccountRecoveryReviewQueue", branchStart);
  const branch = recovery.slice(branchStart, branchEnd);
  const writePosition = branch.indexOf("writeRecoveryContactApprovals(batch");
  const commitPosition = branch.indexOf("await batch.commit()");
  const notifyPosition = branch.indexOf("await notifyRecoveryContactCaseStarted(");

  assert.ok(writePosition >= 0);
  assert.ok(commitPosition > writePosition);
  assert.ok(notifyPosition > commitPosition);
});

test("Recovery Contacts is routed through Settings and the adaptive public flow", () => {
  const settings = readProjectFile("frontend/settings/settings.script.js");
  const passwordSecurity = readProjectFile(
    "frontend/advanced_settings/password_security/password_security.html",
  );
  const recoveryMethods = readProjectFile(
    "frontend/advanced_settings/password_security/recovery_methods/recovery_methods.html",
  );
  const publicRecovery = readProjectFile("frontend/login/account_recovery.script.js");

  assert.match(settings, /recovery_contacts:[\s\S]*initRecoveryContacts/);
  assert.match(settings, /recovery_contacts:[\s\S]*destroyRecoveryContacts/);
  assert.match(passwordSecurity, /data-settings-target="recovery_contacts"/);
  assert.match(recoveryMethods, /data-recovery-settings-action="open-contacts"/);
  assert.match(publicRecovery, /\[\s*"recovery_contacts",[\s\S]*?recovery_identity_contacts_title/);
  assert.match(publicRecovery, /recovery_review_pending_contacts_body/);
});

test("Recovery Contacts uses global theme tokens and complete EN/RO translations", () => {
  const html = readProjectFile(
    "frontend/advanced_settings/password_security/recovery_contacts/recovery_contacts.html",
  );
  const script = readProjectFile(
    "frontend/advanced_settings/password_security/recovery_contacts/recovery_contacts.script.js",
  );
  const style = readProjectFile(
    "frontend/advanced_settings/password_security/recovery_contacts/recovery_contacts.style.css",
  );
  const language = readProjectFile("frontend/themes/language_manager.script.js");
  const keys = new Set([
    ...Array.from(html.matchAll(/data-i18n(?:-placeholder|-aria-label)?="([a-z0-9_]+)"/g), (match) => match[1]),
    ...Array.from(script.matchAll(/"(recovery_contacts_[a-z0-9_]+)"/g), (match) => match[1]),
  ]);

  assert.match(style, /var\(--nav-icon-active/);
  assert.match(style, /var\(--status-safe\)/);
  assert.match(style, /var\(--status-danger\)/);
  assert.doesNotMatch(style, /#[0-9a-f]{3,8}/i);

  keys.forEach((key) => {
    const occurrences = language.match(new RegExp(`"${key}"`, "g")) || [];
    assert.ok(occurrences.length >= 2, `Missing EN/RO translation for ${key}`);
  });
});

test("recovery contact security events have localized delivery messages", () => {
  const engine = readProjectFile("functions/security_alert_engine.js");
  const messages = JSON.parse(readProjectFile("functions/security_alert_messages.json"));
  const eventKeys = [
    "recovery_contact_invited",
    "recovery_contact_accepted",
    "recovery_contact_removed",
    "recovery_contact_approval_requested",
    "recovery_contacts_approved",
  ];

  eventKeys.forEach((eventKey) => {
    assert.match(engine, new RegExp(eventKey.toUpperCase()));
    assert.ok(messages.en?.events?.[eventKey], `Missing English alert ${eventKey}`);
    assert.ok(messages.ro?.events?.[eventKey], `Missing Romanian alert ${eventKey}`);
  });
});
