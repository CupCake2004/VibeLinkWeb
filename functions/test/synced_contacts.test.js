"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const {
  MAX_CONTACTS_PER_SYNC,
  createContactIdentifierHash,
  extractContactIdentifiers,
  normalizeContactEmail,
  normalizeContactPhone,
} = require("../synced_contacts.logic");

const projectRoot = join(__dirname, "..", "..");
const read = (relativePath) => readFileSync(join(projectRoot, relativePath), "utf8");

test("contact identifiers are normalized globally without accepting arbitrary text", () => {
  assert.equal(normalizeContactEmail("  Person@Example.COM "), "person@example.com");
  assert.equal(normalizeContactEmail("not-an-email"), "");
  assert.equal(normalizeContactPhone("0722 123 456", "RO"), "+40722123456");
  assert.equal(normalizeContactPhone("(213) 373-4253", "US"), "+12133734253");
  assert.equal(normalizeContactPhone("123", "RO"), "");
});

test("address-book parsing keeps only emails and phones and applies hard limits", () => {
  const contacts = Array.from({ length: MAX_CONTACTS_PER_SYNC + 20 }, (_, index) => ({
    name: [`Person ${index}`],
    email: [`PERSON${index}@EXAMPLE.COM`],
    tel: [index === 0 ? "0722 123 456" : "invalid"],
    address: ["Private address"],
  }));
  const result = extractContactIdentifiers(contacts, "RO");
  assert.equal(result.selectedCount, MAX_CONTACTS_PER_SYNC);
  assert.equal(result.emails.length, MAX_CONTACTS_PER_SYNC);
  assert.deepEqual(result.phones, ["+40722123456"]);
  assert.equal(JSON.stringify(result).includes("Private address"), false);
  assert.equal(JSON.stringify(result).includes("Person 0"), false);
});

test("contact discovery hashes are deterministic and separated by identifier type", () => {
  const secret = "test-only-secret";
  const emailHash = createContactIdentifierHash(secret, "email", "person@example.com");
  const repeated = createContactIdentifierHash(secret, "email", "person@example.com");
  const phoneHash = createContactIdentifierHash(secret, "phone", "person@example.com");
  assert.match(emailHash, /^[a-f0-9]{64}$/);
  assert.equal(emailHash, repeated);
  assert.notEqual(emailHash, phoneHash);
  assert.equal(createContactIdentifierHash("", "email", "person@example.com"), "");
});

test("Synced Contacts is a real routed screen with device and file fallbacks", () => {
  const html = read("frontend/advanced_settings/information_permissions/synced_contacts/synced_contacts.html");
  const css = read("frontend/advanced_settings/information_permissions/synced_contacts/synced_contacts.style.css");
  const client = read("frontend/advanced_settings/information_permissions/synced_contacts/synced_contacts.script.js");
  const settings = read("frontend/settings/settings.script.js");
  assert.doesNotMatch(html, /Route connected|ready for implementation/);
  assert.doesNotMatch(client, /advanced_settings_placeholder/);
  assert.match(html, /data-synced-contacts-device/);
  assert.match(html, /accept="\.vcf,\.vcard,\.csv/);
  assert.match(client, /navigator\.contacts\.select/);
  assert.match(client, /parseVCardContacts/);
  assert.match(client, /parseCsvContacts/);
  assert.match(css, /grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /align-items:\s*stretch/);
  assert.match(html, /fa-solid fa-info/);
  assert.doesNotMatch(html, /fa-circle-info/);
  assert.match(css, /prefers-reduced-motion/);
  assert.doesNotMatch(css, /background:\s*var\(--input-bg\)/);
  assert.match(html, /data-i18n-aria-label="synced_contacts_summary_aria"/);
  assert.doesNotMatch(html, /Names are used only on this screen/);
  assert.match(settings, /synced_contacts:\s*Object\.freeze\(\{\s*init:\s*"initSyncedContacts"/);
});

test("Synced Contacts keeps first-load status stable and ignores stale account responses", () => {
  const client = read("frontend/advanced_settings/information_permissions/synced_contacts/synced_contacts.script.js");
  assert.match(client, /hydrated:\s*false/);
  assert.match(client, /synced_contacts_status_unavailable/);
  assert.match(client, /cached \? normalizeState\(JSON\.parse\(cached\)\) : null/);
  assert.ok(
    Array.from(client.matchAll(/revision !== this\.requestRevision \|\| this\.currentUser\?\.uid !== uid/g)).length >= 6,
    "every mutation must ignore stale responses and errors",
  );
  assert.match(client, /setTooltipOpen\(open\)/);
  assert.match(client, /aria-live/);
  assert.match(client, /dialogReturnFocus/);
});

test("contact matching uses authenticated callables and never stores the submitted address book", () => {
  const backend = read("functions/synced_contacts.functions.js");
  const client = read("frontend/advanced_settings/information_permissions/synced_contacts/synced_contacts.script.js");
  assert.match(backend, /requireActiveAuthenticatedRequest/);
  assert.match(backend, /SECURITY_ALERT_HMAC_SECRET/);
  assert.match(backend, /consumeSyncAttempt/);
  assert.match(backend, /Blocked|loadBlockedUids/);
  assert.match(backend, /matchUids/);
  assert.match(backend, /uids:\s*Array\.from\(indexedUids\)/);
  assert.match(backend, /Array\.isArray\(data\.uids\)/);
  assert.doesNotMatch(backend, /(?:rawContacts|uploadedContacts|addressBook)\s*:/);
  assert.doesNotMatch(client, /firebase-firestore|collection\(|setDoc\(|addDoc\(/);
  assert.match(client, /httpsCallable\(functions, "syncSelectedContacts"\)/);
});

test("contact-sync data is backend-only, exportable and removed with the account", () => {
  const rules = read("firestore.rules");
  const deletion = read("functions/account_deletion.functions.js");
  const exportSource = read("functions/index.js");
  for (const collection of [
    "user_contact_sync",
    "contact_discovery_owners",
    "contact_discovery_index",
    "contact_sync_rate_limits",
  ]) {
    assert.match(rules, new RegExp(`match /${collection}/\\{document=\\*\\*\\} \\{[\\s\\S]*?allow read, write:\\s*if false;`));
  }
  assert.match(deletion, /"user_contact_sync"/);
  assert.match(deletion, /"contact_discovery_owners"/);
  assert.match(deletion, /\["contact_discovery_index", \["uid"\]\]/);
  assert.match(deletion, /where\("uids", "array-contains", uid\)/);
  assert.match(deletion, /scrubContactDiscoveryReferences\(uid\)/);
  assert.match(deletion, /\["contact_sync_rate_limits", \["uid"\]\]/);
  assert.match(exportSource, /"user_contact_sync"/);
});

test("every Synced Contacts interface key exists in English and Romanian", () => {
  const html = read("frontend/advanced_settings/information_permissions/synced_contacts/synced_contacts.html");
  const client = read("frontend/advanced_settings/information_permissions/synced_contacts/synced_contacts.script.js");
  const language = read("frontend/themes/language_manager.script.js");
  const keys = new Set([
    ...Array.from(html.matchAll(/data-i18n(?:-aria-label)?="([^"]+)"/g), (match) => match[1]),
    ...Array.from(client.matchAll(/this\.text\("(synced_contacts_[^"]+)"/g), (match) => match[1]),
  ]);
  keys.forEach((key) => {
    const occurrences = Array.from(language.matchAll(new RegExp(`"${key}"\\s*:`, "g"))).length;
    assert.ok(occurrences >= 2, `${key} must exist in English and Romanian`);
  });
});
