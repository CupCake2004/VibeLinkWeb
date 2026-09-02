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

test("new deletion requests use a backend-only 30-day cancellation window", () => {
  const source = readProjectFile(
    "functions/account_deletion.functions.js",
  );
  const rules = readProjectFile("firestore.rules");

  assert.match(source, /const DELETION_WINDOW_DAYS = 30/);
  assert.match(source, /status: "pending_deletion"/);
  assert.match(source, /schemaVersion: 3/);
  assert.match(source, /verifyPasswordWithIdentityPlatform/);
  assert.match(source, /deletionEligibleAt/);
  assert.match(
    rules,
    /match \/account_deletion_requests\/\{userId\}[\s\S]*allow create, update, delete:[\s\S]*if false/,
  );
});

test("automatic deletion ignores every legacy request state", () => {
  const source = readProjectFile(
    "functions/account_deletion.functions.js",
  );
  const schedulerStart = source.indexOf(
    "const processExpiredAccountDeletions = onSchedule",
  );
  const schedulerSource = source.slice(schedulerStart);

  assert.ok(schedulerStart > 0);
  assert.match(
    schedulerSource,
    /where\("status", "==", "pending_deletion"\)/,
  );
  assert.match(
    source,
    /data\?\.status === "pending_deletion" && data\?\.schemaVersion === 3/,
  );
  assert.doesNotMatch(
    schedulerSource,
    /pending_confirmation|scheduled/,
  );
});

test("the scheduled worker deletes account data before Firebase Auth", () => {
  const source = readProjectFile(
    "functions/account_deletion.functions.js",
  );
  const deleteDataStart = source.indexOf(
    "async function deleteAccountData",
  );
  const claimStart = source.indexOf(
    "async function claimDeletionRequest",
  );
  const deleteDataSource = source.slice(
    deleteDataStart,
    claimStart,
  );

  assert.ok(deleteDataStart > 0);
  assert.ok(claimStart > deleteDataStart);
  assert.ok(
    deleteDataSource.indexOf("recursiveDeleteReferences") <
      deleteDataSource.indexOf("deleteAuthenticationUser"),
  );
  assert.ok(
    deleteDataSource.indexOf("deleteStorageData") <
      deleteDataSource.indexOf("deleteAuthenticationUser"),
  );
  assert.match(source, /account_deletion_tombstones/);
  assert.match(source, /TOMBSTONE_RETENTION_MS/);
});

test("permanent deletion removes retained identity-review records", () => {
  const source = readProjectFile(
    "functions/account_deletion.functions.js",
  );

  assert.match(
    source,
    /\["account_recovery_review_queue", \["uid"\]\]/,
  );
});

test("permanent deletion removes advertising preferences", () => {
  const source = readProjectFile(
    "functions/account_deletion.functions.js",
  );

  assert.match(source, /"user_ad_preferences"/);
});

test("request immediately restricts the account and cancellation restores it", () => {
  const source = readProjectFile(
    "functions/account_deletion.functions.js",
  );
  const guard = readProjectFile(
    "functions/account_state_guard.js",
  );
  const app = readProjectFile("frontend/app/app.script.js");

  assert.match(source, /suspendAccountForDeletion\(uid\)/);
  assert.match(source, /revokeRefreshTokens\(uid\)/);
  assert.match(source, /restoreAccountAfterCancellation\(uid\)/);
  assert.match(source, /status: "active"/);
  assert.match(guard, /"pending_deletion"/);
  assert.match(guard, /"processing_deletion"/);
  assert.match(app, /'pending_deletion'/);
  assert.match(app, /'processing_deletion'/);
});

test("sign-in interrupts pending deletion until the owner explicitly cancels", () => {
  const script = readProjectFile("frontend/login/script.js");
  const html = readProjectFile("frontend/login/index.html");

  assert.match(script, /isAccountDeletionPending/);
  assert.match(script, /account_deletion_requests/);
  assert.match(script, /hasActiveDeletionRequest/);
  assert.match(script, /showView\("pendingDeletion"\)/);
  assert.match(script, /await cancelAccountDeletion\(\{/);
  assert.match(html, /id="pending-deletion-view"/);
  assert.match(html, /id="pending-deletion-cancel-btn"/);
  assert.match(html, /id="pending-deletion-signout-btn"/);
});

test("pending deletion overrides deactivation across backend and login", () => {
  const deletion = readProjectFile(
    "functions/account_deletion.functions.js",
  );
  const lifecycle = readProjectFile(
    "functions/account_lifecycle.functions.js",
  );
  const login = readProjectFile("frontend/login/script.js");

  assert.doesNotMatch(
    deletion,
    /Reactivate this account before requesting permanent deletion/,
  );
  assert.match(deletion, /deactivatedAt: FieldValue\.delete\(\)/);
  assert.match(
    lifecycle,
    /ACCOUNT_DELETION_REQUESTS_COLLECTION[\s\S]*deletionRequest\.status === "pending_deletion"/,
  );
  assert.match(
    login,
    /hasActiveDeletionRequest[\s\S]*accountDeletionViewHandler/,
  );
});

test("deletion submission keeps the confirmation card stable until redirect", () => {
  const script = readProjectFile(
    "frontend/advanced_settings/account_ownership/deletion/deletion.script.js",
  );
  const style = readProjectFile(
    "frontend/advanced_settings/account_ownership/deletion/deletion.style.css",
  );

  assert.match(
    script,
    /isSaving\s*&&\s*isRequestVisible\(requestData\)[\s\S]*updateSubmitState\(\);\s*return;/,
  );
  assert.match(
    style,
    /\.account-deletion__danger-button\s*\{[\s\S]*min-inline-size:\s*220px/,
  );
  assert.match(
    style,
    /@media \(max-width: 620px\)[\s\S]*\.account-deletion__danger-button\s*\{[\s\S]*min-inline-size:\s*0/,
  );
});
