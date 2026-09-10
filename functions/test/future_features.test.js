"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
const read = relativePath => fs.readFileSync(path.join(root, relativePath), "utf8");

test("Synced Contacts is archived and has no production route or callable export", () => {
  const settings = read("frontend/settings/settings.script.js");
  const informationPermissions = read(
    "frontend/advanced_settings/information_permissions/information_permissions.html",
  );
  const functionsEntrypoint = read("functions/index.js");
  const archiveRoot = path.join(root, "future_features/synced_contacts");

  assert.equal(fs.existsSync(path.join(
    root,
    "frontend/advanced_settings/information_permissions/synced_contacts",
  )), false);
  assert.doesNotMatch(settings, /synced_contacts|initSyncedContacts/);
  assert.doesNotMatch(informationPermissions, /synced_contacts|Synced Contacts/);
  assert.doesNotMatch(functionsEntrypoint, /getSyncedContactsState|syncSelectedContacts|setContactDiscoveryPreference|removeSyncedContacts/);

  for (const relativePath of [
    "README.md",
    "frontend/synced_contacts.html",
    "frontend/synced_contacts.style.css",
    "frontend/synced_contacts.script.js",
    "functions/synced_contacts.functions.js",
    "functions/synced_contacts.logic.js",
    "tests/synced_contacts.test.js",
  ]) {
    assert.equal(fs.existsSync(path.join(archiveRoot, relativePath)), true, relativePath);
  }
});

test("Connected Apps is archived until real OAuth integrations exist", () => {
  const settings = read("frontend/settings/settings.script.js");
  const informationPermissions = read(
    "frontend/advanced_settings/information_permissions/information_permissions.html",
  );
  const archiveRoot = path.join(root, "future_features/connected_apps");

  assert.equal(fs.existsSync(path.join(
    root,
    "frontend/advanced_settings/information_permissions/connected_apps",
  )), false);
  assert.doesNotMatch(settings, /connected_apps/);
  assert.doesNotMatch(informationPermissions, /connected_apps|Connected Apps/);
  assert.equal(fs.existsSync(path.join(archiveRoot, "README.md")), true);
  assert.equal(fs.existsSync(path.join(archiveRoot, "frontend/connected_apps.html")), true);
});

test("the real data-export screen lives only under Export Information", () => {
  const settings = read("frontend/settings/settings.script.js");
  const settingsHtml = read("frontend/settings/settings.html");
  const exportHtml = read(
    "frontend/advanced_settings/information_permissions/export_information/export_information.html",
  );
  const exportClient = read(
    "frontend/advanced_settings/information_permissions/export_information/export_information.script.js",
  );
  const privacy = read("frontend/privacy_policy/privacy_policy.html");
  const deletion = read(
    "frontend/advanced_settings/account_ownership/deletion/deletion.script.js",
  );
  const functionsEntrypoint = read("functions/index.js");

  assert.equal(fs.existsSync(path.join(root, "frontend/download_data")), false);
  assert.doesNotMatch(settings, /download_data|initDownloadData|destroyDownloadData/);
  assert.doesNotMatch(settingsHtml, /id="download_data"|'download_data'/);
  assert.doesNotMatch(exportHtml, /advanced-settings-placeholder|Route connected/);
  assert.match(exportHtml, /advanced-navigation-header/);
  assert.match(exportHtml, /data-settings-back/);
  assert.match(exportHtml, /advanced-settings-tooltip__button/);
  assert.match(exportHtml, /settings_data_export_tooltip/);
  assert.match(exportClient, /initExportInformation/);
  assert.match(exportClient, /requestDataExport/);
  assert.match(exportClient, /\.\.\/\.\.\/\.\.\/login\/firebase-config\.js/);
  assert.match(exportClient, /vibelink:language-changed/);
  assert.match(functionsEntrypoint, /supersededStoragePath/);
  assert.match(privacy, /data-settings-target="export_information"/);
  assert.match(deletion, /openSettingsSubpage\([\s\S]*?'export_information'/);
});
