"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const projectRoot = path.resolve(__dirname, "..", "..");

function readProjectFile(relativePath) {
  return fs.readFileSync(
    path.join(projectRoot, relativePath),
    "utf8",
  );
}

test("deactivation stays reversible and revokes every active session", () => {
  const source = readProjectFile(
    "functions/account_lifecycle.functions.js",
  );

  assert.match(source, /status:\s*"deactivated"/);
  assert.match(source, /revokeActiveLoginSessions\(uid\)/);
  assert.match(source, /revokeRefreshTokens\(uid\)/);
  assert.match(
    source,
    /revokedReason = ACCOUNT_DEACTIVATED_PUSH_REASON/,
  );
  assert.doesNotMatch(source, /updateUser\([^)]*disabled:\s*true/s);
});

test("deactivation silences presence, push, public content and transient chats", () => {
  const lifecycle = readProjectFile(
    "functions/account_lifecycle.functions.js",
  );
  const home = readProjectFile("frontend/home/home.script.js");
  const app = readProjectFile("frontend/app/app.script.js");
  const feed = readProjectFile("frontend/app_feed/app_feed.script.js");
  const indexes = JSON.parse(readProjectFile("firestore.indexes.json"));

  assert.match(lifecycle, /setRealtimeAccountDeactivation\(uid, true\)/);
  assert.match(lifecycle, /pauseSecurityPushEndpoints\(uid\)/);
  assert.match(lifecycle, /setPublicContentDeactivationState\(uid, true\)/);
  assert.match(lifecycle, /closeTransientAccountActivity\(uid\)/);
  assert.match(lifecycle, /status:\s*"paused"/);
  assert.match(
    lifecycle,
    /pausedReason = ACCOUNT_DEACTIVATED_PUSH_REASON[\s\S]*pausedReason,/,
  );
  assert.match(lifecycle, /status:\s*"ended"/);
  assert.match(
    lifecycle,
    /endedReason = ACCOUNT_DEACTIVATED_PUSH_REASON[\s\S]*endedReason,/,
  );
  assert.match(home, /status\/\$\{presenceUid\}\/accountDeactivated/);
  assert.match(home, /await this\.clearRealPresence\(\)[\s\S]*await signOut\(auth\)/);
  assert.match(
    home,
    /accountDeactivated === true[\s\S]*continue;/,
  );
  assert.match(home, /clearCurrentConnection/);
  assert.match(app, /user_account_lifecycle/);
  assert.match(app, /startAccountLifecycleWatch\(user\)/);
  assert.match(
    app,
    /'deactivated'[\s\S]*'pending_deletion'[\s\S]*closeRestrictedAccountSession/,
  );
  assert.match(feed, /data\.authorAccountDeactivated === true/);
  assert.match(feed, /comment\.authorAccountDeactivated !== true/);
  assert.ok(
    indexes.fieldOverrides.some(
      (entry) =>
        entry.collectionGroup === "comments" &&
        entry.fieldPath === "authorId",
    ),
  );
});

test("deactivated accounts are denied by Firestore and protected backends", () => {
  const rules = readProjectFile("firestore.rules");
  const guard = readProjectFile("functions/account_state_guard.js");
  const engine = readProjectFile("functions/security_alert_engine.js");
  const delivery = readProjectFile("functions/security_alert_delivery.js");
  const functionsIndex = readProjectFile("functions/index.js");

  assert.match(rules, /function isAccountActive\(userId\)/);
  assert.match(
    rules,
    /function isAuthenticated\(\)[\s\S]*isAccountActive\(request\.auth\.uid\)/,
  );
  assert.equal((rules.match(/request\.auth != null/g) || []).length, 1);
  assert.match(
    rules,
    /match \/notifications\/\{notificationId\}[\s\S]*isAccountActive\([\s\S]*request\.resource\.data\.userId/,
  );
  assert.match(guard, /reason:\s*"account_deactivated"/);
  assert.match(
    engine,
    /securityAlertAllowedWhileDeactivated\(type\)[\s\S]*suppressed:\s*true/,
  );
  assert.match(
    delivery,
    /suppressionReason:\s*"account_deactivated"/,
  );
  assert.match(functionsIndex, /requireActiveAuthenticatedRequest\(request\)/);
  assert.match(functionsIndex, /isAccountDeactivated\(after\.userId\)/);
});

test("reactivation restores only services paused by account deactivation", () => {
  const lifecycle = readProjectFile(
    "functions/account_lifecycle.functions.js",
  );

  assert.match(lifecycle, /setRealtimeAccountDeactivation\(uid, false\)/);
  assert.match(lifecycle, /restoreSecurityPushEndpoints\(uid\)/);
  assert.match(lifecycle, /setPublicContentDeactivationState\(uid, false\)/);
  assert.match(lifecycle, /database\.runTransaction/);
  assert.match(
    lifecycle,
    /if \(!changed\)[\s\S]*changed:\s*false/,
  );
  assert.match(
    lifecycle,
    /where\([\s\S]*"pausedReason"[\s\S]*ACCOUNT_DEACTIVATED_PUSH_REASON/,
  );
  assert.match(lifecycle, /pausedReason:\s*FieldValue\.delete\(\)/);
});

test("completed deactivation creates a mandatory Brevo security delivery", () => {
  const lifecycle = readProjectFile(
    "functions/account_lifecycle.functions.js",
  );
  const engine = readProjectFile("functions/security_alert_engine.js");
  const delivery = readProjectFile("functions/security_alert_delivery.js");
  const messages = JSON.parse(
    readProjectFile("functions/security_alert_messages.json"),
  );

  assert.match(
    lifecycle,
    /ACCOUNT_DEACTIVATION_REQUESTED[\s\S]*recipientOverrides:[\s\S]*revokedSessionCount/,
  );
  assert.match(
    engine,
    /\[SECURITY_ALERT_TYPES\.ACCOUNT_DEACTIVATION_REQUESTED\]:\s*\{[\s\S]*?required:\s*true/,
  );
  assert.match(
    delivery,
    /const secureUrl = getReviewUrl\(alert\.alertId, "secure"\)/,
  );
  assert.match(
    delivery,
    /dictionary\.emailSecureButton[\s\S]*secureUrl/,
  );
  assert.equal(
    messages.en.events.account_deactivation_requested.title,
    "Account deactivated",
  );
  assert.equal(
    messages.ro.events.account_deactivation_requested.title,
    "Cont dezactivat",
  );
  assert.doesNotMatch(
    messages.en.events.account_deactivation_requested.body,
    /request/i,
  );
  assert.doesNotMatch(
    messages.ro.events.account_deactivation_requested.body,
    /solicit/i,
  );
});

test("account lifecycle mutations require authentication and protected confirmation", () => {
  const source = readProjectFile(
    "functions/account_lifecycle.functions.js",
  );

  const deactivateStart = source.indexOf("const deactivateAccount = onCall");
  const reactivateStart = source.indexOf("const reactivateAccount = onCall");

  assert.ok(deactivateStart > 0);
  assert.ok(reactivateStart > deactivateStart);
  assert.match(
    source.slice(deactivateStart, reactivateStart),
    /requireAuthenticatedUid\(request\)[\s\S]*verifyPasswordWithIdentityPlatform/,
  );
  assert.match(
    source.slice(reactivateStart),
    /requireAuthenticatedUid\(request\)[\s\S]*requireRecentAuthentication\(request\)/,
  );
});

test("deactivation verifies the password first factor without requiring MFA", () => {
  const source = readProjectFile(
    "functions/account_lifecycle.functions.js",
  );
  const deactivateStart = source.indexOf("const deactivateAccount = onCall");
  const reactivateStart = source.indexOf("const reactivateAccount = onCall");
  const deactivateSource = source.slice(deactivateStart, reactivateStart);

  assert.match(source, /accounts:signInWithPassword/);
  assert.match(source, /data\.mfaPendingCredential/);
  assert.match(deactivateSource, /password:\s*request\.data\?\.password/);
  assert.doesNotMatch(deactivateSource, /requireRecentAuthentication\(request\)/);
});

test("clients can read but cannot forge lifecycle state", () => {
  const rules = readProjectFile("firestore.rules");
  const lifecycleRules = rules.slice(
    rules.indexOf("match /user_account_lifecycle/{userId}"),
    rules.indexOf("match /account_deletion_requests/{userId}"),
  );

  assert.match(
    lifecycleRules,
    /allow read:[\s\S]*isSignedIn\(\)[\s\S]*request\.auth\.uid == userId/,
  );
  assert.match(
    lifecycleRules,
    /allow create, update, delete:[\s\S]*if false/,
  );
});

test("deactivation UI sends the password only to the protected backend call", () => {
  const source = readProjectFile(
    "frontend/advanced_settings/account_ownership/deactivation/deactivation.script.js",
  );
  const callableAt = source.indexOf(
    "await deactivateAccountRuntime",
  );
  const presenceAt = source.indexOf(
    "await clearCurrentPresence()",
  );
  const signOutAt = source.indexOf("await signOut(auth)");

  assert.ok(callableAt > 0);
  assert.ok(presenceAt > callableAt);
  assert.ok(signOutAt > presenceAt);
  assert.match(source, /deactivateAccountRuntime\(\{[\s\S]*password,/);
  assert.match(
    source,
    /authUnsubscribe\?\.\(\);[\s\S]*await clearCurrentPresence\(\)[\s\S]*await signOut\(auth\)/,
  );
  assert.match(source, /!currentUser && !isSubmitting/);
  assert.doesNotMatch(source, /multi-factor-auth-required/);
  assert.doesNotMatch(source, /reauthenticateWithCredential/);
});

test("lifecycle toasts use icons available in Font Awesome Free", () => {
  const source = readProjectFile(
    "frontend/notifications/notification_runtime.script.js",
  );

  assert.match(source, /success:\s*'fa-solid fa-circle-check'/);
  assert.match(source, /error:\s*'fa-solid fa-circle-exclamation'/);
  assert.match(source, /warning:\s*'fa-solid fa-triangle-exclamation'/);
  assert.match(source, /info:\s*'fa-solid fa-circle-info'/);
  assert.match(source, /productUpdates:\s*'fa-solid fa-bullhorn'/);
  assert.doesNotMatch(source, /fa-solid fa-sparkles/);
});

test("deletion requests use protected backend calls instead of client writes", () => {
  const source = readProjectFile(
    "frontend/advanced_settings/account_ownership/deletion/deletion.script.js",
  );
  const submitStart = source.indexOf(
    "async function submitDeletionRequest",
  );
  const cancelStart = source.indexOf(
    "async function cancelDeletionRequest",
  );
  const submitSource = source.slice(submitStart, cancelStart);

  assert.match(
    submitSource,
    /await requestAccountDeletion\(\{[\s\S]*password:/,
  );
  assert.doesNotMatch(source, /runTransaction/);
  assert.doesNotMatch(source, /reauthenticateWithCredential/);
  assert.match(source, /await cancelAccountDeletion\(\{/);
});

test("advanced account actions do not duplicate operational errors inline", () => {
  const deletion = readProjectFile(
    "frontend/advanced_settings/account_ownership/deletion/deletion.script.js",
  );
  const changePassword = readProjectFile(
    "frontend/advanced_settings/password_security/change_password/change_password.script.js",
  );

  const deletionSubmitStart = deletion.indexOf(
    "async function submitDeletionRequest",
  );
  const deletionCancelStart = deletion.indexOf(
    "async function cancelDeletionRequest",
  );
  const deletionSubmit = deletion.slice(
    deletionSubmitStart,
    deletionCancelStart,
  );

  const passwordCatchStart = changePassword.indexOf(
    'console.error("Password update failed."',
  );
  const passwordCatchEnd = changePassword.indexOf(
    "} finally {",
    passwordCatchStart,
  );
  const passwordCatch = changePassword.slice(
    passwordCatchStart,
    passwordCatchEnd,
  );

  assert.match(deletionSubmit, /clearFormError\(\);[\s\S]*showToast\(/);
  assert.doesNotMatch(deletionSubmit, /showFormError\(message\)/);
  assert.doesNotMatch(deletion, /showPageError\(/);
  assert.match(
    deletion,
    /function showSignedOutState\(\)[\s\S]*clearFormError\(\)[\s\S]*updateAvailabilityTooltip\(\)/,
  );
  assert.doesNotMatch(
    deletion.slice(
      deletion.indexOf("function showSignedOutState"),
      deletion.indexOf("function handleAuthenticatedUser"),
    ),
    /showToast\(|window\.location\.replace/,
  );
  assert.match(passwordCatch, /clearError\(\);[\s\S]*showToast\(/);
  assert.doesNotMatch(passwordCatch, /showError\(/);
});

test("anonymous ownership screens stay blocked without inline errors or broken redirects", () => {
  const deactivation = readProjectFile(
    "frontend/advanced_settings/account_ownership/deactivation/deactivation.script.js",
  );
  const deletion = readProjectFile(
    "frontend/advanced_settings/account_ownership/deletion/deletion.script.js",
  );
  const language = readProjectFile(
    "frontend/themes/language_manager.script.js",
  );

  assert.match(deactivation, /currentUser = user && !user\.isAnonymous \? user : null/);
  assert.match(
    deactivation,
    /if \(!currentUser && !isSubmitting\) \{\s*clearError\(\)/,
  );
  assert.match(deactivation, /"\/frontend\/login\/index\.html"[\s\S]*"\/login\/index\.html"/);
  assert.doesNotMatch(deactivation, /\.\.\/\.\.\/\.\.\/login\/index\.html/);
  assert.match(deletion, /isAnonymousSession =\s*Boolean\(user\?\.isAnonymous\)/);
  assert.doesNotMatch(deletion, /AUTH_REDIRECT_DELAY|\.\.\/\.\.\/\.\.\/login\/index\.html/);

  for (const key of [
    "account_deactivation_guest_tooltip",
    "delete_account_guest_tooltip",
  ]) {
    assert.equal(
      (language.match(new RegExp(`"${key}"`, "g")) || []).length,
      2,
    );
  }
});

test("a deactivated account requires explicit reactivation after login", () => {
  const source = readProjectFile("frontend/login/script.js");
  const html = readProjectFile("frontend/login/index.html");

  assert.match(source, /"user_account_lifecycle"/);
  assert.match(source, /lifecycleData\?\.status !== "deactivated"/);
  assert.match(source, /isAccountDeletionPending/);
  assert.match(source, /reactivateAccountRuntime/);
  assert.match(
    source,
    /await openAccountReactivationIfNeeded\([\s\S]{0,120}result\.user[\s\S]{0,120}return;/,
  );
  assert.match(
    source,
    /showView\("reactivateAccount"\)/,
  );
  assert.match(html, /id="reactivate-account-view"/);
  assert.match(html, /id="reactivate-account-confirm-btn"/);
  assert.match(html, /id="pending-deletion-view"/);
  assert.match(html, /id="pending-deletion-cancel-btn"/);
  assert.doesNotMatch(source, /account=deactivated/);
});

test("login initializes the complete visibility policy through its shared service", () => {
  const source = readProjectFile("frontend/login/script.js");
  const lifecycle = readProjectFile(
    "functions/account_lifecycle.functions.js",
  );

  assert.match(source, /ensureVisibilityPolicy/);
  assert.match(source, /await ensureVisibilityPolicy\(user\.uid\)/);
  assert.doesNotMatch(
    source,
    /setDoc\(visibilityRef,[\s\S]{0,180}isPrivate:\s*false/,
  );
  assert.doesNotMatch(
    lifecycle,
    /collection\("user_visibility"\)/,
  );
});

test("deactivated profiles are excluded from search results", () => {
  const source = readProjectFile("frontend/search/search.script.js");

  assert.match(
    source,
    /accountStatus === "deactivated"[\s\S]*isDeactivated === true[\s\S]*return/,
  );
});

test("account ownership screens keep global theme colors and horizontal deletion geometry", () => {
  const deactivationStyles = readProjectFile(
    "frontend/advanced_settings/account_ownership/deactivation/deactivation.style.css",
  );
  const deletionStyles = readProjectFile(
    "frontend/advanced_settings/account_ownership/deletion/deletion.style.css",
  );
  const deactivationMarkup = readProjectFile(
    "frontend/advanced_settings/account_ownership/deactivation/deactivation.html",
  );
  const deletionMarkup = readProjectFile(
    "frontend/advanced_settings/account_ownership/deletion/deletion.html",
  );
  const recoveryStyles = readProjectFile(
    "frontend/advanced_settings/password_security/recovery_methods/recovery_methods.style.css",
  );

  assert.doesNotMatch(
    deactivationStyles,
    /#[0-9a-f]{3,8}|rgba?\(/i,
  );
  assert.match(deactivationStyles, /var\(--nav-icon-active\)/);
  assert.match(deactivationStyles, /var\(--card-bg\)/);
  assert.match(deactivationStyles, /var\(--text-main\)/);
  assert.match(
    deactivationStyles,
    /account-deactivation__select-shell select option[\s\S]*background-color:\s*var\(--deactivation-surface\)/,
  );
  assert.match(
    deactivationStyles,
    /account-deactivation__summary:hover/,
  );
  assert.match(deactivationMarkup, /account_deactivation_info_tooltip/);
  assert.match(deletionStyles, /width:\s*min\(100%, 1120px\)/);
  assert.match(
    deletionStyles,
    /account-deletion__credential-fields[\s\S]*repeat\(2, minmax\(0, 1fr\)\)/,
  );
  assert.match(deletionStyles, /account-deletion__journey:hover/);
  assert.match(deletionStyles, /account-deletion__step:hover/);
  assert.match(deletionMarkup, /account_deletion_info_tooltip/);
  assert.match(recoveryStyles, /recovery-methods__summary:hover/);
});
